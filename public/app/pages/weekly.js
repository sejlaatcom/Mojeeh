import { html, useEffect, useState, useStore, loadPrograms, loadCalendar, api, toast, hijri, weekName, T, todayISO, addDays, ar } from '../lib.js';
import { Loading, Counter, Field, StatusChip } from '../components.js';

export const TASK_STATES = [['done', 'منجز'], ['partial', 'جزئي'], ['no', 'لم ينجز']];

export function Weekly({ query }) {
  const s = useStore();
  const ro = s.me.readonly;
  const [lib, setLib] = useState(null);
  const [wk, setWk] = useState(+query.get('w') || 0);
  const [data, setData] = useState(null);
  const [dirty, setDirty] = useState(false);
  useEffect(() => { loadPrograms(); loadCalendar(); import('/shared/library.js').then(setLib); }, []);
  const weeks = s.calendar[s.sem];
  const programs = s.programs[s.sem];
  useEffect(() => {
    if (!weeks || wk) return;
    const t = todayISO();
    const cur = weeks.find((w) => w.study && t >= addDays(w.start, -2) && t <= w.end) || weeks.filter((w) => w.study && w.start <= t).pop();
    setWk(cur?.study || 1);
  }, [weeks]);
  useEffect(() => {
    if (!wk) return;
    setData(null);
    api(`/api/kv/weekly:${s.sem}:${wk}`).then((v) => { setData(v || { tasks: {}, counters: {}, committees: '', value: '', notes: '' }); setDirty(false); });
  }, [wk]);
  if (!weeks || !programs || !lib || !data) return html`<${Loading} />`;
  const w = weeks.find((x) => x.study === wk);
  const set = (k, v) => { setData({ ...data, [k]: v }); setDirty(true); };
  const save = async () => { await api(`/api/kv/weekly:${s.sem}:${wk}`, { method: 'PUT', body: data }); setDirty(false); toast('تم حفظ المتابعة'); };
  const weekProgs = programs.filter((p) => p.week === wk);

  return html`
    <div class="page-head"><div><h1>متابعة خطة عمل ${T('{counselor}')}</h1><p class="muted">نموذج أسبوعي: المهام الاثنتا عشرة، والعدادات، واللجان والقيم</p></div>
      <div class="row">
        <select class="input" style="width:auto" value=${wk} onChange=${(e) => setWk(+e.target.value)}>
          ${weeks.filter((x) => x.study).map((x) => html`<option value=${x.study}>${weekName(x.study)} (${hijri(x.start, { year: false })})</option>`)}</select>
        <a class="btn" href=${`#/print/weekly/${wk}`}>🖨️ PDF</a>
        ${!ro && html`<button class="btn primary" disabled=${!dirty} onClick=${save}>حفظ</button>`}
      </div></div>
    <div class="card mb small muted">${weekName(wk)}: من ${hijri(w.start)} إلى ${hijri(w.end)} ${w.notes.length ? '• ' + w.notes.join('، ') : ''}</div>

    <div class="grid g2">
      <div class="card">
        <h3>المهام</h3>
        ${lib.WEEKLY_TASKS.map((t, i) => html`<div class="row between" style="padding:6px 0;border-bottom:1px solid #eef3f1">
          <span class="small grow">${ar(i + 1)}. ${T(t)}</span>
          <div class="seg">${TASK_STATES.map(([k, n]) => html`<button disabled=${ro} class=${data.tasks?.[i] === k ? 'on' : ''} onClick=${() => set('tasks', { ...data.tasks, [i]: k })}>${n}</button>`)}</div>
        </div>`)}
      </div>
      <div class="col">
        <div class="card">
          <h3>العدادات</h3>
          ${lib.WEEKLY_COUNTERS.map((c) => html`<div class="row between" style="padding:4px 0"><span class="small">${c.name}</span>
            <${Counter} readonly=${ro} value=${data.counters?.[c.key] || 0} onChange=${(v) => set('counters', { ...data.counters, [c.key]: v })} /></div>`)}
        </div>
        <div class="card">
          <h3>برامج الأسبوع في الخطة</h3>
          ${weekProgs.map((p) => html`<a class="row between small" href=${`#/program/${p.id}`} style="padding:4px 0"><span>${T(p.title)}</span><${StatusChip} status=${p.status} /></a>`)}
          ${!weekProgs.length && html`<p class="muted small">لا توجد برامج.</p>`}
        </div>
      </div>
    </div>
    <div class="card mt grid g3">
      <${Field} label="اللجان المشارك فيها"><textarea class="input" rows="3" disabled=${ro} value=${data.committees} onInput=${(e) => set('committees', e.target.value)}></textarea><//>
      <${Field} label="القيمة المعززة هذا الأسبوع"><input class="input" disabled=${ro} value=${data.value} onInput=${(e) => set('value', e.target.value)} placeholder="مثال: الصدق" /><//>
      <${Field} label="ملاحظات ومعوقات"><textarea class="input" rows="3" disabled=${ro} value=${data.notes} onInput=${(e) => set('notes', e.target.value)}></textarea><//>
    </div>`;
}
