// محرك تقارير PDF — يُطبع من المتصفح (نص حاد قابل للبحث)
import { html, useEffect, useState, useStore, store, api, loadPrograms, loadCalendar, ar, pct, hijri, hijriText, weekday, weekName, semName, T, origin, todayISO, setStore } from './lib.js';
import { Loading, StageFilter } from './components.js';
import { DOMAINS, TARGETS, STAGES, STATUS, filterByStage, stageTag, showStageTags, computeIndicators, calendarCoverage, missingDocs, writeReport } from './logic.js';
import { semesterMonths, MONTH_FIELDS } from './pages/indicators.js';
import { problemAnalysis } from './pages/surveys.js';
import { TASK_STATES } from './pages/weekly.js';
import { REC_STATES } from './pages/committee.js';

const TITLES = {
  plan: 'خطة التوجيه الطلابي', 'plan-brief': 'خطة التوجيه الطلابي (مختصرة)', tracker: 'سجل متابعة تنفيذ البرامج',
  record: 'سجل البرامج الإرشادية', 'program-reports': 'تقارير تنفيذ البرامج', program: 'تقرير تنفيذ برنامج',
  attendance: 'كشف حضور برنامج', indicators: 'تقرير مؤشرات الخطة', semester: 'التقرير الفصلي للتوجيه الطلابي',
  surveys: 'تقرير نتائج الاستبانات', remedial: 'تقرير الخطة العلاجية (قائمة المشكلات)', weekly: 'متابعة خطة عمل الموجه الطلابي',
  'weekly-all': 'متابعة خطة العمل الأسبوعية', decision: 'قرار تشكيل لجنة التوجيه الطلابي', minutes: 'محاضر اجتماعات لجنة التوجيه الطلابي',
  full: 'السجل الكامل للتوجيه الطلابي', poster: 'ملصق QR', 'survey-poster': 'ملصق الاستبانة',
  'blank-attendance': 'كشف حضور (نموذج فارغ)', 'blank-program': 'تقرير تنفيذ برنامج (نموذج فارغ)', 'blank-weekly': 'متابعة خطة العمل الأسبوعية (نموذج فارغ)', 'blank-minutes': 'محضر اجتماع (نموذج فارغ)',
};

const NEEDS_DETAILS = new Set(['program', 'attendance', 'program-reports', 'full', 'poster']);

function useCtx(kind, arg) {
  const s = useStore();
  const [ctx, setCtx] = useState(null);
  useEffect(() => {
    (async () => {
      const [programs, weeks] = await Promise.all([loadPrograms(), loadCalendar()]);
      const [survey, indicators, committee, meetings, weekly, lib, surveysMod] = await Promise.all([
        api(`/api/surveys/summary?semester=${s.sem}`).catch(() => ({})),
        api(`/api/kv/indicators:${s.sem}`).catch(() => null),
        api('/api/kv/committee').catch(() => null),
        api('/api/kv/meetings').catch(() => []),
        api(`/api/kv?prefix=weekly:${s.sem}:`).catch(() => ({})),
        import('/shared/library.js'),
        import('/shared/surveys.js'),
      ]);
      let details = {};
      if (NEEDS_DETAILS.has(kind)) {
        const ids = arg ? [+arg] : programs.filter((p) => p.status === 'done').map((p) => p.id);
        const list = await Promise.all(ids.map((id) => api(`/api/programs/${id}`).catch(() => null)));
        for (const d of list) if (d) details[d.id] = d;
      }
      setCtx({ programs, weeks, survey, indicators: indicators || { months: [] }, committee: committee || {}, meetings: meetings || [], weekly, lib, surveysMod, details });
    })();
  }, [kind, arg]);
  return ctx;
}

export function PrintPage({ kind, arg, query }) {
  const s = useStore();
  const ctx = useCtx(kind, arg);
  useEffect(() => { document.body.classList.add('printing'); return () => document.body.classList.remove('printing'); }, []);
  const title = T(TITLES[kind] || 'تقرير');
  const back = () => (history.length > 1 ? history.back() : (location.hash = '#/reports'));
  return html`<div class="print-root">
    <div class="print-bar">
      <button class="btn sm" onClick=${back}>→ رجوع</button>
      <b class="grow">${title}</b>
      <div class="no-print" style="filter:invert(0)"><${StageFilter} /></div>
      <button class="btn primary" onClick=${() => window.print()}>🖨️ طباعة / حفظ PDF</button>
    </div>
    ${!ctx ? html`<${Loading} />` : html`<div class="sheet"><${Doc} kind=${kind} arg=${arg} ctx=${{ ...ctx, programs: filterByStage(ctx.programs, s.stageFilter) }} title=${title} /></div>`}
  </div>`;
}

// ---------- الترويسة ----------
function Header() {
  const st = store.me.settings;
  return html`<div class="phead">
    <div class="r">المملكة العربية السعودية<br />وزارة التعليم<br />${st.region ? `الإدارة العامة للتعليم ${st.region}` : 'الإدارة العامة للتعليم'}${st.office ? html`<br />${st.office}` : ''}<br />${st.school || T('{school}')}</div>
    <div class="c">${store.me.hasLogo ? html`<img src="/api/logo" alt="الشعار" />` : html`<div class="emblem">وزارة التعليم<div style="font-size:8pt;font-weight:500">Ministry of Education</div></div>`}</div>
    <div class="l">التوجيه الطلابي<br />العام الدراسي ١٤٤٨هـ<br />${semName(store.sem)}<br /><span style="font-weight:400">تاريخ الطباعة: ${hijri(todayISO())}</span></div>
  </div>`;
}

function Signs({ extra }) {
  const st = store.me.settings;
  return html`<div class="psign">
    <div>${T('{counselor}')}<div>${st.counselorName || ''}</div><div class="line"></div>التوقيع</div>
    ${extra}
    <div>${T('{principal}')}<div>${st.principalName || ''}</div><div class="line"></div>التوقيع والختم</div>
  </div>`;
}

function Doc({ kind, arg, ctx, title }) {
  const sections = buildSections(kind, arg, ctx, title);
  return html`<table class="pdoc"><thead><tr><td><${Header} /></td></tr></thead>
    <tbody><tr><td>${sections.map((sec, i) => html`<section style=${i ? 'break-before:page;page-break-before:always' : ''}>${sec}</section>`)}</td></tr></tbody></table>`;
}

const filterNote = () => (store.stageFilter ? ` — المرحلة: ${store.stageFilter === 'shared' ? 'البرامج المشتركة' : STAGES[store.stageFilter].name}` : '');
const Tag = ({ p }) => (showStageTags() && stageTag(p) ? html` <span class="pchip">${stageTag(p)}</span>` : '');
const Bar = ({ v }) => html`<div class="pbar"><i style=${`width:${Math.max(0, Math.min(100, v || 0))}%`}></i></div>`;

function buildSections(kind, arg, ctx, title) {
  const s = (t) => html`<div class="p-title">${t}</div>`;
  switch (kind) {
    case 'plan': return [secPlan(ctx, false)];
    case 'plan-brief': return [secPlan(ctx, true)];
    case 'tracker': return [secTracker(ctx)];
    case 'record': return [secRecord(ctx)];
    case 'program': return [secProgram(ctx, ctx.details[+arg])];
    case 'program-reports': {
      const list = ctx.programs.filter((p) => p.status === 'done' && ctx.details[p.id]);
      return list.length ? list.map((p) => secProgram(ctx, ctx.details[p.id])) : [html`${s(title)}<p>لا توجد برامج منفذة.</p>`];
    }
    case 'attendance': return [secAttendance(ctx, ctx.details[+arg])];
    case 'indicators': return [secIndicators(ctx)];
    case 'semester': return [secSemester(ctx)];
    case 'surveys': return [secSurveys(ctx)];
    case 'remedial': return [secRemedial(ctx)];
    case 'weekly': return [secWeekly(ctx, +arg)];
    case 'weekly-all': {
      const wks = Object.keys(ctx.weekly).map((k) => +k.split(':')[2]).sort((a, b) => a - b);
      return wks.length ? wks.map((w) => secWeekly(ctx, w)) : [html`${s(title)}<p>لم تُحفظ متابعات أسبوعية بعد.</p>`];
    }
    case 'decision': return [secDecision(ctx)];
    case 'minutes': {
      const ms = arg !== undefined ? [ctx.meetings[+arg]].filter(Boolean) : ctx.meetings;
      return ms.length ? ms.map((m) => secMinutes(ctx, m)) : [html`${s(title)}<p>لا توجد محاضر.</p>`];
    }
    case 'poster': return [secPoster(ctx, ctx.details[+arg])];
    case 'survey-poster': return [secSurveyPoster(ctx, arg)];
    case 'blank-attendance': return [secAttendance(ctx, null)];
    case 'blank-program': return [secBlankProgram()];
    case 'blank-weekly': return [secWeekly(ctx, null)];
    case 'blank-minutes': return [secMinutes(ctx, null)];
    case 'full': return secFull(ctx);
    default: return [s('تقرير غير معروف')];
  }
}

// ---------- الخطة ----------
function secPlan(ctx, brief) {
  const weeks = ctx.weeks;
  const rows = [];
  for (const w of weeks) {
    if (w.holiday) { rows.push(html`<tr><td class="wk" colspan=${brief ? 4 : 7} style="background:#fff4e0">${w.holiday} (${hijri(w.start, { year: false })} – ${hijri(w.end)})</td></tr>`); continue; }
    const items = ctx.programs.filter((p) => p.week === w.study);
    if (!items.length) continue;
    items.forEach((p, i) => rows.push(html`<tr>
      ${i === 0 && html`<td class="wk" rowspan=${items.length}>${weekName(w.study)}<div style="font-weight:400;font-size:8pt">${hijri(w.start, { year: false })} – ${hijri(w.end, { year: false })}</div>${w.notes.length ? html`<div style="font-weight:400;font-size:7.5pt;color:#9a5b00">${w.notes.join('، ')}</div>` : ''}</td>`}
      <td><b>${T(p.title)}</b><${Tag} p=${p} /></td>
      ${!brief && html`<td style="font-size:8.5pt"><ul>${p.goals.map((g) => html`<li>${T(g)}</li>`)}</ul></td>`}
      ${!brief && html`<td style="font-size:8.5pt">${DOMAINS[p.domain]?.name}</td>`}
      <td style="font-size:8.5pt">${T(TARGETS[p.target] || '')}</td>
      <td class="nowrap" style="font-size:8.5pt">${weekday(p.planned_date)}<br />${hijri(p.planned_date)}</td>
      ${!brief && html`<td style="font-size:8.5pt">${T('{counselor}')}</td>`}
    </tr>`));
  }
  return html`<div class="p-title">${T('خطة التوجيه الطلابي')} — ${semName(store.sem)} ١٤٤٨هـ${brief ? ' (مختصرة)' : ''}</div>
    <div class="p-sub">${ar(ctx.programs.length)} برنامجًا${filterNote()} • ${store.me.settings.calendar === 'makkah' ? 'تقويم مكة المكرمة والمدينة المنورة وجدة والطائف' : 'التقويم العام'} • التواريخ بتقويم أم القرى</div>
    <table class="ptbl"><thead><tr><th>الأسبوع</th><th>البرنامج</th>${!brief && html`<th>الأهداف</th><th>المجال</th>`}<th>الفئة المستهدفة</th><th>موعد التنفيذ</th>${!brief && html`<th>المسؤول</th>`}</tr></thead>
    <tbody>${rows}</tbody></table>
    <${Signs} />`;
}

// ---------- سجل المتابعة ----------
function secTracker(ctx) {
  const done = ctx.programs.filter((p) => p.status === 'done');
  const by = (st) => ctx.programs.filter((p) => p.status === st).length;
  return html`<div class="p-title">سجل متابعة تنفيذ برامج التوجيه الطلابي</div>
    <div class="p-sub">${filterNote() || 'جميع المراحل'}</div>
    <div class="pkv">
      <div><b>إجمالي البرامج</b>${ar(ctx.programs.length)}</div><div><b>نُفّذ</b>${ar(done.length)}</div>
      <div><b>لم يُنفّذ / مؤجل</b>${ar(by('not_done'))} / ${ar(by('postponed'))}</div><div><b>إجمالي المستفيدين</b>${ar(done.reduce((a, p) => a + (+p.beneficiaries || 0), 0))}</div>
    </div>
    <table class="ptbl"><thead><tr><th>م</th><th>البرنامج</th><th>الأسبوع</th><th>الموعد المخطط</th><th>الحالة</th><th>تاريخ التنفيذ</th><th>المستفيدون</th><th>الشواهد</th><th>ملاحظات التوثيق</th></tr></thead>
    <tbody>${ctx.programs.map((p, i) => html`<tr><td>${ar(i + 1)}</td><td>${T(p.title)}<${Tag} p=${p} /></td><td class="nowrap">${weekName(p.week)}</td><td class="nowrap">${hijri(p.planned_date)}</td>
      <td class="nowrap">${STATUS[p.status].short}</td><td class="nowrap">${p.exec_date ? hijri(p.exec_date) : '—'}</td><td style="text-align:center">${ar(p.beneficiaries)}</td>
      <td class="nowrap">صور: ${ar(p.photo_count)} • حضور: ${ar(p.attend_count)}</td><td style="font-size:8pt">${missingDocs(p).join('، ') || (p.status === 'done' ? 'مكتمل' : '')}</td></tr>`)}</tbody></table>
    <${Signs} />`;
}

// ---------- سجل البرامج الإرشادية ----------
function secRecord(ctx) {
  const done = ctx.programs.filter((p) => p.status === 'done');
  return html`<div class="p-title">سجل البرامج الإرشادية المنفذة</div><div class="p-sub">${ar(done.length)} برنامجًا منفذًا${filterNote()}</div>
    <table class="ptbl"><thead><tr><th>م</th><th style="width:22%">البرنامج</th><th>المجال</th><th>تاريخ التنفيذ</th><th>المستفيدون</th><th style="width:45%">ملخص التقرير</th></tr></thead>
    <tbody>${done.map((p, i) => html`<tr><td>${ar(i + 1)}</td><td><b>${T(p.title)}</b><${Tag} p=${p} /></td><td style="font-size:8.5pt">${DOMAINS[p.domain]?.name}</td>
      <td class="nowrap">${weekday(p.exec_date)}<br />${hijri(p.exec_date)}</td><td style="text-align:center">${ar(p.beneficiaries)}</td>
      <td style="font-size:8.5pt">${(p.report || '').slice(0, 420)}${(p.report || '').length > 420 ? '…' : ''}</td></tr>`)}</tbody></table>
    <${Signs} />`;
}

// ---------- تقرير تنفيذ برنامج ----------
function secProgram(ctx, p) {
  if (!p) return html`<p>البرنامج غير متاح.</p>`;
  const report = p.report || (p.status === 'done' ? writeReport(p, { rating: p.rating }) : '');
  const im = p.impact || {};
  return html`<div class="p-title">تقرير تنفيذ برنامج: ${T(p.title)}</div>
    <div class="pkv">
      <div><b>المجال</b>${DOMAINS[p.domain]?.name}</div><div><b>الفئة المستهدفة</b>${T(TARGETS[p.target] || '')}${showStageTags() ? ` — ${stageTag(p)}` : ''}</div>
      <div><b>تاريخ التنفيذ</b>${p.exec_date ? `${weekday(p.exec_date)} ${hijri(p.exec_date)}` : '—'}</div><div><b>عدد المستفيدين</b>${ar(p.beneficiaries)}</div>
      <div><b>الأسبوع</b>${weekName(p.week)}</div><div><b>الحالة</b>${STATUS[p.status].short}</div>
      <div><b>المنفذ</b>${T('{counselor}')}</div><div><b>رضا المشاركين (QR)</b>${p.rating?.count ? `${ar(p.rating.pct)}٪ (${ar(p.rating.count)})` : '—'}</div>
    </div>
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px">
      <div class="pbox"><b>الأهداف</b><ol style="margin:2px 0">${p.goals.map((g) => html`<li>${T(g)}</li>`)}</ol></div>
      <div class="pbox"><b>خطوات التنفيذ</b><ol style="margin:2px 0">${p.steps.map((g) => html`<li>${T(g)}</li>`)}</ol></div>
    </div>
    <div class="pbox"><b>التقرير</b><div class="pre">${report || '—'}</div></div>
    ${(im.baseline || im.target || im.result || im.corrective) && html`<table class="ptbl"><thead><tr><th>خط الأساس</th><th>المستهدف</th><th>النتيجة</th><th>الإجراء التصحيحي</th></tr></thead>
      <tbody><tr><td>${im.baseline || '—'}</td><td>${im.target || '—'}</td><td>${im.result || '—'}</td><td>${im.corrective || '—'}</td></tr></tbody></table>`}
    ${store.me.readonly ? html`<p class="pnote">صور الشواهد متاحة في حساب ${T('{counselor}')} فقط.</p>`
      : p.photos?.length ? html`<div class="p-h2">صور الشواهد</div><div class="pphotos">${p.photos.map((ph) => html`<img src=${`/api/photos/${ph.id}`} alt="شاهد" />`)}</div>` : ''}
    <${Signs} />`;
}

// ---------- كشف الحضور ----------
function secAttendance(ctx, p) {
  const rows = p ? p.attendance : [];
  const n = Math.max(rows.length, p ? 0 : 25);
  return html`<div class="p-title">كشف حضور برنامج${p ? `: ${T(p.title)}` : ''}</div>
    <div class="pkv"><div><b>البرنامج</b>${p ? T(p.title) : ''}</div><div><b>التاريخ</b>${p ? hijri(p.exec_date || p.planned_date) : ''}</div><div><b>الفئة المستهدفة</b>${p ? T(TARGETS[p.target] || '') : ''}</div><div><b>عدد الحاضرين</b>${p ? ar(rows.length) : ''}</div></div>
    <table class="ptbl"><thead><tr><th style="width:40px">م</th><th>الاسم</th><th style="width:22%">الصف</th><th style="width:22%">التوقيع</th></tr></thead>
    <tbody>${Array.from({ length: n }, (_, i) => html`<tr style="height:24px"><td style="text-align:center">${ar(i + 1)}</td><td>${rows[i]?.name || ''}</td><td>${rows[i]?.class || ''}</td><td></td></tr>`)}</tbody></table>
    <${Signs} />`;
}

// ---------- المؤشرات ----------
function secIndicators(ctx) {
  const months = semesterMonths(ctx.weeks).map((m, i) => ({ month: m, ...(ctx.indicators.months?.[i] || {}) }));
  const inds = computeIndicators(ctx.programs, ctx.survey, { ...ctx.indicators, months });
  const cov = calendarCoverage(ctx.programs);
  return html`<div class="p-title">تقرير مؤشرات خطة التوجيه الطلابي</div><div class="p-sub">${semName(store.sem)}${filterNote()}</div>
    <table class="ptbl"><thead><tr><th>م</th><th>المؤشر</th><th>المستهدف</th><th>المتحقق</th><th style="width:16%">النسبة</th><th>الحالة</th><th>البيان</th></tr></thead>
    <tbody>${inds.map((i, k) => html`<tr><td>${ar(k + 1)}</td><td><b>${i.name}</b><div class="pnote">${i.how}</div></td><td style="text-align:center">${ar(i.target)}٪</td>
      <td style="text-align:center"><b>${pct(i.value)}</b></td><td><${Bar} v=${i.value} /></td><td>${i.achieved === null ? 'بانتظار البيانات' : i.achieved ? 'متحقق' : 'دون المستهدف'}</td><td style="font-size:8.5pt">${i.detail}</td></tr>`)}</tbody></table>
    <div class="p-h2">المتابعة الشهرية</div>
    <table class="ptbl"><thead><tr><th>الشهر</th>${MONTH_FIELDS.map(([, n]) => html`<th>${n}</th>`)}</tr></thead>
    <tbody>${months.map((m) => html`<tr><td class="wk">${m.month}</td>${MONTH_FIELDS.map(([k]) => html`<td style="text-align:center">${m[k] !== undefined && m[k] !== '' ? ar(m[k]) : '—'}</td>`)}</tr>`)}</tbody></table>
    <div class="p-h2">تغطية مؤشرات التقويم المدرسي</div>
    <table class="ptbl"><thead><tr><th>م</th><th>المؤشر</th><th>البرامج المرتبطة</th><th>المنفذ</th><th style="width:20%">نسبة التغطية</th></tr></thead>
    <tbody>${cov.map((c, i) => html`<tr><td>${ar(i + 1)}</td><td>${c.name}</td><td style="text-align:center">${ar(c.linked)}</td><td style="text-align:center">${ar(c.done)}</td><td><${Bar} v=${c.ratio} /> ${pct(c.ratio)}</td></tr>`)}</tbody></table>
    <${Signs} />`;
}

// ---------- التقرير الفصلي ----------
function secSemester(ctx) {
  const ps = ctx.programs;
  const done = ps.filter((p) => p.status === 'done');
  const months = semesterMonths(ctx.weeks).map((m, i) => ({ month: m, ...(ctx.indicators.months?.[i] || {}) }));
  const inds = computeIndicators(ps, ctx.survey, { ...ctx.indicators, months });
  const byDomain = Object.entries(DOMAINS).map(([k, d]) => {
    const l = ps.filter((p) => p.domain === k);
    return { name: d.name, total: l.length, done: l.filter((p) => p.status === 'done').length, benef: l.reduce((a, p) => a + (+p.beneficiaries || 0), 0) };
  }).filter((x) => x.total);
  const weak = inds.filter((i) => i.achieved === false);
  const notDone = ps.filter((p) => p.status === 'not_done' || p.status === 'postponed');
  return html`<div class="p-title">التقرير الفصلي للتوجيه الطلابي — ${semName(store.sem)} ١٤٤٨هـ</div><div class="p-sub">${filterNote()}</div>
    <div class="pkv">
      <div><b>البرامج المخططة</b>${ar(ps.length)}</div><div><b>البرامج المنفذة</b>${ar(done.length)}</div>
      <div><b>نسبة التنفيذ</b>${pct(inds[0].value)}</div><div><b>إجمالي المستفيدين</b>${ar(done.reduce((a, p) => a + (+p.beneficiaries || 0), 0))}</div>
      <div><b>استجابات رضا ${T('{students}')}</b>${ar(ctx.survey?.student?.count || 0)}</div><div><b>استجابات أولياء الأمور</b>${ar(ctx.survey?.parent?.count || 0)}</div>
      <div><b>محاضر اللجنة</b>${ar(ctx.meetings.length)}</div><div><b>طلبات المقابلة</b>${ar(ctx.survey?.interviews?.count || 0)}</div>
    </div>
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px">
      <div><div class="p-h2">الإنجاز حسب المجال</div><table class="ptbl"><thead><tr><th>المجال</th><th>المخطط</th><th>المنفذ</th><th>المستفيدون</th></tr></thead>
        <tbody>${byDomain.map((d) => html`<tr><td>${d.name}</td><td style="text-align:center">${ar(d.total)}</td><td style="text-align:center">${ar(d.done)}</td><td style="text-align:center">${ar(d.benef)}</td></tr>`)}</tbody></table></div>
      <div><div class="p-h2">المؤشرات</div><table class="ptbl"><thead><tr><th>المؤشر</th><th>المستهدف</th><th>المتحقق</th></tr></thead>
        <tbody>${inds.map((i) => html`<tr><td>${i.name}</td><td style="text-align:center">${ar(i.target)}٪</td><td style="text-align:center">${pct(i.value)}</td></tr>`)}</tbody></table></div>
    </div>
    <div class="p-h2">نقاط القوة</div>
    <div class="pbox">${done.length ? `تنفيذ ${ar(done.length)} برنامجًا استفاد منها ${ar(done.reduce((a, p) => a + (+p.beneficiaries || 0), 0))} مستفيدًا` : 'لا توجد بيانات كافية'}${inds.filter((i) => i.achieved).length ? `، وتحقق مؤشرات: ${inds.filter((i) => i.achieved).map((i) => i.name).join('، ')}` : ''}.</div>
    <div class="p-h2">فرص التحسين والتوصيات</div>
    <div class="pbox"><ul style="margin:0">
      ${weak.map((i) => html`<li>رفع مؤشر «${i.name}» إلى المستهدف (${ar(i.target)}٪) عبر برامج مركزة ومتابعة شهرية.</li>`)}
      ${notDone.length ? html`<li>جدولة البرامج غير المنفذة أو المؤجلة (${ar(notDone.length)}) في الفصل القادم.</li>` : ''}
      <li>الاستمرار في توثيق البرامج بالشواهد وقياس الأثر.</li>
      <li>تعزيز الشراكة مع الأسرة ورفع نسبة مشاركة أولياء الأمور.</li>
    </ul></div>
    <${Signs} extra=${store.me.settings.supervisorName ? html`<div>${T('{supervisor}')}<div>${store.me.settings.supervisorName}</div><div class="line"></div>الاطلاع</div>` : ''} />`;
}

// ---------- الاستبانات ----------
function secSurveys(ctx) {
  const m = ctx.surveysMod;
  const kids = (store.me.settings.stages || []).every((x) => x === 'kg' || x === 'early');
  const block = (k, qs, n) => html`<div class="p-h2">${n} — ${ar(ctx.survey?.[k]?.count || 0)} استجابة، نسبة الرضا العامة ${pct(ctx.survey?.[k]?.pct)}</div>
    <table class="ptbl"><thead><tr><th>م</th><th>العبارة</th><th>المتوسط (من ٣)</th><th style="width:25%">نسبة الموافقة</th></tr></thead>
    <tbody>${qs.map((q, i) => { const a = ctx.survey?.[k]?.avg?.[i]; const v = a ? ((a - 1) / 2) * 100 : null; return html`<tr><td>${ar(i + 1)}</td><td>${T(q)}</td><td style="text-align:center">${a ? ar(a.toFixed(2)) : '—'}</td><td><${Bar} v=${v} /> ${pct(v)}</td></tr>`; })}</tbody></table>`;
  return html`<div class="p-title">تقرير نتائج استبانات الرضا</div><div class="p-sub">${semName(store.sem)}</div>
    ${block('student', kids ? m.STUDENT_SAT_KIDS : m.STUDENT_SAT, `رضا ${T('{students}')}`)}
    ${block('parent', m.PARENT_SAT, 'رضا أولياء الأمور')}
    <div class="pbox">تقييم البرامج عبر رمز QR: ${ar(ctx.survey?.programRatings?.count || 0)} تقييمًا بنسبة رضا ${pct(ctx.survey?.programRatings?.pct)}.</div>
    <${Signs} />`;
}

// ---------- الخطة العلاجية ----------
function secRemedial(ctx) {
  const pa = problemAnalysis(ctx.survey || {}, ctx.surveysMod);
  return html`<div class="p-title">تقرير تحليل قائمة مشكلات ${T('{students}')} والخطة العلاجية</div>
    <div class="p-sub">${ar(pa.n)} استجابة سرية بلا أسماء — ${semName(store.sem)}</div>
    <div class="p-h2">ترتيب المجالات</div>
    <table class="ptbl"><thead><tr><th>الترتيب</th><th>المجال</th><th>متوسط الانتشار</th><th>أعلى العبارات</th><th>البرامج العلاجية المقترحة</th></tr></thead>
    <tbody>${pa.domains.map((d, i) => html`<tr><td style="text-align:center">${ar(i + 1)}</td><td><b>${d.name}</b></td><td><${Bar} v=${d.avg} /> ${pct(d.avg)}</td>
      <td style="font-size:8.5pt"><ul>${d.top.map((r) => html`<li>${r.text} (${pct(r.pct)})</li>`)}</ul></td>
      <td style="font-size:8.5pt">${remedialNames(d.prog)}</td></tr>`)}</tbody></table>
    <div class="p-h2">أعلى ١٥ مشكلة</div>
    <table class="ptbl"><thead><tr><th>م</th><th>العبارة</th><th>المجال</th><th>التكرار</th><th>النسبة</th></tr></thead>
    <tbody>${pa.ranked.slice(0, 15).map((r, i) => html`<tr><td>${ar(i + 1)}</td><td>${r.text}</td><td>${ctx.surveysMod.PROBLEM_DOMAINS.find((d) => d.key === r.domain).name}</td><td style="text-align:center">${ar(r.count)}</td><td style="text-align:center">${pct(r.pct)}</td></tr>`)}</tbody></table>
    <p class="pnote">طلبات المقابلة السرية لا تُطبع في هذا التقرير حفاظًا على الخصوصية.</p>
    <${Signs} />`;
}
let BANK = null;
import('/shared/programs.js').then((m) => { BANK = m; });
const remedialNames = (codes) => (BANK ? codes.map((c) => BANK.PROGRAMS.find((p) => p.c === c)).filter(Boolean).map((p) => T(p.n)).join('، ') : '');

// ---------- المتابعة الأسبوعية ----------
function secWeekly(ctx, wk) {
  const d = wk ? ctx.weekly[`weekly:${store.sem}:${wk}`] || {} : {};
  const w = wk ? ctx.weeks.find((x) => x.study === wk) : null;
  const progs = wk ? ctx.programs.filter((p) => p.week === wk) : [];
  const stName = (k) => TASK_STATES.find(([x]) => x === k)?.[1] || '';
  return html`<div class="p-title">${T('متابعة خطة عمل {counselor}')}</div>
    <div class="pkv"><div><b>الأسبوع</b>${wk ? weekName(wk) : ''}</div><div><b>من</b>${w ? hijri(w.start) : ''}</div><div><b>إلى</b>${w ? hijri(w.end) : ''}</div><div><b>القيمة المعززة</b>${d.value || ''}</div></div>
    <div style="display:grid;grid-template-columns:3fr 2fr;gap:10px">
      <table class="ptbl"><thead><tr><th>م</th><th>المهمة</th>${TASK_STATES.map(([, n]) => html`<th>${n}</th>`)}</tr></thead>
        <tbody>${ctx.lib.WEEKLY_TASKS.map((t, i) => html`<tr><td>${ar(i + 1)}</td><td>${T(t)}</td>${TASK_STATES.map(([k]) => html`<td style="text-align:center">${d.tasks?.[i] === k ? '✔' : ''}</td>`)}</tr>`)}</tbody></table>
      <div>
        <table class="ptbl"><thead><tr><th>البيان</th><th>العدد</th></tr></thead>
          <tbody>${ctx.lib.WEEKLY_COUNTERS.map((c) => html`<tr><td>${c.name}</td><td style="text-align:center;width:60px">${wk ? ar(d.counters?.[c.key] || 0) : ''}</td></tr>`)}</tbody></table>
        <table class="ptbl"><thead><tr><th>برامج الأسبوع</th><th>الحالة</th></tr></thead>
          <tbody>${(progs.length ? progs : [{}, {}, {}]).map((p) => html`<tr style="height:22px"><td>${p.title ? T(p.title) : ''}</td><td>${p.status ? STATUS[p.status].short : ''}</td></tr>`)}</tbody></table>
      </div>
    </div>
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px">
      <div class="pbox" style="min-height:50px"><b>اللجان المشارك فيها:</b> <span class="pre">${d.committees || ''}</span></div>
      <div class="pbox" style="min-height:50px"><b>ملاحظات ومعوقات:</b> <span class="pre">${d.notes || ''}</span></div>
    </div>
    <${Signs} />`;
}

// ---------- اللجنة ----------
function secDecision(ctx) {
  const members = ctx.committee.members || ctx.lib.COMMITTEE_MEMBERS.map((m) => ({ ...m, name: '' }));
  return html`<div class="p-title">قرار تشكيل لجنة التوجيه الطلابي للعام الدراسي ١٤٤٨هـ</div>
    ${ctx.committee.date && html`<div class="p-sub">التاريخ: ${hijriText(ctx.committee.date)}</div>`}
    <div class="pbox pre">${T(ctx.committee.text || ctx.lib.COMMITTEE_DECISION)}</div>
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px">
      <table class="ptbl"><thead><tr><th>م</th><th>الاسم</th><th>العمل</th><th>الصفة</th><th>التوقيع</th></tr></thead>
        <tbody>${members.map((m, i) => html`<tr><td>${ar(i + 1)}</td><td>${m.name || ''}</td><td>${T(m.title)}</td><td>${m.role}</td><td style="width:80px"></td></tr>`)}</tbody></table>
      <div class="pbox"><b>مهام اللجنة</b><ol style="margin:4px 0">${ctx.lib.COMMITTEE_TASKS.map((t) => html`<li>${T(t)}</li>`)}</ol></div>
    </div>
    <div class="psign"><div>${T('{principal}')}<div>${store.me.settings.principalName || ''}</div><div class="line"></div>التوقيع والختم</div></div>`;
}

function secMinutes(ctx, m) {
  const blank = !m;
  m = m || { no: '', date: '', place: '', attendees: [], agenda: ['', '', '', ''], prevRecs: [], recs: [{}, {}, {}, {}] };
  const st = (k) => REC_STATES.find(([x]) => x === k)?.[1] || '';
  return html`<div class="p-title">محضر اجتماع لجنة التوجيه الطلابي ${m.no ? `رقم (${ar(m.no)})` : ''}</div>
    <div class="pkv"><div><b>اليوم</b>${m.date ? weekday(m.date) : ''}</div><div><b>التاريخ</b>${m.date ? hijri(m.date) : ''}</div><div><b>المكان</b>${m.place || ''}</div><div><b>الحضور</b>${blank ? '' : ar(m.attendees.filter((a) => a.present).length)}</div></div>
    ${m.prevRecs?.length ? html`<div class="p-h2">متابعة توصيات الاجتماع السابق</div>
      <table class="ptbl"><thead><tr><th>م</th><th>التوصية</th><th>حالة التنفيذ</th></tr></thead><tbody>${m.prevRecs.map((r, i) => html`<tr><td>${ar(i + 1)}</td><td>${r.text}</td><td>${st(r.status)}</td></tr>`)}</tbody></table>` : ''}
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px">
      <div><div class="p-h2">جدول الأعمال</div><table class="ptbl"><tbody>${m.agenda.map((a, i) => html`<tr style="height:22px"><td style="width:30px">${ar(i + 1)}</td><td>${a}</td></tr>`)}</tbody></table></div>
      <div><div class="p-h2">التوصيات</div><table class="ptbl"><thead><tr><th>م</th><th>التوصية</th><th>المسؤول</th></tr></thead><tbody>${m.recs.map((r, i) => html`<tr style="height:22px"><td>${ar(i + 1)}</td><td>${r.text || ''}</td><td>${r.responsible || ''}</td></tr>`)}</tbody></table></div>
    </div>
    <div class="p-h2">توقيع الأعضاء</div>
    <table class="ptbl"><thead><tr><th>م</th><th>الاسم</th><th>الحضور</th><th>التوقيع</th></tr></thead>
      <tbody>${(blank ? Array.from({ length: 7 }, () => ({})) : m.attendees).map((a, i) => html`<tr style="height:22px"><td>${ar(i + 1)}</td><td>${a.name || ''}</td><td>${blank ? '' : a.present ? 'حاضر' : 'غائب'}</td><td></td></tr>`)}</tbody></table>`;
}

function secBlankProgram() {
  const row = (l) => html`<div class="pbox" style="min-height:48px"><b>${l}:</b></div>`;
  return html`<div class="p-title">تقرير تنفيذ برنامج</div>
    <div class="pkv"><div><b>اسم البرنامج</b><br /></div><div><b>المجال</b></div><div><b>تاريخ التنفيذ</b></div><div><b>عدد المستفيدين</b></div></div>
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px">${row('الأهداف')}${row('خطوات التنفيذ')}</div>
    ${row('وصف التنفيذ')}
    <table class="ptbl"><thead><tr><th>خط الأساس</th><th>المستهدف</th><th>النتيجة</th><th>الإجراء التصحيحي</th></tr></thead><tbody><tr style="height:50px"><td></td><td></td><td></td><td></td></tr></tbody></table>
    <div class="pphotos">${[1, 2, 3, 4].map(() => html`<div style="aspect-ratio:4/3;border:1px dashed #9bb;border-radius:6px"></div>`)}</div>
    <${Signs} />`;
}

// ---------- الملصقات ----------
function secPoster(ctx, p) {
  if (!p) return html`<p>غير متاح</p>`;
  const url = `${origin()}/p/${p.public_token}`;
  return html`<div class="pposter">
    <div style="font-size:16pt;color:#136f63;font-weight:700">${store.me.settings.school || ''}</div>
    <h1>${T(p.title)}</h1>
    <div style="font-size:14pt">امسح الرمز لتسجيل حضورك وتقييم البرنامج</div>
    <img class="qr" src=${`/api/qr?text=${encodeURIComponent(url)}`} alt="QR" />
    <div class="pnote" style="direction:ltr">${url}</div>
  </div>`;
}
function secSurveyPoster(ctx, t) {
  const names = { student: `استبانة رضا ${T('{students}')}`, parent: 'استبانة رضا أولياء الأمور', problems: `قائمة مشكلات ${T('{students}')} (سرية)` };
  const url = `${origin()}/s/${store.me.surveyToken}?t=${t}`;
  return html`<div class="pposter">
    <div style="font-size:16pt;color:#136f63;font-weight:700">${store.me.settings.school || ''} — ${T('{counselor}')}</div>
    <h1>${names[t] || 'استبانة'}</h1>
    <div style="font-size:14pt">رأيك يهمنا — امسح الرمز بجوالك (دقيقة واحدة)</div>
    <img class="qr" src=${`/api/qr?text=${encodeURIComponent(url)}`} alt="QR" />
    <div class="pnote" style="direction:ltr">${url}</div>
  </div>`;
}

// ---------- السجل الكامل ----------
function secFull(ctx) {
  const st = store.me.settings;
  const done = ctx.programs.filter((p) => p.status === 'done' && ctx.details[p.id]);
  const toc = ['خطة التوجيه الطلابي', 'سجل متابعة التنفيذ', 'سجل البرامج الإرشادية', 'تقرير المؤشرات', 'التقرير الفصلي', 'نتائج الاستبانات',
    ...((st.stages || []).some((x) => x === 'middle' || x === 'secondary') ? ['تحليل قائمة المشكلات والخطة العلاجية'] : []),
    'قرار تشكيل لجنة التوجيه الطلابي', 'محاضر اجتماعات اللجنة', 'المتابعة الأسبوعية', `تقارير تنفيذ البرامج (${ar(done.length)})`];
  const weeklyKeys = Object.keys(ctx.weekly).map((k) => +k.split(':')[2]).sort((a, b) => a - b);
  return [
    html`<div class="pcover">
      ${store.me.hasLogo && html`<img src="/api/logo" style="height:80px" alt="" />`}
      <div class="big">التوجيه الطلابي</div>
      <h1>السجل الكامل للتوجيه الطلابي</h1>
      <div class="big">${semName(store.sem)} — العام الدراسي ١٤٤٨هـ</div>
      <div style="font-size:14pt;margin-top:14px">${st.school || ''}</div>
      <div style="margin-top:6px">${T('{counselor}')}: ${st.counselorName || '……………'} &nbsp;•&nbsp; ${T('{principal}')}: ${st.principalName || '……………'}</div>
      ${filterNote() && html`<div class="pnote">${filterNote()}</div>`}
    </div>`,
    html`<div class="p-title">الفهرس</div><ol class="ptoc">${toc.map((t) => html`<li>${t}</li>`)}</ol>`,
    secPlan(ctx, false), secTracker(ctx), secRecord(ctx), secIndicators(ctx), secSemester(ctx), secSurveys(ctx),
    ...((st.stages || []).some((x) => x === 'middle' || x === 'secondary') ? [secRemedial(ctx)] : []),
    secDecision(ctx),
    ...(ctx.meetings.length ? ctx.meetings.map((m) => secMinutes(ctx, m)) : [html`<div class="p-title">محاضر الاجتماعات</div><p>لا توجد محاضر.</p>`]),
    ...(weeklyKeys.length ? weeklyKeys.map((w) => secWeekly(ctx, w)) : [html`<div class="p-title">المتابعة الأسبوعية</div><p>لا توجد متابعات محفوظة.</p>`]),
    ...done.map((p) => secProgram(ctx, ctx.details[p.id])),
  ];
}
