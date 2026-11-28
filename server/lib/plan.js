import crypto from 'node:crypto';
import { db, json, tx } from '../db.js';
import { PROGRAMS, LETTER, DOC_STEP } from '../data/programs.js';
import { CALENDARS, buildWeeks, getSemester, parse, toISO } from '../data/calendar.js';
import { STAGES } from '../data/stages.js';

export const token = (n = 9) => crypto.randomBytes(n).toString('base64url');

export function semesterWeeks(settings, semNo) {
  const cal = settings.calendar || 'general';
  return buildWeeks(getSemester(cal, semNo, settings.calendarOverrides));
}

export function stageTag(stages) {
  if (!stages || stages.length === 0) return '';
  if (stages.length > 1) return 'مشترك';
  return STAGES[stages[0]]?.short || '';
}

/** يحدد الأسبوع الدراسي والتاريخ المقترح لكل برنامج */
function placeProgram(prog, weeks, shift, dayLoad) {
  const study = weeks.filter((w) => w.study && !w.exam);
  const lastStudy = study[study.length - 1] || weeks[0];
  let week = null;
  let date = null;

  if (prog.occ) {
    const y0 = weeks[0].start.slice(0, 4);
    for (const y of [y0, String(+y0 + 1)]) {
      const iso = `${y}-${prog.occ}`;
      const w = weeks.find((wk) => wk.study && iso >= shiftDay(wk.start, -1) && iso <= shiftDay(wk.start, 5));
      if (w) {
        week = w;
        if (w.days.includes(iso) && !w.offDays.includes(iso)) date = iso;
        break;
      }
    }
  }
  if (!week) {
    const target = Math.max(1, (prog.w || 1) - (shift || 0));
    week = study.find((w) => w.study === target) || lastStudy;
  }
  if (!date) {
    const free = week.days.filter((d) => !week.offDays.includes(d));
    const n = dayLoad[week.index] || 0;
    date = free[n % free.length] || week.days[0];
  }
  dayLoad[week.index] = (dayLoad[week.index] || 0) + 1;
  return { week: week.study, planned_date: date };
}

const shiftDay = (iso, n) => toISO(new Date(parse(iso).getTime() + n * 864e5));

/** يجمع برامج البنك للمراحل المختارة: البرنامج المشترك بين مراحل = برنامج واحد بوسم «مشترك» */
export function bankForStages(stages) {
  const out = [];
  for (const p of PROGRAMS) {
    const st = stages.filter((s) => p.s.includes(LETTER[s]));
    if (st.length) out.push({ ...p, stagesSel: st });
  }
  return out;
}

const insertSql = `INSERT INTO programs
  (account_id, semester, code, source, title, domain, target, stages, week, planned_date, goals, steps, plan_indicator, public_token, sort)
  VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`;

export function generatePlan(accountId, settings, semNo = 1) {
  const weeks = semesterWeeks(settings, semNo);
  const shift = semNo === 1 ? CALENDARS[settings.calendar || 'general']?.weekShift || 0 : 0;
  const bank = bankForStages(settings.stages || []);
  bank.sort((a, b) => a.w - b.w || a.c.localeCompare(b.c));
  const dayLoad = {};
  const ins = db.prepare(insertSql);
  tx(() => {
    bank.forEach((p, i) => {
      const pl = placeProgram(p, weeks, shift, dayLoad);
      ins.run(accountId, semNo, p.c, 'bank', p.n, p.d, p.t, JSON.stringify(p.stagesSel), pl.week, pl.planned_date,
        JSON.stringify(p.g), JSON.stringify([...p.p, DOC_STEP]), p.i || null, token(), i);
    });
  });
  return bank.length;
}

/** إضافة مرحلة لاحقًا: يدمج برامجها مع الخطة القائمة */
export function addStages(accountId, settings, newStages) {
  const existing = db.prepare('SELECT id, code, stages, semester FROM programs WHERE account_id=? AND code IS NOT NULL').all(accountId);
  const semesters = [...new Set(existing.map((e) => e.semester))];
  if (!semesters.length) semesters.push(1);
  let added = 0;
  const upd = db.prepare('UPDATE programs SET stages=? WHERE id=?');
  const ins = db.prepare(insertSql);
  tx(() => {
    for (const sem of semesters) {
      const weeks = semesterWeeks(settings, sem);
      const shift = sem === 1 ? CALENDARS[settings.calendar || 'general']?.weekShift || 0 : 0;
      const dayLoad = {};
      for (const p of PROGRAMS) {
        const st = newStages.filter((s) => p.s.includes(LETTER[s]));
        if (!st.length) continue;
        const ex = existing.find((e) => e.code === p.c && e.semester === sem);
        if (ex) {
          const merged = [...new Set([...json(ex.stages, []), ...st])];
          upd.run(JSON.stringify(merged), ex.id);
        } else {
          const pl = placeProgram(p, weeks, shift, dayLoad);
          ins.run(accountId, sem, p.c, 'bank', p.n, p.d, p.t, JSON.stringify(st), pl.week, pl.planned_date,
            JSON.stringify(p.g), JSON.stringify([...p.p, DOC_STEP]), p.i || null, token(), 1000 + added);
          added++;
        }
      }
    }
  });
  return added;
}

/** نسخ برامج الفصل الأول إلى الفصل الثاني */
export function copyToSemester2(accountId, settings) {
  const rows = db.prepare('SELECT * FROM programs WHERE account_id=? AND semester=1 ORDER BY week, sort').all(accountId);
  const weeks = semesterWeeks(settings, 2);
  const study = weeks.filter((w) => w.study && !w.exam);
  const dayLoad = {};
  const ins = db.prepare(insertSql);
  tx(() => {
    db.prepare('DELETE FROM programs WHERE account_id=? AND semester=2').run(accountId);
    rows.forEach((r, i) => {
      const wk = study.find((w) => w.study === r.week) || study[study.length - 1];
      const free = wk.days.filter((d) => !wk.offDays.includes(d));
      const n = dayLoad[wk.index] || 0;
      dayLoad[wk.index] = n + 1;
      ins.run(accountId, 2, r.code, r.source, r.title, r.domain, r.target, r.stages, wk.study, free[n % free.length],
        r.goals, r.steps, r.plan_indicator, token(), i);
    });
  });
  return rows.length;
}

export function weekOfDate(settings, semNo, iso) {
  const weeks = semesterWeeks(settings, semNo);
  const w = weeks.find((wk) => iso >= wk.start && iso <= shiftDay(wk.start, 6));
  return w?.study || null;
}
