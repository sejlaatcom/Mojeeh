// منطق مشترك: كتابة التقرير التلقائي، حساب المؤشرات، التنبيهات، الفلاتر
import { DOMAINS, TARGETS, STAGES } from '/shared/stages.js';
import { PLAN_INDICATORS, CAL_INDICATORS, calIndicatorsFor } from '/shared/indicators.js';
import { OCCASIONS } from '/shared/calendar.js';
import { store, T, hijriText, weekday, ar, todayISO, addDays, semName } from './lib.js';

export { DOMAINS, TARGETS, STAGES, PLAN_INDICATORS, CAL_INDICATORS, calIndicatorsFor };

export const STATUS = {
  pending: { name: 'لم يحن/قيد الانتظار', short: 'بانتظار التنفيذ', cls: 'st-pending' },
  done: { name: 'نُفّذ', short: 'نُفّذ', cls: 'st-done' },
  not_done: { name: 'لم يُنفّذ', short: 'لم يُنفّذ', cls: 'st-not' },
  postponed: { name: 'تأجيل', short: 'مؤجل', cls: 'st-post' },
};

export const targetName = (t) => T(TARGETS[t] || TARGETS.st);
export const domainName = (d) => DOMAINS[d]?.name || 'عام';

export function stageTag(p) {
  const st = p.stages || [];
  if (st.length > 1) return 'مشترك';
  return STAGES[st[0]]?.short || '';
}
export const showStageTags = () => (store.me?.settings?.stages || []).length > 1;

export function filterByStage(list, stage) {
  if (!stage) return list;
  if (stage === 'shared') return list.filter((p) => (p.stages || []).length > 1);
  return list.filter((p) => (p.stages || []).includes(stage));
}

// ---------- حالة التوثيق ----------
export function missingDocs(p) {
  const miss = [];
  if (p.status !== 'done') return miss;
  if (!p.exec_date) miss.push('تاريخ التنفيذ');
  if (!p.beneficiaries) miss.push('عدد المستفيدين');
  if (!p.report) miss.push('التقرير');
  if (!p.photo_count) miss.push('صور الشواهد');
  return miss;
}
export const isOverdue = (p, today = todayISO()) =>
  p.status === 'pending' && p.planned_date && p.planned_date < today;

// ---------- التقرير التلقائي ----------
export function writeReport(p, extra = {}) {
  const s = store.me?.settings || {};
  const t = store.me?.terms || {};
  const date = p.exec_date || p.planned_date;
  const n = p.beneficiaries;
  const goals = (p.goals || []).map((g) => T(g));
  const steps = (p.steps || []).map((g) => T(g));
  const im = p.impact || {};
  const lines = [];
  lines.push(`في إطار تنفيذ خطة التوجيه الطلابي للعام الدراسي ١٤٤٨هـ (${semName(p.semester)})، ${t.executed} ${t.counselor}${s.counselorName ? ` (${s.counselorName})` : ''} في ${s.school || t.school} برنامج «${T(p.title)}»${date ? ` يوم ${weekday(date)} ${hijriText(date)}` : ''}، ضمن مجال «${domainName(p.domain)}»، واستهدف البرنامج ${targetName(p.target)}${n ? `، وبلغ عدد المستفيدين (${ar(n)}) مستفيدًا` : ''}.`);
  if (goals.length) lines.push(`وهدف البرنامج إلى: ${goals.join('، و')}.`);
  if (steps.length) lines.push(`وقد نُفّذ وفق الإجراءات الآتية: ${steps.map((x, i) => `(${ar(i + 1)}) ${x}`).join('؛ ')}.`);
  const r = extra.rating;
  if (im.result) lines.push(`وأظهرت النتائج: ${im.result}.`);
  else lines.push(`وقد تفاعل المستفيدون مع البرنامج تفاعلًا إيجابيًا، وأسهم في تحقيق أهدافه.`);
  if (r && r.count) lines.push(`وبلغت نسبة رضا المشاركين عن البرنامج ${ar(r.pct)}٪ من خلال (${ar(r.count)}) تقييمًا عبر رمز QR.`);
  if (im.corrective) lines.push(`ويوصى بـ: ${im.corrective}.`);
  else lines.push(`ويوصى بمتابعة أثر البرنامج على ${t.students || 'المستفيدين'} وتعزيز مخرجاته في البرامج القادمة.`);
  return lines.join('\n');
}

// ---------- المؤشرات ----------
export function computeIndicators(programs, survey, inputs) {
  const today = todayISO();
  const due = programs.filter((p) => p.planned_date && p.planned_date <= today && p.status !== 'postponed');
  const done = programs.filter((p) => p.status === 'done');
  const dueDone = due.filter((p) => p.status === 'done');
  const res = {};
  res.exec = { value: due.length ? (dueDone.length / due.length) * 100 : null, detail: `${ar(dueDone.length)} من ${ar(due.length)} برنامجًا حان موعده (الإجمالي ${ar(programs.length)})` };

  const studentCount = +(store.me?.settings?.studentCount || 0);
  const pa = done.filter((p) => p.target === 'pa' && p.beneficiaries);
  const paAvg = pa.length ? pa.reduce((a, p) => a + (+p.beneficiaries || 0), 0) / pa.length : null;
  res.parents = {
    value: studentCount && paAvg !== null ? Math.min(100, (paAvg / studentCount) * 100) : null,
    detail: studentCount ? `متوسط حضور أولياء الأمور ${ar(Math.round(paAvg || 0))} من ${ar(studentCount)}` : T('أدخل عدد {students} في الإعدادات'),
  };

  const parts = [survey?.student?.pct, survey?.parent?.pct].filter((x) => x !== null && x !== undefined);
  res.satisfaction = {
    value: parts.length ? parts.reduce((a, b) => a + b, 0) / parts.length : null,
    detail: `استجابات ${T('{students}')}: ${ar(survey?.student?.count || 0)} — أولياء الأمور: ${ar(survey?.parent?.count || 0)}`,
  };

  const months = (inputs?.months || []).filter((m) => m && (m.absence !== '' || m.late !== '' || m.casesDetected !== ''));
  const num = (v) => (v === '' || v === undefined || v === null ? null : +v);
  const rate = (m) => {
    const a = [num(m.absence), num(m.late)].filter((x) => x !== null);
    return a.length ? a.reduce((x, y) => x + y, 0) / a.length : null;
  };
  const withRate = months.filter((m) => rate(m) !== null);
  if (withRate.length >= 2) {
    const f = rate(withRate[0]); const l = rate(withRate[withRate.length - 1]);
    res.absence = { value: f ? ((f - l) / f) * 100 : null, detail: `من ${ar(f.toFixed(1))}٪ إلى ${ar(l.toFixed(1))}٪` };
  } else res.absence = { value: null, detail: 'أدخل نسب الغياب والتأخر لشهرين على الأقل' };

  const det = months.reduce((a, m) => a + (num(m.casesDetected) || 0), 0);
  const hel = months.reduce((a, m) => a + (num(m.casesHelped) || 0), 0);
  res.cases = { value: det ? Math.min(100, (hel / det) * 100) : null, detail: det ? `${ar(hel)} من ${ar(det)} حالة` : 'أدخل الحالات المرصودة شهريًا' };

  const lastAcad = [...months].reverse().find((m) => num(m.laggards));
  res.academic = lastAcad
    ? { value: (num(lastAcad.improved) / num(lastAcad.laggards)) * 100, detail: `${ar(num(lastAcad.improved) || 0)} متحسن من ${ar(num(lastAcad.laggards))}` }
    : { value: null, detail: 'أدخل أعداد المتأخرين دراسيًا والمتحسنين' };

  for (const k of Object.keys(inputs?.overrides || {})) {
    const v = inputs.overrides[k];
    if (v !== '' && v !== null && v !== undefined) res[k] = { ...(res[k] || {}), value: +v, detail: 'قيمة مُدخلة يدويًا' };
  }
  return PLAN_INDICATORS.map((ind) => {
    const r = res[ind.key] || { value: null };
    const achieved = r.value !== null && r.value !== undefined ? r.value >= ind.target : null;
    return { ...ind, name: T(ind.name), how: T(ind.how), ...r, achieved };
  });
}

export function calendarCoverage(programs) {
  return CAL_INDICATORS.map((ci) => {
    const linked = programs.filter((p) => calIndicatorsFor(p).includes(ci.key));
    const done = linked.filter((p) => p.status === 'done');
    return { ...ci, name: T(ci.name), linked: linked.length, done: done.length,
      ratio: linked.length ? (done.length / linked.length) * 100 : null };
  });
}

// ---------- التنبيهات الذكية ----------
export function alerts(programs, survey) {
  const today = todayISO();
  const out = [];
  const overdue = programs.filter((p) => isOverdue(p, today));
  if (overdue.length) out.push({ type: 'danger', icon: '⏰', text: `${ar(overdue.length)} برنامجًا فات موعده دون تسجيل تنفيذ`, href: '#/tracker?f=overdue' });
  const miss = programs.filter((p) => missingDocs(p).length);
  if (miss.length) out.push({ type: 'warn', icon: '📎', text: `${ar(miss.length)} برنامجًا منفذًا ينقصه توثيق (صور/تقرير/مستفيدون)`, href: '#/tracker?f=missing' });
  const soonPa = programs.filter((p) => p.target === 'pa' && p.status === 'pending' && p.planned_date >= today && p.planned_date <= addDays(today, 7));
  for (const p of soonPa.slice(0, 2)) out.push({ type: 'info', icon: '👨‍👩‍👧', text: `برنامج قادم لأولياء الأمور: «${T(p.title)}» يوم ${weekday(p.planned_date)}`, href: `#/program/${p.id}` });
  const y = today.slice(0, 4);
  for (const o of OCCASIONS) {
    for (const yy of [y, String(+y + 1)]) {
      const iso = `${yy}-${o.md}`;
      if (iso >= today && iso <= addDays(today, 10)) out.push({ type: 'info', icon: '📅', text: `مناسبة قريبة: ${o.name} (${hijriText(iso)})` });
    }
  }
  if (survey?.interviews?.pending) out.push({ type: 'danger', icon: '🔒', text: `${ar(survey.interviews.pending)} طلب مقابلة سري بانتظارك`, href: '#/surveys?tab=interviews' });
  const sens = (survey?.interviews?.items || []).filter((i) => i.sensitive && !i.handled);
  if (sens.length) out.unshift({ type: 'danger', icon: '⚠️', text: `${ar(sens.length)} طلب مقابلة يتضمن عبارات حساسة — يُنصح بالمبادرة فورًا`, href: '#/surveys?tab=interviews' });
  return out;
}
