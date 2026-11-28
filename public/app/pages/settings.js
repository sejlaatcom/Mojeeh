import { html, useState, useStore, api, toast, setStore, store, copyText, origin, hijri, T } from '../lib.js';
import { Field } from '../components.js';
import { STAGES } from '../logic.js';

export function Settings() {
  const s = useStore();
  const st = s.me.settings;
  const [f, setF] = useState({ ...st });
  const [newStages, setNewStages] = useState([]);
  const [logoV, setLogoV] = useState(Date.now());
  const set = (k, v) => setF({ ...f, [k]: v });
  const reloadMe = async () => {
    const me = await api('/api/me');
    setStore({ me, programs: { 1: null, 2: null }, calendar: { 1: null, 2: null } });
  };
  const save = async () => {
    try {
      const r = await api('/api/settings', { method: 'PUT', body: { ...f, stages: newStages.length ? [...st.stages, ...newStages] : undefined } });
      toast(r.added ? `تم الحفظ وأُضيف ${r.added.toLocaleString('ar-SA')} برنامجًا للمرحلة الجديدة` : 'تم الحفظ');
      setNewStages([]);
      await reloadMe();
    } catch (e) { toast(e.message, 'err'); }
  };
  const ov = f.calendarOverrides || {};
  const calKey = f.calendar || 'general';
  const setOv = (sem, k, v) => set('calendarOverrides', { ...ov, [`${calKey}_${sem}`]: { ...(ov[`${calKey}_${sem}`] || {}), [k]: v } });
  const viewUrl = s.me.viewToken ? `${origin()}/v/${s.me.viewToken}` : null;
  const mkView = async () => { await api('/api/view-link', { method: 'POST' }); await reloadMe(); toast('أُنشئ رابط الاطلاع'); };
  const rmView = async () => { if (!confirm('إلغاء الرابط؟ سيتوقف فورًا.')) return; await api('/api/view-link', { method: 'DELETE' }); await reloadMe(); toast('أُلغي الرابط'); };
  const upLogo = async (file) => {
    const fd = new FormData(); fd.append('file', file);
    try { await api('/api/logo', { method: 'POST', body: fd }); await reloadMe(); setLogoV(Date.now()); toast('تم رفع الشعار'); } catch (e) { toast(e.message, 'err'); }
  };
  const childhood = st.stages.every((x) => x === 'kg' || x === 'early');

  return html`
    <div class="page-head"><div><h1>الإعدادات</h1></div><button class="btn primary" onClick=${save}>حفظ الإعدادات</button></div>
    <div class="grid g2">
      <div class="card">
        <h3>بيانات المدرسة والترويسة</h3>
        <${Field} label="اسم المدرسة"><input class="input" value=${f.school || ''} onInput=${(e) => set('school', e.target.value)} /><//>
        <${Field} label="الإدارة العامة للتعليم"><input class="input" value=${f.region || ''} onInput=${(e) => set('region', e.target.value)} placeholder="بمنطقة ..." /><//>
        <${Field} label="مكتب التعليم"><input class="input" value=${f.office || ''} onInput=${(e) => set('office', e.target.value)} /><//>
        <div class="grid g2">
          <${Field} label=${T('اسم {counselor}')}><input class="input" value=${f.counselorName || ''} onInput=${(e) => set('counselorName', e.target.value)} /><//>
          <${Field} label=${T('اسم {principal}')}><input class="input" value=${f.principalName || ''} onInput=${(e) => set('principalName', e.target.value)} /><//>
          <${Field} label=${T('اسم {supervisor}')}><input class="input" value=${f.supervisorName || ''} onInput=${(e) => set('supervisorName', e.target.value)} /><//>
          <${Field} label=${T('عدد {students}')}><input class="input" type="number" value=${f.studentCount || ''} onInput=${(e) => set('studentCount', e.target.value)} /><//>
        </div>
        ${!childhood && html`<${Field} label="نوع المدرسة" hint="تتغير الصياغة في الأداة والتقارير والصفحات العامة">
          <div class="seg"><button class=${f.gender !== 'girls' ? 'on' : ''} onClick=${() => set('gender', 'boys')}>بنين</button><button class=${f.gender === 'girls' ? 'on' : ''} onClick=${() => set('gender', 'girls')}>بنات</button></div><//>`}
        <${Field} label="شعار الوزارة / المدرسة للترويسة" hint="ارفع الشعار الرسمي المعتمد (PNG أو JPG) ليظهر في كل صفحات التقارير">
          <div class="row">${s.me.hasLogo && html`<img src=${`/api/logo?v=${logoV}`} alt="الشعار" style="height:56px;border:1px solid var(--line);border-radius:8px;padding:4px;background:#fff" />`}
            <label class="btn sm">رفع شعار<input type="file" accept="image/*" hidden onChange=${(e) => e.target.files[0] && upLogo(e.target.files[0])} /></label>
            ${s.me.hasLogo && html`<button class="btn sm danger" onClick=${async () => { await api('/api/logo', { method: 'DELETE' }); reloadMe(); }}>إزالة</button>`}</div><//>
      </div>

      <div class="col">
        <div class="card">
          <h3>🔗 رابط الاطلاع للمدير أو المشرف</h3>
          <p class="small muted">يتصفح خطتك وسجل المتابعة والمؤشرات والتقارير ويصدّرها PDF — للقراءة فقط دون أي تعديل. لا تظهر فيه صور الشواهد ولا أسماء طالبي المقابلة.</p>
          ${viewUrl ? html`<div class="kbd mb">${viewUrl}</div>
            <div class="row"><button class="btn sm" onClick=${() => copyText(viewUrl)}>نسخ</button>
              <a class="btn sm primary" target="_blank" rel="noopener" href=${`https://wa.me/?text=${encodeURIComponent(`رابط الاطلاع على خطة التوجيه الطلابي — ${st.school || ''}\n${viewUrl}`)}`}>إرسال واتساب</a>
              <button class="btn sm" onClick=${mkView}>تجديد الرابط</button>
              <button class="btn sm danger" onClick=${rmView}>إلغاء الرابط</button></div>`
          : html`<button class="btn primary" onClick=${mkView}>إنشاء رابط اطلاع</button>`}
        </div>

        <div class="card">
          <h3>المراحل</h3>
          <div class="row mb">${st.stages.map((k) => html`<span class="chip">${STAGES[k].name}</span>`)}</div>
          <p class="small muted">إضافة مرحلة لاحقًا: تُدمج برامجها في خطتك الحالية، والبرنامج المتكرر يصبح مشتركًا.</p>
          <div class="row">${Object.values(STAGES).filter((x) => !st.stages.includes(x.key)).map((x) => html`<label class="row nw small"><input type="checkbox" checked=${newStages.includes(x.key)}
            onChange=${(e) => setNewStages(e.target.checked ? [...newStages, x.key] : newStages.filter((k) => k !== x.key))} />${x.name}</label>`)}</div>
        </div>

        <div class="card">
          <h3>الترخيص</h3>
          <p class="small">رقم الطلب: <span class="kbd">${s.me.orderNo}</span></p>
          <p class="small">صالح حتى: <b>${s.me.expiresAt ? hijri(s.me.expiresAt.slice(0, 10)) : '—'}</b></p>
          <p class="tiny muted">رقم الطلب خاص بك ولا يُسمح بمشاركته؛ عند تجديد اشتراكك تكمل على خطتك وتقاريرك السابقة.</p>
        </div>
      </div>
    </div>

    <div class="card mt">
      <h3>التقويم الدراسي</h3>
      <div class="seg mb"><button class=${calKey === 'general' ? 'on' : ''} onClick=${() => set('calendar', 'general')}>التقويم العام</button>
        <button class=${calKey === 'makkah' ? 'on' : ''} onClick=${() => set('calendar', 'makkah')}>مكة المكرمة والمدينة المنورة وجدة والطائف</button></div>
      <p class="small muted">عدّل بداية الفصل ونهايته إذا صدر تحديث للتقويم. تبقى مواعيد البرامج الحالية كما هي ويمكنك تعديلها من صفحة كل برنامج.</p>
      <div class="grid g2">${[1, 2].map((sem) => html`<div class="card flat">
        <b>${sem === 1 ? 'الفصل الأول' : 'الفصل الثاني'}</b>
        <div class="grid g2 mt-s">
          <${Field} label="بداية الفصل"><input class="input" type="date" value=${ov[`${calKey}_${sem}`]?.start || ''} onInput=${(e) => setOv(sem, 'start', e.target.value)} /><//>
          <${Field} label="نهاية الفصل"><input class="input" type="date" value=${ov[`${calKey}_${sem}`]?.end || ''} onInput=${(e) => setOv(sem, 'end', e.target.value)} /><//>
        </div><div class="hint">اتركه فارغًا لاعتماد التقويم المدمج.</div>
      </div>`)}</div>
    </div>`;
}
