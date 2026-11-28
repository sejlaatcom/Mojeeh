import { html, useState, api, toast, ar } from '../lib.js';
import { STAGES } from '../logic.js';
import { Field } from '../components.js';

export function Login({ onDone }) {
  const [order, setOrder] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const submit = async (e) => {
    e.preventDefault();
    setBusy(true); setErr('');
    try {
      await api('/api/login', { method: 'POST', body: { order } });
      onDone();
    } catch (x) { setErr(x.message); }
    setBusy(false);
  };
  return html`<div class="auth-wrap">
    <form class="card auth-card" onSubmit=${submit}>
      <div class="brand-logo"><img src="/icon.svg" width="76" height="76" alt="" /></div>
      <h1>خطة التوجيه الطلابي الذكية</h1>
      <p class="muted">خطتك جاهزة • برامجك موثّقة • تقاريرك بضغطة</p>
      <div class="field" style="text-align:start">
        <label class="f" for="order">رقم الطلب</label>
        <input id="order" class="input" inputmode="numeric" autocomplete="off" placeholder="مثال: 123456789"
          value=${order} onInput=${(e) => setOrder(e.target.value)} style="text-align:center;font-size:1.2rem;letter-spacing:2px" required />
        <div class="hint">انسخ رقم الطلب من رسالة تأكيد الطلب في المتجر.</div>
      </div>
      ${err && html`<div class="alert danger mb">${err}</div>`}
      <button class="btn primary block big" disabled=${busy}>${busy ? 'جارٍ التحقق…' : 'دخول'}</button>
      <p class="tiny muted mt">رقم الطلب خاص بالموجه/ة الطلابي/ة ولا يُشارك. لاطلاع المدير أو المشرف استخدم «رابط الاطلاع» من الإعدادات.</p>
    </form>
  </div>`;
}

export function Setup({ onDone }) {
  const [step, setStep] = useState(1);
  const [f, setF] = useState({ stages: [], gender: 'boys', calendar: 'general', school: '', region: '', office: '', counselorName: '', principalName: '', studentCount: '' });
  const [busy, setBusy] = useState(false);
  const set = (k, v) => setF({ ...f, [k]: v });
  const toggle = (k) => {
    let st = f.stages.includes(k) ? f.stages.filter((x) => x !== k) : [...f.stages, k];
    set('stages', st);
  };
  const onlyChildhood = f.stages.length && f.stages.every((s) => s === 'kg' || s === 'early');
  const submit = async () => {
    setBusy(true);
    try {
      const r = await api('/api/setup', { method: 'POST', body: { ...f, gender: onlyChildhood ? 'girls' : f.gender } });
      toast(`تم إنشاء خطتك: ${ar(r.created)} برنامجًا`);
      onDone();
    } catch (x) { toast(x.message, 'err'); }
    setBusy(false);
  };
  const ICONS = { kg: '🧸', early: '🖍️', primary: '🎒', middle: '📖', secondary: '🎓' };
  return html`<div class="auth-wrap">
    <div class="card" style="width:min(640px,100%)">
      <div class="row between mb"><h2 style="margin:0">إعداد خطتك</h2><span class="chip">الخطوة ${step} من ٣</span></div>
      ${step === 1 && html`
        <h3>اختر مرحلتك</h3>
        <p class="muted small">مدرسة مشتركة؟ اختر أكثر من مرحلة لتجتمع برامجها في خطة واحدة، والبرنامج المتكرر يصبح برنامجًا مشتركًا واحدًا.</p>
        <div class="pill-list">
          ${Object.values(STAGES).map((s) => html`<button type="button" class=${`pick ${f.stages.includes(s.key) ? 'on' : ''}`} onClick=${() => toggle(s.key)}>
            <span class="check">✓</span><span style="font-size:1.4rem">${ICONS[s.key]}</span><b>${s.name}</b></button>`)}
        </div>
        <div class="row mt between">
          <span class="muted small">${f.stages.length ? `اخترت ${f.stages.length} مرحلة` : ''}</span>
          <button class="btn primary" disabled=${!f.stages.length} onClick=${() => setStep(2)}>التالي</button>
        </div>`}
      ${step === 2 && html`
        <h3>التقويم ونوع المدرسة</h3>
        <${Field} label="التقويم الدراسي">
          <div class="pill-list">
            <button type="button" class=${`pick ${f.calendar === 'general' ? 'on' : ''}`} onClick=${() => set('calendar', 'general')}><span class="check">✓</span>التقويم العام</button>
            <button type="button" class=${`pick ${f.calendar === 'makkah' ? 'on' : ''}`} onClick=${() => set('calendar', 'makkah')}><span class="check">✓</span>تقويم مكة المكرمة والمدينة المنورة وجدة والطائف</button>
          </div>
        <//>
        ${!onlyChildhood && html`<${Field} label="المدرسة" hint="تتغير الصياغة تلقائيًا في الأداة والتقارير (الموجهة الطلابية، الطالبات…)">
          <div class="seg"><button class=${f.gender === 'boys' ? 'on' : ''} onClick=${() => set('gender', 'boys')}>بنين</button><button class=${f.gender === 'girls' ? 'on' : ''} onClick=${() => set('gender', 'girls')}>بنات</button></div>
        <//>`}
        <div class="row mt between"><button class="btn" onClick=${() => setStep(1)}>السابق</button><button class="btn primary" onClick=${() => setStep(3)}>التالي</button></div>`}
      ${step === 3 && html`
        <h3>بيانات المدرسة (تظهر في ترويسة التقارير)</h3>
        <div class="grid g2">
          <${Field} label="اسم المدرسة"><input class="input" value=${f.school} onInput=${(e) => set('school', e.target.value)} placeholder="الابتدائية الأولى بـ..." /><//>
          <${Field} label="الإدارة العامة للتعليم"><input class="input" value=${f.region} onInput=${(e) => set('region', e.target.value)} placeholder="بمنطقة الرياض" /><//>
          <${Field} label="مكتب التعليم (اختياري)"><input class="input" value=${f.office} onInput=${(e) => set('office', e.target.value)} /><//>
          <${Field} label="عدد الطلبة"><input class="input" type="number" min="0" value=${f.studentCount} onInput=${(e) => set('studentCount', e.target.value)} /><//>
          <${Field} label=${onlyChildhood || f.gender === 'girls' ? 'اسم الموجهة الطلابية' : 'اسم الموجه الطلابي'}><input class="input" value=${f.counselorName} onInput=${(e) => set('counselorName', e.target.value)} /><//>
          <${Field} label=${onlyChildhood || f.gender === 'girls' ? 'اسم مديرة المدرسة' : 'اسم مدير المدرسة'}><input class="input" value=${f.principalName} onInput=${(e) => set('principalName', e.target.value)} /><//>
        </div>
        <div class="row mt between"><button class="btn" onClick=${() => setStep(2)}>السابق</button>
          <button class="btn primary big" disabled=${busy} onClick=${submit}>${busy ? 'جارٍ الإنشاء…' : 'أنشئ خطتي'}</button></div>`}
    </div>
  </div>`;
}
