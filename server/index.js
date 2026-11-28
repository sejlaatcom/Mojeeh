import express from 'express';
import multer from 'multer';
import QRCode from 'qrcode';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { db, json, tx, UPLOAD_DIR } from './db.js';
import { checkOrder } from './lib/license.js';
import { generatePlan, addStages, copyToSemester2, token, semesterWeeks } from './lib/plan.js';
import { terms, applyTerms, classesFor, isKids, STAGES } from './data/stages.js';
import { problemItems } from './data/surveys.js';

const app = express();
const ROOT = path.resolve('.');
const PUBLIC = path.join(ROOT, 'public');
const MAX_SESSIONS = 4;

app.disable('x-powered-by');
app.set('trust proxy', true);
app.use(express.json({ limit: '1mb' }));
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'same-origin');
  next();
});

// ---------- أدوات ----------
const cookies = (req) =>
  Object.fromEntries((req.headers.cookie || '').split(';').filter(Boolean).map((c) => {
    const i = c.indexOf('=');
    return [c.slice(0, i).trim(), decodeURIComponent(c.slice(i + 1).trim())];
  }));

const hash = (s) => crypto.createHash('sha256').update(String(s)).digest('hex').slice(0, 32);
const nameKey = (s) => String(s).trim().replace(/\s+/g, ' ').replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي');
const clean = (s, n = 200) => String(s ?? '').trim().slice(0, n);
const fail = (res, code, message) => res.status(code).json({ error: message });

function loadAccount(id) {
  const a = db.prepare('SELECT * FROM accounts WHERE id=?').get(id);
  if (a) a.settings = json(a.settings, {});
  return a;
}

function programOut(p, extra = {}) {
  return {
    ...p,
    stages: json(p.stages, []),
    goals: json(p.goals, []),
    steps: json(p.steps, []),
    impact: json(p.impact, {}),
    ...extra,
  };
}

// ---------- المصادقة ----------
function auth(req, res, next) {
  const vt = req.get('X-View-Token');
  if (vt) {
    const a = db.prepare('SELECT * FROM accounts WHERE view_token=?').get(vt);
    if (!a) return fail(res, 401, 'رابط الاطلاع غير صالح أو أُلغي');
    req.account = loadAccount(a.id);
    req.readonly = true;
    if (req.method !== 'GET') return fail(res, 403, 'رابط الاطلاع للقراءة فقط');
    return next();
  }
  const sid = cookies(req).sid;
  const s = sid && db.prepare('SELECT * FROM sessions WHERE token=?').get(hash(sid));
  if (!s) return fail(res, 401, 'سجّل الدخول برقم الطلب');
  req.account = loadAccount(s.account_id);
  const lic = db.prepare('SELECT * FROM licenses WHERE order_no=?').get(req.account.order_no);
  if (!lic || lic.status !== 'active' || new Date(lic.expires_at) < new Date()) {
    return fail(res, 402, 'انتهت صلاحية الترخيص. جدّد اشتراكك لتكمل على خطتك.');
  }
  req.license = lic;
  db.prepare("UPDATE sessions SET last_seen=datetime('now') WHERE token=?").run(s.token);
  next();
}

const ownerOnly = (req, res, next) => (req.readonly ? fail(res, 403, 'غير متاح في رابط الاطلاع') : next());

// محدد معدل بسيط للطلبات العامة
const hits = new Map();
function rateLimit(max, windowMs) {
  return (req, res, next) => {
    const k = req.ip + req.path.split('/').slice(0, 4).join('/');
    const now = Date.now();
    const h = (hits.get(k) || []).filter((t) => now - t < windowMs);
    if (h.length >= max) return fail(res, 429, 'محاولات كثيرة، حاول بعد قليل');
    h.push(now);
    hits.set(k, h);
    next();
  };
}
setInterval(() => hits.clear(), 10 * 60e3).unref();

app.post('/api/login', rateLimit(10, 60e3), async (req, res) => {
  const r = await checkOrder(req.body.order);
  if (!r.ok) return fail(res, 400, r.message);
  let acc = db.prepare('SELECT * FROM accounts WHERE order_no=?').get(r.orderNo);
  if (!acc) {
    db.prepare('INSERT INTO accounts (order_no, survey_token) VALUES (?,?)').run(r.orderNo, token(8));
    acc = db.prepare('SELECT * FROM accounts WHERE order_no=?').get(r.orderNo);
  }
  const sid = token(24);
  db.prepare('INSERT INTO sessions (token, account_id) VALUES (?,?)').run(hash(sid), acc.id);
  // الحد من مشاركة رقم الطلب: الإبقاء على آخر الجلسات فقط
  db.prepare(`DELETE FROM sessions WHERE account_id=? AND token NOT IN
    (SELECT token FROM sessions WHERE account_id=? ORDER BY last_seen DESC LIMIT ?)`).run(acc.id, acc.id, MAX_SESSIONS);
  const secure = req.secure ? '; Secure' : '';
  res.setHeader('Set-Cookie', `sid=${sid}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${60 * 60 * 24 * 180}${secure}`);
  res.json({ ok: true });
});

app.post('/api/logout', (req, res) => {
  const sid = cookies(req).sid;
  if (sid) db.prepare('DELETE FROM sessions WHERE token=?').run(hash(sid));
  res.setHeader('Set-Cookie', 'sid=; Path=/; Max-Age=0');
  res.json({ ok: true });
});

app.get('/api/me', auth, (req, res) => {
  const a = req.account;
  res.json({
    orderNo: req.readonly ? null : a.order_no,
    settings: a.settings,
    terms: terms(a.settings),
    readonly: !!req.readonly,
    expiresAt: req.license?.expires_at || null,
    surveyToken: req.readonly ? null : a.survey_token,
    viewToken: req.readonly ? null : a.view_token,
    classes: classesFor(a.settings.stages),
    hasLogo: fs.existsSync(path.join(UPLOAD_DIR, String(a.id), 'logo.img')),
  });
});

// ---------- الإعدادات وإنشاء الخطة ----------
const SETTINGS_FIELDS = ['school', 'region', 'office', 'gender', 'calendar', 'counselorName', 'principalName',
  'supervisorName', 'studentCount', 'year', 'calendarOverrides', 'ministryLine', 'schoolCode', 'activeSemester'];

app.post('/api/setup', auth, ownerOnly, (req, res) => {
  const a = req.account;
  const b = req.body || {};
  const stages = (b.stages || []).filter((s) => STAGES[s]);
  if (!stages.length) return fail(res, 400, 'اختر مرحلة واحدة على الأقل');
  const settings = { ...a.settings, stages, setupDone: true };
  for (const f of SETTINGS_FIELDS) if (b[f] !== undefined) settings[f] = b[f];
  settings.calendar = settings.calendar === 'makkah' ? 'makkah' : 'general';
  settings.gender = settings.gender === 'girls' ? 'girls' : 'boys';
  db.prepare('UPDATE accounts SET settings=? WHERE id=?').run(JSON.stringify(settings), a.id);
  const has = db.prepare('SELECT COUNT(*) n FROM programs WHERE account_id=? AND semester=1').get(a.id).n;
  const created = has ? 0 : generatePlan(a.id, settings, 1);
  res.json({ ok: true, created });
});

app.put('/api/settings', auth, ownerOnly, (req, res) => {
  const a = req.account;
  const b = req.body || {};
  const settings = { ...a.settings };
  for (const f of SETTINGS_FIELDS) if (b[f] !== undefined) settings[f] = b[f];
  let added = 0;
  if (Array.isArray(b.stages)) {
    const newStages = b.stages.filter((s) => STAGES[s] && !settings.stages.includes(s));
    if (newStages.length) {
      settings.stages = [...settings.stages, ...newStages];
      added = addStages(a.id, settings, newStages);
    }
  }
  db.prepare('UPDATE accounts SET settings=? WHERE id=?').run(JSON.stringify(settings), a.id);
  res.json({ ok: true, added });
});

const logoUpload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 2e6 } });
app.post('/api/logo', auth, ownerOnly, logoUpload.single('file'), (req, res) => {
  if (!req.file || !/^image\/(png|jpeg|webp|svg\+xml)$/.test(req.file.mimetype)) return fail(res, 400, 'ارفع صورة PNG أو JPG');
  const dir = path.join(UPLOAD_DIR, String(req.account.id));
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'logo.img'), req.file.buffer);
  fs.writeFileSync(path.join(dir, 'logo.type'), req.file.mimetype);
  res.json({ ok: true });
});
app.delete('/api/logo', auth, ownerOnly, (req, res) => {
  fs.rmSync(path.join(UPLOAD_DIR, String(req.account.id), 'logo.img'), { force: true });
  res.json({ ok: true });
});
app.get('/api/logo', auth, (req, res) => {
  const dir = path.join(UPLOAD_DIR, String(req.account.id));
  const f = path.join(dir, 'logo.img');
  if (!fs.existsSync(f)) return res.status(404).end();
  res.type(fs.readFileSync(path.join(dir, 'logo.type'), 'utf8'));
  res.setHeader('Cache-Control', 'private, max-age=300');
  res.sendFile(f);
});

app.get('/api/calendar/:sem', auth, (req, res) => {
  res.json(semesterWeeks(req.account.settings, +req.params.sem === 2 ? 2 : 1));
});

app.post('/api/view-link', auth, ownerOnly, (req, res) => {
  const t = token(18);
  db.prepare('UPDATE accounts SET view_token=? WHERE id=?').run(t, req.account.id);
  res.json({ viewToken: t });
});
app.delete('/api/view-link', auth, ownerOnly, (req, res) => {
  db.prepare('UPDATE accounts SET view_token=NULL WHERE id=?').run(req.account.id);
  res.json({ ok: true });
});

// ---------- البرامج ----------
app.get('/api/programs', auth, (req, res) => {
  const sem = +req.query.semester === 2 ? 2 : 1;
  const rows = db.prepare(`SELECT p.*,
      (SELECT COUNT(*) FROM photos ph WHERE ph.program_id=p.id) photo_count,
      (SELECT COUNT(*) FROM attendance at WHERE at.program_id=p.id) attend_count,
      (SELECT COUNT(*) FROM ratings r WHERE r.program_id=p.id) rating_count
    FROM programs p WHERE p.account_id=? AND p.semester=? ORDER BY p.week, p.planned_date, p.sort`).all(req.account.id, sem);
  res.json(rows.map((r) => programOut(r)));
});

function getOwnProgram(req, res) {
  const p = db.prepare('SELECT * FROM programs WHERE id=? AND account_id=?').get(+req.params.id, req.account.id);
  if (!p) fail(res, 404, 'البرنامج غير موجود');
  return p;
}

function ratingSummary(programId) {
  const rows = db.prepare('SELECT answers FROM ratings WHERE program_id=?').all(programId);
  const sums = [0, 0, 0];
  for (const r of rows) json(r.answers, []).forEach((v, i) => { if (i < 3) sums[i] += +v || 0; });
  const avg = sums.map((s) => (rows.length ? s / rows.length : 0));
  const pct = rows.length ? Math.round((avg.reduce((a, b) => a + b, 0) / 3 / 3) * 100) : null;
  return { count: rows.length, avg, pct };
}

app.get('/api/programs/:id', auth, (req, res) => {
  const p = getOwnProgram(req, res);
  if (!p) return;
  const photos = req.readonly ? [] : db.prepare('SELECT id, created_at FROM photos WHERE program_id=? ORDER BY id').all(p.id);
  const attendance = db.prepare('SELECT id, name, class, source, created_at FROM attendance WHERE program_id=? ORDER BY id').all(p.id);
  res.json(programOut(p, {
    photos,
    photo_count: db.prepare('SELECT COUNT(*) n FROM photos WHERE program_id=?').get(p.id).n,
    attendance,
    rating: ratingSummary(p.id),
  }));
});

const PROGRAM_FIELDS = {
  title: (v) => clean(v, 200), domain: (v) => clean(v, 20), target: (v) => clean(v, 10),
  week: (v) => (v === null || v === '' ? null : +v), planned_date: (v) => clean(v, 10) || null,
  status: (v) => (['pending', 'done', 'not_done', 'postponed'].includes(v) ? v : 'pending'),
  exec_date: (v) => clean(v, 10) || null, beneficiaries: (v) => (v === '' || v === null ? null : Math.max(0, +v | 0)),
  report: (v) => clean(v, 8000), notes: (v) => clean(v, 2000), plan_indicator: (v) => clean(v, 20) || null,
  goals: (v) => JSON.stringify((v || []).map((x) => clean(x, 400)).filter(Boolean).slice(0, 12)),
  steps: (v) => JSON.stringify((v || []).map((x) => clean(x, 400)).filter(Boolean).slice(0, 20)),
  impact: (v) => JSON.stringify(Object.fromEntries(Object.entries(v || {}).map(([k, x]) => [clean(k, 30), clean(x, 1500)]))),
  stages: (v) => JSON.stringify((v || []).filter((s) => STAGES[s])),
};

app.post('/api/programs', auth, ownerOnly, (req, res) => {
  const b = req.body || {};
  if (!clean(b.title)) return fail(res, 400, 'أدخل عنوان البرنامج');
  const sem = +b.semester === 2 ? 2 : 1;
  const r = db.prepare(`INSERT INTO programs (account_id, semester, code, source, title, domain, target, stages, week, planned_date, goals, steps, plan_indicator, public_token, sort)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`).run(req.account.id, sem, clean(b.code, 10) || null, clean(b.source, 20) || 'custom',
    PROGRAM_FIELDS.title(b.title), PROGRAM_FIELDS.domain(b.domain || 'serv'), PROGRAM_FIELDS.target(b.target || 'st'),
    PROGRAM_FIELDS.stages(b.stages || req.account.settings.stages), PROGRAM_FIELDS.week(b.week), PROGRAM_FIELDS.planned_date(b.planned_date),
    PROGRAM_FIELDS.goals(b.goals), PROGRAM_FIELDS.steps(b.steps), PROGRAM_FIELDS.plan_indicator(b.plan_indicator), token(), 5000);
  res.json({ id: Number(r.lastInsertRowid) });
});

app.put('/api/programs/:id', auth, ownerOnly, (req, res) => {
  const p = getOwnProgram(req, res);
  if (!p) return;
  const sets = [];
  const vals = [];
  for (const [k, fn] of Object.entries(PROGRAM_FIELDS)) {
    if (req.body[k] !== undefined) { sets.push(`${k}=?`); vals.push(fn(req.body[k])); }
  }
  if (!sets.length) return res.json({ ok: true });
  db.prepare(`UPDATE programs SET ${sets.join(',')}, updated_at=datetime('now') WHERE id=?`).run(...vals, p.id);
  res.json({ ok: true });
});

app.delete('/api/programs/:id', auth, ownerOnly, (req, res) => {
  const p = getOwnProgram(req, res);
  if (!p) return;
  const files = db.prepare('SELECT file FROM photos WHERE program_id=?').all(p.id);
  db.prepare('DELETE FROM programs WHERE id=?').run(p.id);
  for (const f of files) fs.rmSync(path.join(UPLOAD_DIR, String(req.account.id), f.file), { force: true });
  res.json({ ok: true });
});

// تسجيل تنفيذ جماعي
app.post('/api/programs/bulk', auth, ownerOnly, (req, res) => {
  const items = Array.isArray(req.body.items) ? req.body.items.slice(0, 300) : [];
  const upd = db.prepare(`UPDATE programs SET status=?, exec_date=COALESCE(?, exec_date), report=COALESCE(?, report),
    beneficiaries=COALESCE(?, beneficiaries), updated_at=datetime('now') WHERE id=? AND account_id=?`);
  tx(() => {
    for (const it of items) {
      upd.run(PROGRAM_FIELDS.status(it.status), it.exec_date ? clean(it.exec_date, 10) : null,
        it.report ? clean(it.report, 8000) : null, it.beneficiaries != null && it.beneficiaries !== '' ? +it.beneficiaries | 0 : null,
        +it.id, req.account.id);
    }
  });
  res.json({ ok: true, count: items.length });
});

app.post('/api/plan/copy-to-s2', auth, ownerOnly, (req, res) => {
  const n2 = db.prepare('SELECT COUNT(*) n FROM programs WHERE account_id=? AND semester=2').get(req.account.id).n;
  if (n2 && !req.body.replace) return fail(res, 409, 'توجد برامج في الفصل الثاني. أكّد الاستبدال.');
  res.json({ copied: copyToSemester2(req.account.id, req.account.settings) });
});

// ---------- صور الشواهد (خاصة بصاحب الحساب) ----------
const photoUpload = multer({
  storage: multer.diskStorage({
    destination: (req, file, cb) => {
      const dir = path.join(UPLOAD_DIR, String(req.account.id));
      fs.mkdirSync(dir, { recursive: true });
      cb(null, dir);
    },
    filename: (req, file, cb) => cb(null, `${token(12)}.jpg`),
  }),
  limits: { fileSize: 8e6, files: 8 },
  fileFilter: (req, file, cb) => cb(null, /^image\//.test(file.mimetype)),
});

app.post('/api/programs/:id/photos', auth, ownerOnly, (req, res, next) => {
  const p = getOwnProgram(req, res);
  if (!p) return;
  req.program = p;
  next();
}, photoUpload.array('files', 8), (req, res) => {
  const count = db.prepare('SELECT COUNT(*) n FROM photos WHERE program_id=?').get(req.program.id).n;
  let room = 8 - count;
  const ins = db.prepare('INSERT INTO photos (account_id, program_id, file) VALUES (?,?,?)');
  for (const f of req.files || []) {
    if (room-- > 0) ins.run(req.account.id, req.program.id, f.filename);
    else fs.rmSync(f.path, { force: true });
  }
  res.json({ ok: true });
});

app.get('/api/photos/:id', auth, ownerOnly, (req, res) => {
  const ph = db.prepare('SELECT * FROM photos WHERE id=? AND account_id=?').get(+req.params.id, req.account.id);
  if (!ph) return res.status(404).end();
  res.setHeader('Cache-Control', 'private, max-age=86400');
  res.sendFile(path.join(UPLOAD_DIR, String(req.account.id), ph.file));
});

app.delete('/api/photos/:id', auth, ownerOnly, (req, res) => {
  const ph = db.prepare('SELECT * FROM photos WHERE id=? AND account_id=?').get(+req.params.id, req.account.id);
  if (!ph) return fail(res, 404, 'غير موجود');
  db.prepare('DELETE FROM photos WHERE id=?').run(ph.id);
  fs.rmSync(path.join(UPLOAD_DIR, String(req.account.id), ph.file), { force: true });
  res.json({ ok: true });
});

// ---------- كشف الحضور ----------
function syncBeneficiaries(programId) {
  const n = db.prepare('SELECT COUNT(*) n FROM attendance WHERE program_id=?').get(programId).n;
  db.prepare('UPDATE programs SET beneficiaries=? WHERE id=? AND (beneficiaries IS NULL OR beneficiaries < ?)').run(n, programId, n);
}

app.post('/api/programs/:id/attendance', auth, ownerOnly, (req, res) => {
  const p = getOwnProgram(req, res);
  if (!p) return;
  const names = (Array.isArray(req.body.names) ? req.body.names : [req.body.name])
    .map((n) => clean(n, 80)).filter(Boolean).slice(0, 500);
  const ins = db.prepare('INSERT OR IGNORE INTO attendance (program_id, name, name_key, class, source) VALUES (?,?,?,?,?)');
  let added = 0;
  tx(() => { for (const n of names) added += Number(ins.run(p.id, n, nameKey(n), clean(req.body.class, 60), 'manual').changes); });
  syncBeneficiaries(p.id);
  res.json({ added });
});

app.delete('/api/attendance/:id', auth, ownerOnly, (req, res) => {
  const a = db.prepare(`SELECT a.* FROM attendance a JOIN programs p ON p.id=a.program_id WHERE a.id=? AND p.account_id=?`)
    .get(+req.params.id, req.account.id);
  if (!a) return fail(res, 404, 'غير موجود');
  db.prepare('DELETE FROM attendance WHERE id=?').run(a.id);
  res.json({ ok: true });
});

// ---------- بيانات مفتاحية (المتابعة الأسبوعية، اللجنة، المؤشرات) ----------
const KV_KEY = /^(weekly:[12]:\d{1,2}|committee|meetings|indicators:[12]|notes)$/;
app.get('/api/kv/:key', auth, (req, res) => {
  if (!KV_KEY.test(req.params.key)) return fail(res, 400, 'مفتاح غير صالح');
  const r = db.prepare('SELECT value FROM kv WHERE account_id=? AND key=?').get(req.account.id, req.params.key);
  res.json(r ? json(r.value, null) : null);
});
app.get('/api/kv', auth, (req, res) => {
  const prefix = clean(req.query.prefix, 30);
  const rows = db.prepare('SELECT key, value FROM kv WHERE account_id=? AND key LIKE ?').all(req.account.id, prefix + '%');
  res.json(Object.fromEntries(rows.map((r) => [r.key, json(r.value, null)])));
});
app.put('/api/kv/:key', auth, ownerOnly, (req, res) => {
  if (!KV_KEY.test(req.params.key)) return fail(res, 400, 'مفتاح غير صالح');
  const v = JSON.stringify(req.body ?? null);
  if (v.length > 400000) return fail(res, 413, 'البيانات كبيرة');
  db.prepare(`INSERT INTO kv (account_id, key, value) VALUES (?,?,?)
    ON CONFLICT(account_id, key) DO UPDATE SET value=excluded.value, updated_at=datetime('now')`).run(req.account.id, req.params.key, v);
  res.json({ ok: true });
});

// ---------- الاستبانات: التحليل ----------
app.get('/api/surveys/summary', auth, (req, res) => {
  const sem = +req.query.semester === 2 ? 2 : 1;
  const acc = req.account.id;
  const out = {};
  for (const type of ['student', 'parent', 'problems']) {
    const rows = db.prepare('SELECT stage, class, answers FROM responses WHERE account_id=? AND type=? AND semester=?').all(acc, type, sem);
    if (type === 'problems') {
      const counts = {};
      for (const r of rows) for (const id of json(r.answers, [])) counts[id] = (counts[id] || 0) + 1;
      out.problems = { count: rows.length, counts };
    } else {
      const sums = [];
      let total = 0;
      let n = 0;
      for (const r of rows) {
        json(r.answers, []).forEach((v, i) => { sums[i] = (sums[i] || 0) + (+v || 0); total += +v || 0; n++; });
      }
      out[type] = {
        count: rows.length,
        avg: sums.map((s) => (rows.length ? s / rows.length : 0)),
        pct: n ? Math.round((total / n / 3) * 100) : null,
      };
    }
  }
  // تقييمات البرامج عبر QR
  const rr = db.prepare(`SELECT r.answers FROM ratings r JOIN programs p ON p.id=r.program_id WHERE p.account_id=? AND p.semester=?`).all(acc, sem);
  let t = 0; let n = 0;
  for (const r of rr) for (const v of json(r.answers, [])) { t += +v || 0; n++; }
  out.programRatings = { count: rr.length, pct: n ? Math.round((t / n / 3) * 100) : null };
  // طلبات المقابلة: الأسماء لا تظهر في رابط الاطلاع
  const iv = db.prepare('SELECT * FROM interviews WHERE account_id=? ORDER BY id DESC').all(acc);
  out.interviews = req.readonly
    ? { count: iv.length, pending: iv.filter((i) => !i.handled).length }
    : { count: iv.length, pending: iv.filter((i) => !i.handled).length, items: iv };
  res.json(out);
});

app.put('/api/interviews/:id', auth, ownerOnly, (req, res) => {
  db.prepare('UPDATE interviews SET handled=? WHERE id=? AND account_id=?').run(req.body.handled ? 1 : 0, +req.params.id, req.account.id);
  res.json({ ok: true });
});
app.delete('/api/interviews/:id', auth, ownerOnly, (req, res) => {
  db.prepare('DELETE FROM interviews WHERE id=? AND account_id=?').run(+req.params.id, req.account.id);
  res.json({ ok: true });
});

app.delete('/api/surveys/:type', auth, ownerOnly, (req, res) => {
  const sem = +req.query.semester === 2 ? 2 : 1;
  db.prepare('DELETE FROM responses WHERE account_id=? AND type=? AND semester=?').run(req.account.id, clean(req.params.type, 20), sem);
  res.json({ ok: true });
});

// ---------- الصفحات العامة (QR) — لا تعرض إلا اسم المدرسة وبيانات البرنامج ----------
function publicSchool(acc) {
  const s = acc.settings;
  const t = terms(s);
  return { school: s.school || '', terms: t, classes: classesFor(s.stages), kids: isKids(s.stages), stages: s.stages || [] };
}

app.get('/api/public/program/:token', rateLimit(60, 60e3), (req, res) => {
  const p = db.prepare('SELECT * FROM programs WHERE public_token=?').get(clean(req.params.token, 40));
  if (!p) return fail(res, 404, 'الرابط غير صالح');
  const acc = loadAccount(p.account_id);
  const t = terms(acc.settings);
  res.json({
    ...publicSchool(acc),
    program: { title: applyTerms(p.title, t), date: p.exec_date || p.planned_date, target: p.target, stages: json(p.stages, []) },
  });
});

app.post('/api/public/program/:token/attend', rateLimit(20, 60e3), (req, res) => {
  const p = db.prepare('SELECT * FROM programs WHERE public_token=?').get(clean(req.params.token, 40));
  if (!p) return fail(res, 404, 'الرابط غير صالح');
  const name = clean(req.body.name, 80);
  const device = hash(clean(req.body.device, 64) || req.ip);
  if (name.length < 3) return fail(res, 400, 'اكتب الاسم كاملًا');
  const dup = db.prepare("SELECT 1 FROM attendance WHERE program_id=? AND (name_key=? OR (device=? AND source='qr'))").get(p.id, nameKey(name), device);
  if (dup) return fail(res, 409, 'سُجّل حضورك مسبقًا في هذا البرنامج');
  db.prepare('INSERT INTO attendance (program_id, name, name_key, class, source, device) VALUES (?,?,?,?,?,?)')
    .run(p.id, name, nameKey(name), clean(req.body.class, 60), 'qr', device);
  syncBeneficiaries(p.id);
  res.json({ ok: true });
});

app.post('/api/public/program/:token/rate', rateLimit(20, 60e3), (req, res) => {
  const p = db.prepare('SELECT * FROM programs WHERE public_token=?').get(clean(req.params.token, 40));
  if (!p) return fail(res, 404, 'الرابط غير صالح');
  const answers = (req.body.answers || []).slice(0, 3).map((v) => Math.min(3, Math.max(1, +v | 0)));
  if (answers.length !== 3) return fail(res, 400, 'أجب عن العبارات الثلاث');
  const device = hash(clean(req.body.device, 64) || req.ip);
  const r = db.prepare('INSERT OR IGNORE INTO ratings (program_id, answers, device) VALUES (?,?,?)').run(p.id, JSON.stringify(answers), device);
  if (!r.changes) return fail(res, 409, 'قيّمت هذا البرنامج مسبقًا، شكرًا لك');
  res.json({ ok: true });
});

app.get('/api/public/survey/:token', rateLimit(60, 60e3), (req, res) => {
  const acc = db.prepare('SELECT * FROM accounts WHERE survey_token=?').get(clean(req.params.token, 40));
  if (!acc) return fail(res, 404, 'الرابط غير صالح');
  const a = loadAccount(acc.id);
  res.json({ ...publicSchool(a), semester: a.settings.activeSemester || 1 });
});

app.post('/api/public/survey/:token', rateLimit(15, 60e3), (req, res) => {
  const acc = db.prepare('SELECT * FROM accounts WHERE survey_token=?').get(clean(req.params.token, 40));
  if (!acc) return fail(res, 404, 'الرابط غير صالح');
  const a = loadAccount(acc.id);
  const type = ['student', 'parent', 'problems'].includes(req.body.type) ? req.body.type : null;
  if (!type) return fail(res, 400, 'نوع غير صالح');
  const sem = a.settings.activeSemester || 1;
  const device = hash(clean(req.body.device, 64) || req.ip);
  let answers;
  if (type === 'problems') {
    const valid = new Set(problemItems().map((i) => i.id));
    answers = [...new Set((req.body.answers || []).map((x) => +x).filter((x) => valid.has(x)))];
  } else {
    answers = (req.body.answers || []).slice(0, 10).map((v) => Math.min(3, Math.max(1, +v | 0)));
    if (!answers.length) return fail(res, 400, 'أجب عن العبارات');
  }
  const r = db.prepare('INSERT OR IGNORE INTO responses (account_id, type, semester, stage, class, answers, device) VALUES (?,?,?,?,?,?,?)')
    .run(acc.id, type, sem, clean(req.body.stage, 20), clean(req.body.class, 60), JSON.stringify(answers), device);
  if (!r.changes) return fail(res, 409, 'سبق أن أرسلت هذه الاستبانة من هذا الجهاز، شكرًا لك');
  // طلب مقابلة سري (منفصل عن الإجابات حتى تبقى القائمة بلا أسماء)
  const iv = req.body.interview;
  if (type === 'problems' && iv && clean(iv.name)) {
    const sensitiveIds = new Set(problemItems().filter((i) => i.sensitive).map((i) => i.id));
    const sensitive = answers.some((id) => sensitiveIds.has(id)) ? 1 : 0;
    db.prepare('INSERT INTO interviews (account_id, name, class, note, sensitive) VALUES (?,?,?,?,?)')
      .run(acc.id, clean(iv.name, 80), clean(iv.class, 60), clean(iv.note, 500), sensitive);
  }
  res.json({ ok: true });
});

// ---------- رمز QR ----------
app.get('/api/qr', rateLimit(120, 60e3), async (req, res) => {
  const text = clean(req.query.text, 500);
  if (!/^https?:\/\//.test(text)) return fail(res, 400, 'رابط غير صالح');
  const svg = await QRCode.toString(text, { type: 'svg', margin: 1, errorCorrectionLevel: 'M', color: { dark: '#0b3b3c', light: '#ffffff' } });
  res.type('image/svg+xml').setHeader('Cache-Control', 'public, max-age=86400');
  res.send(svg);
});

// ---------- الملفات الثابتة ----------
app.use('/shared', express.static(path.join(ROOT, 'server/data'), { maxAge: '1h' }));
app.use('/vendor/preact', express.static(path.join(ROOT, 'node_modules/preact'), { maxAge: '7d' }));
app.use('/vendor/htm', express.static(path.join(ROOT, 'node_modules/htm'), { maxAge: '7d' }));
app.use('/vendor/font', express.static(path.join(ROOT, 'node_modules/@fontsource/ibm-plex-sans-arabic/files'), { maxAge: '30d' }));
app.use(express.static(PUBLIC, { index: false, maxAge: 0 }));

// الصفحات العامة: حضور/تقييم البرنامج، الاستبانات
app.get(['/p/:token', '/s/:token'], (req, res) => res.sendFile(path.join(PUBLIC, 'public.html')));
// التطبيق (ورابط الاطلاع /v/:token)
app.get(['/', '/v/:token'], (req, res) => res.sendFile(path.join(PUBLIC, 'index.html')));

app.use((err, req, res, next) => {
  console.error(err);
  fail(res, err.status || 500, err.code === 'LIMIT_FILE_SIZE' ? 'حجم الملف كبير' : 'حدث خطأ غير متوقع');
});

const PORT = +process.env.PORT || 3000;
if (process.env.NODE_ENV !== 'test') {
  app.listen(PORT, () => console.log(`خطة التوجيه الطلابي الذكية تعمل على http://localhost:${PORT}`));
}
export default app;
