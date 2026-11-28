// الصفحات العامة: حضور وتقييم البرنامج عبر QR، والاستبانات — لا تعرض إلا اسم المدرسة وبيانات البرنامج
import { html, render, useState, useEffect, api, store, T, hijriText, safeGet, safeSet } from './lib.js';
import { STUDENT_SAT, STUDENT_SAT_KIDS, PARENT_SAT, PROGRAM_RATING, SCALE, PROBLEM_DOMAINS, problemItems } from '/shared/surveys.js';

const [, kind, token] = location.pathname.split('/');
const params = new URLSearchParams(location.search);

function device() {
  let d = safeGet('mj_device');
  if (!d) { d = (crypto.randomUUID ? crypto.randomUUID() : String(Math.random()).slice(2) + Date.now()); safeSet('mj_device', d); }
  return d;
}

function Shell({ school, children }) {
  return html`<div class="auth-wrap" style="align-items:start;padding-top:24px">
    <div style="width:min(560px,100%)">
      <div class="row nw mb" style="justify-content:center">
        <img src="/icon.svg" width="40" height="40" alt="" />
        <div><b style="color:var(--navy)">${school || 'التوجيه الطلابي'}</b><div class="tiny muted">${T('{counselor}')}</div></div>
      </div>
      ${children}
    </div>
  </div>`;
}

function Scale({ value, onChange, kids }) {
  return html`<div class="row nw" style="gap:8px">
    ${SCALE.map((s) => html`<button type="button" class=${`pick ${value === s.v ? 'on' : ''}`} style=${`justify-content:center;flex-direction:column;gap:0;padding:${kids ? '10px 4px' : '8px 4px'}`} onClick=${() => onChange(s.v)}>
      ${kids && html`<span style="font-size:2.4rem;line-height:1.1">${s.face}</span>`}<span class=${kids ? 'tiny' : 'small'}>${s.label}</span></button>`)}
  </div>`;
}

function Done({ msg }) {
  return html`<div class="card" style="text-align:center"><div style="font-size:3rem">✅</div><h2>${msg}</h2><p class="muted">شكرًا لك</p></div>`;
}

// ---------- صفحة البرنامج ----------
function ProgramPublic({ info }) {
  const done = JSON.parse(safeGet(`mj_p_${token}`) || '{}');
  const [step, setStep] = useState(done.attend ? (done.rate ? 'end' : 'rate') : 'attend');
  const [name, setName] = useState('');
  const [cls, setCls] = useState('');
  const [ans, setAns] = useState([0, 0, 0]);
  const [err, setErr] = useState('');
  const mark = (k) => safeSet(`mj_p_${token}`, JSON.stringify({ ...JSON.parse(safeGet(`mj_p_${token}`) || '{}'), [k]: 1 }));
  const attend = async (e) => {
    e.preventDefault(); setErr('');
    try { await api(`/api/public/program/${token}/attend`, { method: 'POST', body: { name, class: cls, device: device() } }); mark('attend'); setStep('rate'); }
    catch (x) { if (x.status === 409) { mark('attend'); setStep('rate'); } else setErr(x.message); }
  };
  const rate = async () => {
    setErr('');
    try { await api(`/api/public/program/${token}/rate`, { method: 'POST', body: { answers: ans, device: device() } }); mark('rate'); setStep('end'); }
    catch (x) { if (x.status === 409) { mark('rate'); setStep('end'); } else setErr(x.message); }
  };
  const parentTarget = info.program.target === 'pa';
  return html`<${Shell} school=${info.school}>
    <div class="card mb" style="text-align:center;background:linear-gradient(120deg,var(--navy),var(--green));color:#fff">
      <div class="small" style="opacity:.85">برنامج</div><h2 style="color:#fff">${T(info.program.title)}</h2>
      <div class="small" style="opacity:.85">${hijriText(info.program.date)}</div>
    </div>
    ${step === 'attend' && html`<form class="card" onSubmit=${attend}>
      <h3>تسجيل الحضور</h3>
      <div class="field"><label class="f">الاسم ${parentTarget ? '(ولي الأمر)' : 'الثلاثي'}</label><input class="input" required minlength="3" value=${name} onInput=${(e) => setName(e.target.value)} /></div>
      <div class="field"><label class="f">${parentTarget ? `صف ${T('{student}')}` : 'الصف'}</label>
        <select class="input" value=${cls} onChange=${(e) => setCls(e.target.value)} required><option value="">اختر</option>${info.classes.map((c) => html`<option>${c}</option>`)}</select></div>
      ${err && html`<div class="alert danger mb">${err}</div>`}
      <button class="btn primary block big">سجّل حضوري</button>
      <button type="button" class="btn ghost block mt-s" onClick=${() => setStep('rate')}>تخطٍّ إلى التقييم</button>
    </form>`}
    ${step === 'rate' && html`<div class="card">
      <h3>قيّم البرنامج</h3>
      ${PROGRAM_RATING.map((q, i) => html`<div class="mb"><div class="mb" style="margin-bottom:6px;font-weight:600">${q}</div>
        <${Scale} kids=${info.kids} value=${ans[i]} onChange=${(v) => { const a = [...ans]; a[i] = v; setAns(a); }} /></div>`)}
      ${err && html`<div class="alert danger mb">${err}</div>`}
      <button class="btn primary block big" disabled=${ans.some((x) => !x)} onClick=${rate}>إرسال التقييم</button>
    </div>`}
    ${step === 'end' && html`<${Done} msg="سُجّل حضورك وتقييمك" />`}
  <//>`;
}

// ---------- الاستبانات ----------
function SurveyPublic({ info }) {
  const t = params.get('t');
  const hasProblems = info.stages.some((x) => x === 'middle' || x === 'secondary');
  const [type, setType] = useState(['student', 'parent', 'problems'].includes(t) ? t : null);
  const [sent, setSent] = useState(false);
  if (sent) return html`<${Shell} school=${info.school}><${Done} msg="تم إرسال إجاباتك" /><//>`;
  if (!type) return html`<${Shell} school=${info.school}><div class="card"><h3>اختر الاستبانة</h3><div class="pill-list">
    <button class="pick" onClick=${() => setType('student')}>استبانة رضا ${T('{students}')}</button>
    <button class="pick" onClick=${() => setType('parent')}>استبانة رضا أولياء الأمور</button>
    ${hasProblems && html`<button class="pick" onClick=${() => setType('problems')}>قائمة مشكلات ${T('{students}')} (سرية)</button>`}
  </div></div><//>`;
  if (type === 'problems') return html`<${Shell} school=${info.school}><${Problems} info=${info} onSent=${() => setSent(true)} /><//>`;
  return html`<${Shell} school=${info.school}><${Satisfaction} info=${info} type=${type} onSent=${() => setSent(true)} /><//>`;
}

function Satisfaction({ info, type, onSent }) {
  const qs = type === 'parent' ? PARENT_SAT : info.kids ? STUDENT_SAT_KIDS : STUDENT_SAT;
  const [ans, setAns] = useState(qs.map(() => 0));
  const [cls, setCls] = useState('');
  const [err, setErr] = useState('');
  const send = async () => {
    try { await api(`/api/public/survey/${token}`, { method: 'POST', body: { type, answers: ans, class: cls, device: device() } }); onSent(); }
    catch (x) { setErr(x.message); }
  };
  return html`<div class="card">
    <h2>${type === 'parent' ? 'استبانة رضا أولياء الأمور' : `استبانة رضا ${T('{students}')}`}</h2>
    <p class="small muted">إجاباتك سرية ولا نطلب اسمك.${info.kids && type === 'student' ? ' (يمكن لولي الأمر أو المعلمة مساعدة الطفل)' : ''}</p>
    <div class="field"><label class="f">${type === 'parent' ? `صف ${T('{student}')}` : 'الصف'}</label>
      <select class="input" value=${cls} onChange=${(e) => setCls(e.target.value)}><option value="">اختر (اختياري)</option>${info.classes.map((c) => html`<option>${c}</option>`)}</select></div>
    ${qs.map((q, i) => html`<div class="mb"><div style="font-weight:600;margin-bottom:6px">${i + 1}. ${T(q)}</div>
      <${Scale} kids=${info.kids && type === 'student'} value=${ans[i]} onChange=${(v) => { const a = [...ans]; a[i] = v; setAns(a); }} /></div>`)}
    ${err && html`<div class="alert danger mb">${err}</div>`}
    <button class="btn primary block big" disabled=${ans.some((x) => !x)} onClick=${send}>إرسال</button>
  </div>`;
}

function Problems({ info, onSent }) {
  const items = problemItems();
  const [sel, setSel] = useState(new Set());
  const [want, setWant] = useState(false);
  const [iv, setIv] = useState({ name: '', class: '', note: '' });
  const [err, setErr] = useState('');
  const toggle = (id) => { const n = new Set(sel); n.has(id) ? n.delete(id) : n.add(id); setSel(n); };
  const sensitive = items.some((i) => i.sensitive && sel.has(i.id));
  const send = async () => {
    try {
      await api(`/api/public/survey/${token}`, { method: 'POST', body: { type: 'problems', answers: [...sel], device: device(), interview: want ? iv : null } });
      onSent();
    } catch (x) { setErr(x.message); }
  };
  return html`<div class="card">
    <h2>قائمة مشكلات ${T('{students}')}</h2>
    <p class="small muted">القائمة سرية تمامًا ولا تطلب اسمك. اختر العبارات التي تنطبق عليك فقط — هدفنا مساعدتك وتقديم برامج تناسب احتياجك.</p>
    ${PROBLEM_DOMAINS.map((d) => html`<details class="acc" open>
      <summary>${d.name}<span class="chip">${items.filter((i) => i.domain === d.key && sel.has(i.id)).length}</span></summary>
      <div class="acc-body">${items.filter((i) => i.domain === d.key).map((i) => html`<label class="check-row"><input type="checkbox" checked=${sel.has(i.id)} onChange=${() => toggle(i.id)} /><span>${i.text}</span></label>`)}</div>
    </details>`)}
    ${sensitive && html`<div class="alert danger mb">نحن هنا لمساعدتك. إن كنت تشعر بخطر أو تتعرض للأذى، تحدّث اليوم مع ${T('{counselor}')} أو أي معلم تثق به، أو اتصل بخط مساندة الطفل ١١٦١١١ (مجاني وسري).</div>`}
    <label class="check-row"><input type="checkbox" checked=${want} onChange=${(e) => setWant(e.target.checked)} /><span><b>أرغب في مقابلة ${T('{counselor}')} بسرية</b><div class="tiny muted">يُرسل اسمك منفصلًا عن إجاباتك، ولا يطّلع عليه إلا ${T('{counselor}')}.</div></span></label>
    ${want && html`<div class="grid g2 mt-s">
      <input class="input" placeholder="الاسم" value=${iv.name} onInput=${(e) => setIv({ ...iv, name: e.target.value })} />
      <select class="input" value=${iv.class} onChange=${(e) => setIv({ ...iv, class: e.target.value })}><option value="">الصف</option>${info.classes.map((c) => html`<option>${c}</option>`)}</select>
      <input class="input" style="grid-column:1/-1" placeholder="ملاحظة (اختياري)" value=${iv.note} onInput=${(e) => setIv({ ...iv, note: e.target.value })} />
    </div>`}
    ${err && html`<div class="alert danger mt">${err}</div>`}
    <button class="btn primary block big mt" disabled=${want && !iv.name.trim()} onClick=${send}>إرسال</button>
  </div>`;
}

function App() {
  const [info, setInfo] = useState(null);
  const [err, setErr] = useState('');
  useEffect(() => {
    const url = kind === 'p' ? `/api/public/program/${token}` : `/api/public/survey/${token}`;
    api(url).then((d) => {
      store.me = { terms: d.terms, settings: { stages: d.stages } };
      document.title = d.school || 'التوجيه الطلابي';
      setInfo(d);
    }).catch((e) => setErr(e.message));
  }, []);
  if (err) return html`<${Shell}><div class="card"><h2>تعذر فتح الرابط</h2><p class="muted">${err}</p></div><//>`;
  if (!info) return html`<div class="spinner"></div>`;
  return kind === 'p' ? html`<${ProgramPublic} info=${info} />` : html`<${SurveyPublic} info=${info} />`;
}

render(html`<${App} />`, document.getElementById('app'));
