import { html, useEffect, useState, useStore, api, toast, ar, hijri, hijriText, weekday, weekName, T, invalidate, todayISO, compressImage, copyText, origin, go, loadCalendar } from '../lib.js';
import { Loading, ProgIcon, StageChip, Modal, Field, QrImg } from '../components.js';
import { STATUS, DOMAINS, TARGETS, writeReport, missingDocs } from '../logic.js';
import { ProgramForm } from './plan.js';

export function ProgramPage({ id }) {
  const s = useStore();
  const ro = s.me.readonly;
  const [p, setP] = useState(null);
  const [dirty, setDirty] = useState(false);
  const [editing, setEditing] = useState(null);
  const [busy, setBusy] = useState(false);
  const load = () => api(`/api/programs/${id}`).then((x) => { setP(x); setDirty(false); }).catch((e) => toast(e.message, 'err'));
  useEffect(() => { load(); loadCalendar(); }, [id]);
  if (!p) return html`<${Loading} />`;
  const set = (k, v) => { setP({ ...p, [k]: v }); setDirty(true); };
  const setImpact = (k, v) => set('impact', { ...p.impact, [k]: v });

  const save = async (patch = {}) => {
    setBusy(true);
    const body = { status: p.status, exec_date: p.exec_date, beneficiaries: p.beneficiaries, report: p.report, impact: p.impact, notes: p.notes, planned_date: p.planned_date, week: p.week, ...patch };
    try {
      await api(`/api/programs/${p.id}`, { method: 'PUT', body });
      invalidate();
      toast('تم الحفظ');
      await load();
    } catch (e) { toast(e.message, 'err'); }
    setBusy(false);
  };

  const markDone = () => {
    const today = todayISO();
    const exec = p.exec_date || (p.planned_date && p.planned_date < today ? p.planned_date : today);
    const np = { ...p, status: 'done', exec_date: exec };
    const report = p.report || writeReport(np, { rating: p.rating });
    save({ status: 'done', exec_date: exec, report });
  };

  const upload = async (files) => {
    const room = 8 - p.photos.length;
    if (room <= 0) return toast('الحد الأقصى ٨ صور', 'err');
    setBusy(true);
    const fd = new FormData();
    for (const f of [...files].slice(0, room)) fd.append('files', await compressImage(f));
    try { await api(`/api/programs/${p.id}/photos`, { method: 'POST', body: fd }); invalidate(); await load(); toast('تم رفع الصور'); }
    catch (e) { toast(e.message, 'err'); }
    setBusy(false);
  };
  const delPhoto = async (ph) => {
    if (!confirm('حذف الصورة؟')) return;
    await api(`/api/photos/${ph.id}`, { method: 'DELETE' }); invalidate(); load();
  };
  const del = async () => {
    if (!confirm('حذف البرنامج من الخطة نهائيًا مع شواهده؟')) return;
    await api(`/api/programs/${p.id}`, { method: 'DELETE' }); invalidate(); go('#/plan');
  };
  const weeks = (s.calendar[p.semester] || []).filter((w) => w.study);
  const miss = missingDocs(p);
  const qrUrl = `${origin()}/p/${p.public_token}`;

  return html`
    <div class="row mb"><a class="btn sm" href="#/plan">→ الخطة</a></div>
    <div class="card mb">
      <div class="row nw" style="align-items:flex-start">
        <${ProgIcon} domain=${p.domain} />
        <div class="grow">
          <h1 style="margin-bottom:4px">${T(p.title)}</h1>
          <div class="prog-meta">
            <span>${weekName(p.week)}</span>•<span>${weekday(p.planned_date)} ${hijri(p.planned_date)}</span>•
            <span>${DOMAINS[p.domain]?.name}</span>•<span>${T(TARGETS[p.target] || '')}</span>
            <${StageChip} p=${p} />
          </div>
        </div>
        ${!ro && html`<button class="btn sm" onClick=${() => setEditing({ ...p })}>✎ تعديل</button>`}
      </div>
    </div>

    <div class="grid g2">
      <div class="card">
        <h3>حالة التنفيذ</h3>
        <div class="seg mb">
          ${['done', 'not_done', 'postponed', 'pending'].map((k) => html`<button class=${p.status === k ? 'on' : ''} disabled=${ro}
            onClick=${() => (k === 'done' ? markDone() : save({ status: k }))}>${k === 'done' ? 'نُفّذ ✓' : STATUS[k].short}</button>`)}
        </div>
        <div class="grid g2">
          <${Field} label="تاريخ التنفيذ الفعلي" hint=${p.exec_date ? `${weekday(p.exec_date)} ${hijriText(p.exec_date)}` : ''}>
            <input class="input" type="date" disabled=${ro} value=${p.exec_date || ''} onInput=${(e) => set('exec_date', e.target.value)} /><//>
          <${Field} label="عدد المستفيدين" hint=${p.attendance.length ? `في كشف الحضور: ${ar(p.attendance.length)}` : ''}>
            <input class="input" type="number" min="0" disabled=${ro} value=${p.beneficiaries ?? ''} onInput=${(e) => set('beneficiaries', e.target.value)} /><//>
          <${Field} label="الموعد المخطط" hint=${hijriText(p.planned_date)}>
            <input class="input" type="date" disabled=${ro} value=${p.planned_date || ''} onInput=${(e) => {
              const v = e.target.value; const w = weeks.find((x) => v >= x.start && v <= x.end);
              setP({ ...p, planned_date: v, week: w ? w.study : p.week }); setDirty(true);
            }} /><//>
        </div>
        ${miss.length ? html`<div class="alert warn">ينقص التوثيق: ${miss.join('، ')}</div>` : p.status === 'done' ? html`<div class="alert ok">✓ التوثيق مكتمل</div>` : ''}
      </div>

      <div class="card">
        <h3>الأهداف وخطوات التنفيذ</h3>
        <b class="small">الأهداف</b>
        <ol class="small" style="margin:4px 0 10px">${p.goals.map((g) => html`<li>${T(g)}</li>`)}</ol>
        <b class="small">خطوات التنفيذ (من الإجراءات الرسمية)</b>
        <ol class="small" style="margin:4px 0">${p.steps.map((g) => html`<li>${T(g)}</li>`)}</ol>
      </div>
    </div>

    <div class="card mt">
      <div class="card-head"><h3>📝 تقرير التنفيذ</h3>
        ${!ro && html`<button class="btn sm" onClick=${() => { if (!p.report || confirm('استبدال نص التقرير بنص مكتوب تلقائيًا؟')) set('report', writeReport(p, { rating: p.rating })); }}>✨ اكتب التقرير تلقائيًا</button>`}</div>
      <textarea class="input" rows="8" disabled=${ro} value=${p.report || ''} onInput=${(e) => set('report', e.target.value)} placeholder="اضغط «نُفّذ» أو «اكتب التقرير تلقائيًا» وسيُكتب التقرير، ثم عدّله كما تشاء."></textarea>
    </div>

    <div class="card mt">
      <h3>🎯 ملف الأثر</h3>
      <div class="grid g2">
        ${[['baseline', 'خط الأساس (الوضع قبل البرنامج)'], ['target', 'المستهدف'], ['result', 'النتيجة المتحققة'], ['corrective', 'الإجراء التصحيحي / التوصيات']].map(([k, l]) => html`
          <${Field} label=${l}><textarea class="input" rows="2" disabled=${ro} value=${p.impact?.[k] || ''} onInput=${(e) => setImpact(k, e.target.value)}></textarea><//>`)}
      </div>
    </div>

    ${!ro && dirty && html`<div style="position:sticky;bottom:80px;z-index:10" class="mt">
      <div class="card row between" style="background:var(--navy);color:#fff">
        <span>لديك تعديلات غير محفوظة</span><button class="btn primary" disabled=${busy} onClick=${() => save()}>حفظ التعديلات</button></div></div>`}

    <div class="card mt">
      <div class="card-head"><h3>📷 صور الشواهد (${ar(ro ? p.photo_count : p.photos.length)} من ٨)</h3></div>
      ${ro ? html`<p class="muted small">صور الشواهد لا تُفتح إلا من حساب ${T('{counselor}')} حفاظًا على الخصوصية.</p>` : html`<div class="photos">
        ${p.photos.map((ph) => html`<div class="photo"><img src=${`/api/photos/${ph.id}`} loading="lazy" alt="شاهد" /><button onClick=${() => delPhoto(ph)}>حذف</button></div>`)}
        ${p.photos.length < 8 && html`<label class="photo add">${busy ? '…' : html`<span>＋<br/>أضف صورًا</span>`}
          <input type="file" accept="image/*" multiple hidden onChange=${(e) => upload(e.target.files)} /></label>`}
      </div>`}
    </div>

    <div class="grid g2 mt">
      <${Attendance} p=${p} reload=${load} ro=${ro} />
      <div class="card">
        <h3>📱 رمز QR للبرنامج</h3>
        <p class="small muted">يسجّل ${T('{students}')} الحضور بالاسم في الكشف نفسه، ويقيّمون البرنامج في ٣ عبارات${s.me.settings.stages?.every((x) => x === 'kg' || x === 'early') ? ' بالوجوه' : ''}، مع منع التكرار.</p>
        ${!ro ? html`<div class="row" style="align-items:flex-start">
          <div class="qr-box"><${QrImg} url=${qrUrl} size=${150} /></div>
          <div class="col">
            <button class="btn sm" onClick=${() => copyText(qrUrl)}>نسخ الرابط</button>
            <a class="btn sm" href=${`#/print/poster/${p.id}`}>🖨️ ملصق QR للطباعة</a>
            <a class="btn sm" href=${qrUrl} target="_blank" rel="noopener">فتح الصفحة</a>
          </div>
        </div>` : ''}
        <div class="mt">
          <b>تقييم المشاركين:</b> ${p.rating.count ? html`<span>${ar(p.rating.pct)}٪ رضا من ${ar(p.rating.count)} تقييمًا</span>` : html`<span class="muted">لا توجد تقييمات بعد</span>`}
        </div>
      </div>
    </div>

    <div class="row mt">
      <a class="btn dark" href=${`#/print/program/${p.id}`}>🖨️ تقرير التنفيذ PDF</a>
      <a class="btn" href=${`#/print/attendance/${p.id}`}>🖨️ كشف الحضور PDF</a>
      <span class="grow"></span>
      ${!ro && html`<button class="btn danger" onClick=${del}>حذف البرنامج</button>`}
    </div>

    ${editing && html`<${Modal} title="تعديل البرنامج" wide onClose=${() => setEditing(null)}>
      <${ProgramForm} f=${editing} setF=${setEditing} weeks=${weeks} />
      <div class="row mt" style="justify-content:flex-end"><button class="btn" onClick=${() => setEditing(null)}>إلغاء</button>
        <button class="btn primary" onClick=${async () => {
          const wk = weeks.find((w) => w.study === +editing.week);
          const planned = wk && !(p.planned_date >= wk.start && p.planned_date <= wk.end) ? wk.days[0] : p.planned_date;
          await api(`/api/programs/${p.id}`, { method: 'PUT', body: { title: editing.title, domain: editing.domain, target: editing.target, week: editing.week, planned_date: planned, goals: editing.goals, steps: editing.steps, stages: editing.stages, plan_indicator: editing.plan_indicator } });
          setEditing(null); invalidate(); load(); toast('تم الحفظ');
        }}>حفظ</button></div>
    <//>`}`;
}

function Attendance({ p, reload, ro }) {
  const s = useStore();
  const [name, setName] = useState('');
  const [cls, setCls] = useState('');
  const [paste, setPaste] = useState(null);
  const add = async (names) => {
    const r = await api(`/api/programs/${p.id}/attendance`, { method: 'POST', body: { names, class: cls } });
    toast(`أُضيف ${r.added}`); setName(''); setPaste(null); invalidate(); reload();
  };
  const del = async (a) => { await api(`/api/attendance/${a.id}`, { method: 'DELETE' }); reload(); };
  return html`<div class="card">
    <div class="card-head"><h3>🧾 كشف الحضور (${ar(p.attendance.length)})</h3></div>
    ${!ro && html`<div class="row nw mb">
      <input class="input" placeholder="اسم الحاضر" value=${name} onInput=${(e) => setName(e.target.value)} onKeyDown=${(e) => e.key === 'Enter' && name.trim() && add([name])} />
      <select class="input" style="max-width:150px" value=${cls} onChange=${(e) => setCls(e.target.value)}>
        <option value="">الصف</option>${(s.me.classes || []).map((c) => html`<option>${c}</option>`)}</select>
      <button class="btn primary" disabled=${!name.trim()} onClick=${() => add([name])}>إضافة</button>
    </div>
    <button class="btn sm mb" onClick=${() => setPaste('')}>📋 لصق قائمة أسماء</button>`}
    ${paste !== null && html`<div class="mb"><textarea class="input" rows="5" placeholder="اسم في كل سطر" value=${paste} onInput=${(e) => setPaste(e.target.value)}></textarea>
      <div class="row mt-s"><button class="btn primary sm" onClick=${() => add(paste.split(/\n|،|,/).map((x) => x.trim()).filter(Boolean))}>إضافة القائمة</button><button class="btn sm" onClick=${() => setPaste(null)}>إلغاء</button></div></div>`}
    <div style="max-height:280px;overflow:auto">
      ${p.attendance.map((a, i) => html`<div class="row nw small" style="padding:4px 0;border-bottom:1px solid #eef3f1">
        <span class="muted" style="width:26px">${ar(i + 1)}</span><span class="grow">${a.name}</span>
        <span class="muted">${a.class || ''}</span>${a.source === 'qr' ? html`<span class="chip">QR</span>` : ''}
        ${!ro && html`<button class="btn sm ghost" onClick=${() => del(a)}>✕</button>`}</div>`)}
      ${!p.attendance.length && html`<p class="muted small">لم يُسجَّل حضور بعد.</p>`}
    </div>
  </div>`;
}
