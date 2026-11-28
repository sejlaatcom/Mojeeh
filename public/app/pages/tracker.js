import { html, useEffect, useState, useStore, loadPrograms, api, toast, ar, hijri, weekName, T, invalidate, todayISO, go } from '../lib.js';
import { Loading, StageChip, StatusChip, StageFilter } from '../components.js';
import { filterByStage, missingDocs, isOverdue, writeReport } from '../logic.js';

const FILTERS = [
  ['all', 'الكل'], ['overdue', 'فات موعده'], ['missing', 'ينقصه توثيق'], ['done', 'نُفّذ'],
  ['not_done', 'لم يُنفّذ'], ['postponed', 'مؤجل'], ['pending', 'بانتظار التنفيذ'],
];

export function Tracker({ query }) {
  const s = useStore();
  const ro = s.me.readonly;
  const [f, setF] = useState(query.get('f') || 'all');
  const [sel, setSel] = useState(new Set());
  const [busy, setBusy] = useState(false);
  const [bulkDate, setBulkDate] = useState('planned');
  useEffect(() => { loadPrograms(); }, []);
  const all = s.programs[s.sem];
  if (!all) return html`<${Loading} />`;
  const today = todayISO();
  let list = filterByStage(all, s.stageFilter);
  const counts = Object.fromEntries(FILTERS.map(([k]) => [k, applyF(list, k, today).length]));
  list = applyF(list, f, today);

  const toggle = (id) => { const n = new Set(sel); n.has(id) ? n.delete(id) : n.add(id); setSel(n); };
  const allSel = list.length && list.every((p) => sel.has(p.id));
  const bulk = async (status) => {
    const items = list.filter((p) => sel.has(p.id)).map((p) => {
      const exec = status === 'done' ? (bulkDate === 'today' ? today : p.planned_date) : null;
      return { id: p.id, status, exec_date: exec, report: status === 'done' && !p.report ? writeReport({ ...p, status, exec_date: exec }) : null };
    });
    if (!items.length) return;
    setBusy(true);
    try {
      await api('/api/programs/bulk', { method: 'POST', body: { items } });
      toast(`تم تحديث ${ar(items.length)} برنامجًا${status === 'done' ? ' مع كتابة تقاريرها' : ''}`);
      setSel(new Set()); invalidate(); loadPrograms(s.sem, true);
    } catch (e) { toast(e.message, 'err'); }
    setBusy(false);
  };

  return html`
    <div class="page-head">
      <div><h1>سجل متابعة التنفيذ</h1><p class="muted">كل البرامج بحالتها ومستفيديها وشواهدها</p></div>
      <div class="row"><${StageFilter} /><a class="btn" href="#/print/tracker">🖨️ PDF</a></div>
    </div>
    <div class="seg mb">${FILTERS.map(([k, n]) => html`<button class=${f === k ? 'on' : ''} onClick=${() => { setF(k); setSel(new Set()); }}>${n} (${ar(counts[k])})</button>`)}</div>

    ${!ro && sel.size > 0 && html`<div class="card mb row" style="background:var(--mint-2)">
      <b>تسجيل تنفيذ جماعي (${ar(sel.size)})</b>
      <select class="input" style="width:auto" value=${bulkDate} onChange=${(e) => setBulkDate(e.target.value)}>
        <option value="planned">تاريخ التنفيذ = الموعد المخطط</option><option value="today">تاريخ التنفيذ = اليوم</option></select>
      <button class="btn primary" disabled=${busy} onClick=${() => bulk('done')}>نُفّذ ✓ (مع التقارير)</button>
      <button class="btn" disabled=${busy} onClick=${() => bulk('postponed')}>تأجيل</button>
      <button class="btn" disabled=${busy} onClick=${() => bulk('not_done')}>لم يُنفّذ</button>
    </div>`}

    <div class="tbl-wrap"><table class="tbl">
      <thead><tr>
        ${!ro && html`<th><input type="checkbox" checked=${allSel} onChange=${() => setSel(allSel ? new Set() : new Set(list.map((p) => p.id)))} aria-label="تحديد الكل" /></th>`}
        <th>البرنامج</th><th>الأسبوع</th><th>الموعد</th><th>الحالة</th><th>التنفيذ</th><th>المستفيدون</th><th>الشواهد</th><th>التوثيق</th>
      </tr></thead>
      <tbody>
        ${list.map((p) => {
          const miss = missingDocs(p);
          return html`<tr key=${p.id}>
            ${!ro && html`<td><input type="checkbox" checked=${sel.has(p.id)} onChange=${() => toggle(p.id)} /></td>`}
            <td style="cursor:pointer;min-width:200px" onClick=${() => go(`#/program/${p.id}`)}><b>${T(p.title)}</b> <${StageChip} p=${p} /></td>
            <td class="nowrap small">${weekName(p.week)}</td>
            <td class="nowrap small">${hijri(p.planned_date)}${isOverdue(p, today) ? html` <span class="chip st-not">فات</span>` : ''}</td>
            <td><${StatusChip} status=${p.status} /></td>
            <td class="nowrap small">${p.exec_date ? hijri(p.exec_date) : '—'}</td>
            <td>${ar(p.beneficiaries)}</td>
            <td class="small">📷 ${ar(p.photo_count)} • 🧾 ${ar(p.attend_count)}</td>
            <td class="small">${p.status !== 'done' ? '—' : miss.length ? html`<span class="chip st-post">${miss.join('، ')}</span>` : html`<span class="chip st-done">مكتمل</span>`}</td>
          </tr>`;
        })}
      </tbody>
    </table>${!list.length && html`<div class="empty">لا توجد برامج في هذا الفلتر</div>`}</div>`;
}

function applyF(list, f, today) {
  switch (f) {
    case 'overdue': return list.filter((p) => isOverdue(p, today));
    case 'missing': return list.filter((p) => missingDocs(p).length);
    case 'all': return list;
    default: return list.filter((p) => p.status === f);
  }
}
