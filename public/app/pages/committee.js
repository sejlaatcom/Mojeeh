import { html, useEffect, useState, useStore, api, toast, hijri, T, ar, todayISO } from '../lib.js';
import { Loading, Field, Modal } from '../components.js';

export const REC_STATES = [['done', 'نُفّذت'], ['progress', 'جارٍ التنفيذ'], ['no', 'لم تُنفّذ']];

export function useCommittee() {
  const [lib, setLib] = useState(null);
  const [com, setCom] = useState(null);
  const [meetings, setMeetings] = useState(null);
  useEffect(() => {
    import('/shared/library.js').then(setLib);
    api('/api/kv/committee').then((v) => setCom(v || {}));
    api('/api/kv/meetings').then((v) => setMeetings(v || []));
  }, []);
  return { lib, com, setCom, meetings, setMeetings };
}

export function Committee() {
  const s = useStore();
  const ro = s.me.readonly;
  const { lib, com, setCom, meetings, setMeetings } = useCommittee();
  const [tab, setTab] = useState('decision');
  const [edit, setEdit] = useState(null);
  if (!lib || !com || !meetings) return html`<${Loading} />`;
  const members = com.members || lib.COMMITTEE_MEMBERS.map((m) => ({ ...m, name: '' }));
  const saveCom = async (v) => { setCom(v); await api('/api/kv/committee', { method: 'PUT', body: v }); toast('تم الحفظ'); };
  const saveMeetings = async (list) => { setMeetings(list); await api('/api/kv/meetings', { method: 'PUT', body: list }); };

  const newMeeting = () => {
    const prev = meetings[meetings.length - 1];
    setEdit({
      idx: -1, no: meetings.length + 1, date: todayISO(), place: 'مكتب ' + T('{principal}'),
      attendees: members.map((m) => ({ name: m.name || T(m.title), present: true })),
      agenda: ['متابعة تنفيذ خطة التوجيه الطلابي', 'مناقشة الحالات المحالة', ''],
      prevRecs: (prev?.recs || []).map((r) => ({ text: r.text, status: 'progress' })),
      recs: [{ text: '', responsible: '', due: '' }],
    });
  };
  const saveMeeting = async () => {
    const list = [...meetings];
    const m = { ...edit }; delete m.idx;
    if (edit.idx >= 0) list[edit.idx] = m; else list.push(m);
    await saveMeetings(list); setEdit(null); toast('تم حفظ المحضر');
  };

  return html`
    <div class="page-head"><div><h1>لجنة التوجيه الطلابي</h1><p class="muted">قرار التشكيل بنصّه ومهامه، ومحاضر الاجتماعات الشهرية</p></div>
      <div class="row"><a class="btn" href="#/print/decision">🖨️ القرار PDF</a><a class="btn" href="#/print/minutes">🖨️ المحاضر PDF</a></div></div>
    <div class="tabs"><button class=${tab === 'decision' ? 'on' : ''} onClick=${() => setTab('decision')}>قرار التشكيل</button>
      <button class=${tab === 'meetings' ? 'on' : ''} onClick=${() => setTab('meetings')}>محاضر الاجتماعات (${ar(meetings.length)})</button></div>

    ${tab === 'decision' && html`<div class="grid g2">
      <div class="card"><h3>الأعضاء</h3>
        ${members.map((m, i) => html`<div class="row nw mb" style="margin-bottom:6px">
          <input class="input" disabled=${ro} placeholder=${T(m.title)} value=${m.name} onInput=${(e) => { const a = members.map((x) => ({ ...x })); a[i].name = e.target.value; setCom({ ...com, members: a }); }} />
          <input class="input" disabled=${ro} style="max-width:180px" value=${T(m.title)} onInput=${(e) => { const a = members.map((x) => ({ ...x })); a[i].title = e.target.value; setCom({ ...com, members: a }); }} />
          <span class="chip gray">${m.role}</span></div>`)}
        ${!ro && html`<div class="row"><button class="btn sm" onClick=${() => setCom({ ...com, members: [...members, { role: 'عضوًا', title: '', name: '' }] })}>＋ عضو</button>
          <${Field} label="تاريخ القرار"><input class="input" type="date" value=${com.date || ''} onInput=${(e) => setCom({ ...com, date: e.target.value })} /><//>
          <button class="btn primary" onClick=${() => saveCom({ ...com, members })}>حفظ</button></div>`}
      </div>
      <div class="card"><h3>نص القرار</h3><p class="small" style="white-space:pre-line">${T(com.text || lib.COMMITTEE_DECISION)}</p>
        <h3>مهام اللجنة</h3><ol class="small">${lib.COMMITTEE_TASKS.map((t) => html`<li>${T(t)}</li>`)}</ol></div>
    </div>`}

    ${tab === 'meetings' && html`
      ${!ro && html`<button class="btn primary mb" onClick=${newMeeting}>＋ محضر اجتماع جديد</button>`}
      ${meetings.map((m, i) => html`<div class="card mb row between">
        <div><b>الاجتماع ${ar(m.no)}</b> — ${hijri(m.date)}<div class="small muted">${m.recs.filter((r) => r.text).length} توصيات • ${m.prevRecs?.length || 0} توصيات سابقة متابعة</div></div>
        <div class="row">${!ro && html`<button class="btn sm" onClick=${() => setEdit({ ...JSON.parse(JSON.stringify(m)), idx: i })}>تعديل</button>`}<a class="btn sm" href=${`#/print/minutes/${i}`}>🖨️</a></div>
      </div>`)}
      ${!meetings.length && html`<div class="empty">لا توجد محاضر بعد.</div>`}`}

    ${edit && html`<${Modal} title=${`محضر الاجتماع ${ar(edit.no)}`} wide onClose=${() => setEdit(null)}>
      <div class="grid g3">
        <${Field} label="التاريخ" hint=${hijri(edit.date)}><input class="input" type="date" value=${edit.date} onInput=${(e) => setEdit({ ...edit, date: e.target.value })} /><//>
        <${Field} label="المكان"><input class="input" value=${edit.place} onInput=${(e) => setEdit({ ...edit, place: e.target.value })} /><//>
      </div>
      <h3>الحضور</h3>
      <div class="row mb">${edit.attendees.map((a, i) => html`<label class="row nw small"><input type="checkbox" checked=${a.present} onChange=${(e) => { const x = [...edit.attendees]; x[i] = { ...a, present: e.target.checked }; setEdit({ ...edit, attendees: x }); }} />${a.name}</label>`)}</div>
      ${edit.prevRecs?.length ? html`<h3>متابعة توصيات الاجتماع السابق</h3>
        ${edit.prevRecs.map((r, i) => html`<div class="row between small" style="padding:4px 0"><span class="grow">${r.text}</span>
          <div class="seg">${REC_STATES.map(([k, n]) => html`<button class=${r.status === k ? 'on' : ''} onClick=${() => { const x = [...edit.prevRecs]; x[i] = { ...r, status: k }; setEdit({ ...edit, prevRecs: x }); }}>${n}</button>`)}</div></div>`)}` : ''}
      <h3 class="mt">جدول الأعمال</h3>
      ${edit.agenda.map((a, i) => html`<input class="input mb" style="margin-bottom:6px" value=${a} onInput=${(e) => { const x = [...edit.agenda]; x[i] = e.target.value; setEdit({ ...edit, agenda: x }); }} />`)}
      <button class="btn sm" onClick=${() => setEdit({ ...edit, agenda: [...edit.agenda, ''] })}>＋ بند</button>
      <h3 class="mt">التوصيات</h3>
      ${edit.recs.map((r, i) => html`<div class="row nw" style="margin-bottom:6px">
        <input class="input" placeholder="التوصية" value=${r.text} onInput=${(e) => { const x = [...edit.recs]; x[i] = { ...r, text: e.target.value }; setEdit({ ...edit, recs: x }); }} />
        <input class="input" style="max-width:160px" placeholder="المسؤول" value=${r.responsible} onInput=${(e) => { const x = [...edit.recs]; x[i] = { ...r, responsible: e.target.value }; setEdit({ ...edit, recs: x }); }} /></div>`)}
      <button class="btn sm" onClick=${() => setEdit({ ...edit, recs: [...edit.recs, { text: '', responsible: '' }] })}>＋ توصية</button>
      <div class="row mt" style="justify-content:space-between">
        ${edit.idx >= 0 ? html`<button class="btn danger" onClick=${async () => { if (confirm('حذف المحضر؟')) { await saveMeetings(meetings.filter((_, j) => j !== edit.idx)); setEdit(null); } }}>حذف</button>` : html`<span></span>`}
        <button class="btn primary" onClick=${saveMeeting}>حفظ المحضر</button></div>
    <//>`}`;
}
