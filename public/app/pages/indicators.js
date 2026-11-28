import { html, useEffect, useState, useStore, loadPrograms, loadCalendar, api, toast, ar, pct, T, hijriMonthName } from '../lib.js';
import { Loading, Bar, StageFilter } from '../components.js';
import { computeIndicators, calendarCoverage, filterByStage } from '../logic.js';

export const MONTH_FIELDS = [
  ['absence', 'نسبة الغياب ٪'], ['late', 'نسبة التأخر ٪'], ['casesDetected', 'الحالات المرصودة'],
  ['casesHelped', 'الحالات التي تلقت تدخلًا'], ['laggards', 'المتأخرون دراسيًا'], ['improved', 'المتحسنون'],
];

export function semesterMonths(weeks) {
  const out = [];
  for (const w of weeks || []) {
    if (!w.study) continue;
    const m = hijriMonthName(w.start);
    if (!out.includes(m)) out.push(m);
  }
  return out;
}

export function Indicators() {
  const s = useStore();
  const ro = s.me.readonly;
  const [survey, setSurvey] = useState(null);
  const [inputs, setInputs] = useState(null);
  const [dirty, setDirty] = useState(false);
  useEffect(() => {
    loadPrograms(); loadCalendar();
    api(`/api/surveys/summary?semester=${s.sem}`).then(setSurvey).catch(() => setSurvey({}));
    api(`/api/kv/indicators:${s.sem}`).then((v) => setInputs(v || { months: [], overrides: {} }));
  }, []);
  const all = s.programs[s.sem];
  const weeks = s.calendar[s.sem];
  if (!all || !weeks || !inputs || !survey) return html`<${Loading} />`;
  const list = filterByStage(all, s.stageFilter);
  const months = semesterMonths(weeks);
  const rows = months.map((m, i) => ({ month: m, ...(inputs.months?.[i] || {}) }));
  const inds = computeIndicators(list, survey, { ...inputs, months: rows });
  const cov = calendarCoverage(list);
  const setCell = (i, k, v) => {
    const ms = rows.map((r) => ({ ...r }));
    ms[i][k] = v;
    setInputs({ ...inputs, months: ms }); setDirty(true);
  };
  const setOv = (k, v) => { setInputs({ ...inputs, overrides: { ...(inputs.overrides || {}), [k]: v } }); setDirty(true); };
  const save = async () => {
    await api(`/api/kv/indicators:${s.sem}`, { method: 'PUT', body: { ...inputs, months: rows } });
    setDirty(false); toast('تم حفظ المؤشرات');
  };

  return html`
    <div class="page-head"><div><h1>المؤشرات</h1><p class="muted">مؤشرات الخطة الست تُحسب تلقائيًا، مع متابعة شهرية وتغطية مؤشرات التقويم المدرسي</p></div>
      <div class="row"><${StageFilter} /><a class="btn" href="#/print/indicators">🖨️ تقرير المؤشرات PDF</a></div></div>

    <div class="grid g3">
      ${inds.map((i) => html`<div class="card">
        <div class="row between"><b>${i.name}</b>${i.achieved === true ? html`<span class="chip st-done">متحقق</span>` : i.achieved === false ? html`<span class="chip st-not">دون المستهدف</span>` : html`<span class="chip gray">بانتظار البيانات</span>`}</div>
        <div class="row between mt-s"><span style="font-size:1.8rem;font-weight:700;color:var(--navy)">${pct(i.value)}</span><span class="muted small">المستهدف ${ar(i.target)}٪</span></div>
        <${Bar} value=${i.value} target=${i.target} />
        <div class="tiny muted mt-s">${i.detail}</div>
        <div class="tiny muted">طريقة الحساب: ${i.how}</div>
        ${!ro && !i.auto && html`<div class="row nw mt-s"><span class="tiny">قيمة يدوية:</span><input class="input" type="number" style="max-width:100px;min-height:32px;padding:4px 8px" value=${inputs.overrides?.[i.key] ?? ''} onInput=${(e) => setOv(i.key, e.target.value)} placeholder="تلقائي" /></div>`}
      </div>`)}
    </div>

    <div class="card mt">
      <div class="card-head"><h3>🗓️ المتابعة الشهرية</h3>${!ro && html`<button class="btn primary sm" disabled=${!dirty} onClick=${save}>حفظ</button>`}</div>
      <p class="small muted">أدخل بيانات كل شهر هجري من نظام نور وسجلاتك؛ تُحسب منها مؤشرات انخفاض الغياب والتأخر، والحالات التي تلقت تدخلًا، وتحسن الحالات الأكاديمية.</p>
      <div class="tbl-wrap"><table class="tbl">
        <thead><tr><th>الشهر</th>${MONTH_FIELDS.map(([, n]) => html`<th>${n}</th>`)}</tr></thead>
        <tbody>${rows.map((r, i) => html`<tr><td class="nowrap"><b>${r.month}</b></td>
          ${MONTH_FIELDS.map(([k]) => html`<td><input class="input" type="number" min="0" step="0.1" disabled=${ro} style="min-width:80px;min-height:34px;padding:4px 8px" value=${r[k] ?? ''} onInput=${(e) => setCell(i, k, e.target.value)} /></td>`)}</tr>`)}
        </tbody></table></div>
    </div>

    <div class="card mt">
      <h3>🧭 تغطية مؤشرات التقويم المدرسي (${ar(cov.length)})</h3>
      <p class="small muted">كل مؤشر مرتبط ببرامج الخطة تلقائيًا حسب مجالها؛ النسبة = المنفذ من البرامج المرتبطة.</p>
      ${cov.map((c, i) => html`<div class="bar-row"><span>${ar(i + 1)}. ${c.name}</span><${Bar} value=${c.ratio} /><span class="small">${ar(c.done)}/${ar(c.linked)}</span></div>`)}
    </div>`;
}
