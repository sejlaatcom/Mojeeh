import { html, useEffect, useState, useStore, api, toast, ar, pct, T, copyText, origin, setStore, store, hijri } from '../lib.js';
import { Loading, Bar, QrImg, ProgIcon } from '../components.js';
import { AddProgram } from './plan.js';

export function useSurveyData() {
  const s = useStore();
  const [data, setData] = useState(null);
  const [mod, setMod] = useState(null);
  const load = () => api(`/api/surveys/summary?semester=${s.sem}`).then(setData);
  useEffect(() => { load(); import('/shared/surveys.js').then(setMod); }, []);
  return { data, mod, load };
}

export function problemAnalysis(data, mod) {
  const items = mod.problemItems();
  const n = data.problems?.count || 0;
  const counts = data.problems?.counts || {};
  const ranked = items.map((it) => ({ ...it, count: counts[it.id] || 0, pct: n ? ((counts[it.id] || 0) / n) * 100 : 0 }))
    .sort((a, b) => b.count - a.count);
  const domains = mod.PROBLEM_DOMAINS.map((d) => {
    const its = ranked.filter((r) => r.domain === d.key);
    const avg = its.reduce((a, r) => a + r.pct, 0) / (its.length || 1);
    return { ...d, avg, top: its.slice(0, 3) };
  }).sort((a, b) => b.avg - a.avg);
  return { n, ranked, domains };
}

export function Surveys({ query }) {
  const s = useStore();
  const ro = s.me.readonly;
  const [tab, setTab] = useState(query.get('tab') || 'links');
  const { data, mod, load } = useSurveyData();
  const [preset, setPreset] = useState(null);
  const [bank, setBank] = useState(null);
  useEffect(() => { import('/shared/programs.js').then(setBank); }, []);
  if (!data || !mod) return html`<${Loading} />`;
  const stages = s.me.settings.stages || [];
  const kids = stages.every((x) => x === 'kg' || x === 'early');
  const hasProblems = stages.some((x) => x === 'middle' || x === 'secondary');
  const active = s.me.settings.activeSemester || 1;
  const base = `${origin()}/s/${s.me.surveyToken}`;
  const setActive = async (v) => {
    await api('/api/settings', { method: 'PUT', body: { activeSemester: v } });
    setStore({ me: { ...store.me, settings: { ...store.me.settings, activeSemester: v } } });
    toast('تم التحديث');
  };
  const surveys = [
    { t: 'student', n: `رضا ${T('{students}')}${kids ? ' (بالوجوه)' : ''}`, d: data.student },
    { t: 'parent', n: 'رضا أولياء الأمور', d: data.parent },
    ...(hasProblems ? [{ t: 'problems', n: `قائمة مشكلات ${T('{students}')} (٨٤ عبارة — سرية)`, d: data.problems }] : []),
  ];
  const pa = hasProblems ? problemAnalysis(data, mod) : null;

  return html`
    <div class="page-head"><div><h1>الاستبانات من الجوال</h1><p class="muted">سرية بلا أسماء، بتحليل تلقائي</p></div>
      <div class="row"><a class="btn" href="#/print/surveys">🖨️ تقرير النتائج PDF</a>${hasProblems && html`<a class="btn" href="#/print/remedial">🖨️ الخطة العلاجية PDF</a>`}</div></div>
    <div class="tabs">
      <button class=${tab === 'links' ? 'on' : ''} onClick=${() => setTab('links')}>الروابط ورموز QR</button>
      <button class=${tab === 'results' ? 'on' : ''} onClick=${() => setTab('results')}>نتائج الرضا</button>
      ${hasProblems && html`<button class=${tab === 'problems' ? 'on' : ''} onClick=${() => setTab('problems')}>تحليل قائمة المشكلات</button>`}
      ${!ro && html`<button class=${tab === 'interviews' ? 'on' : ''} onClick=${() => setTab('interviews')}>طلبات المقابلة ${data.interviews.pending ? html`<span class="chip st-not">${ar(data.interviews.pending)}</span>` : ''}</button>`}
    </div>

    ${tab === 'links' && html`
      ${!ro && html`<div class="card mb row between"><span>تُحفظ الاستجابات الجديدة في: <b>${active === 2 ? 'الفصل الثاني' : 'الفصل الأول'}</b></span>
        <div class="seg"><button class=${active === 1 ? 'on' : ''} onClick=${() => setActive(1)}>الفصل الأول</button><button class=${active === 2 ? 'on' : ''} onClick=${() => setActive(2)}>الفصل الثاني</button></div></div>`}
      <div class="grid g3">${surveys.map((x) => html`<div class="card" style="text-align:center">
        <h3>${x.n}</h3>
        <div class="muted small mb">${ar(x.d?.count || 0)} استجابة</div>
        ${!ro && html`<div class="qr-box"><${QrImg} url=${`${base}?t=${x.t}`} size=${160} /></div>
        <div class="row mt" style="justify-content:center">
          <button class="btn sm" onClick=${() => copyText(`${base}?t=${x.t}`)}>نسخ الرابط</button>
          <a class="btn sm" href=${`#/print/survey-poster/${x.t}`}>🖨️ ملصق</a>
          <a class="btn sm" href=${`https://wa.me/?text=${encodeURIComponent(`${x.n}\n${base}?t=${x.t}`)}`} target="_blank" rel="noopener">واتساب</a>
        </div>`}
      </div>`)}</div>`}

    ${tab === 'results' && html`<div class="grid g2">
      ${[['student', kids ? mod.STUDENT_SAT_KIDS : mod.STUDENT_SAT, `رضا ${T('{students}')}`], ['parent', mod.PARENT_SAT, 'رضا أولياء الأمور']].map(([k, qs, n]) => html`<div class="card">
        <div class="card-head"><h3>${n}</h3><span class="chip">${pct(data[k]?.pct)} • ${ar(data[k]?.count || 0)} استجابة</span></div>
        ${qs.map((q, i) => { const v = data[k]?.avg?.[i] ? ((data[k].avg[i] - 1) / 2) * 100 : null; return html`<div class="bar-row"><span class="small">${T(q)}</span><${Bar} value=${v} target=${80} /><span class="small">${pct(v)}</span></div>`; })}
        ${!ro && data[k]?.count ? html`<button class="btn sm danger mt" onClick=${async () => { if (confirm('حذف كل استجابات هذه الاستبانة لهذا الفصل؟')) { await api(`/api/surveys/${k}?semester=${s.sem}`, { method: 'DELETE' }); load(); } }}>تصفير الاستجابات</button>` : ''}
      </div>`)}
      <div class="card"><h3>تقييم البرامج عبر QR</h3><div style="font-size:1.6rem;font-weight:700">${pct(data.programRatings.pct)}</div><div class="muted small">${ar(data.programRatings.count)} تقييمًا</div></div>
    </div>`}

    ${tab === 'problems' && pa && html`
      <div class="card mb"><b>${ar(pa.n)}</b> استجابة سرية. ترتيب المجالات حسب متوسط الانتشار:</div>
      <div class="grid g2">${pa.domains.map((d) => html`<div class="card">
        <div class="card-head"><h3>${d.name}</h3><span class="chip">${pct(d.avg)}</span></div>
        ${d.top.map((r) => html`<div class="bar-row"><span class="small">${r.text}${r.sensitive ? ' ⚠️' : ''}</span><${Bar} value=${r.pct} /><span class="small">${pct(r.pct)}</span></div>`)}
        <div class="small muted mt-s">برامج مقترحة:</div>
        <div class="row mt-s">${bank && d.prog.map((c) => { const bp = bank.PROGRAMS.find((x) => x.c === c); return bp && html`<button class="btn sm" disabled=${ro} onClick=${() => setPreset({ code: null, title: bp.n, domain: bp.d, target: bp.t, goals: bp.g, steps: [...bp.p, bank.DOC_STEP], source: 'remedial', stages: stages })}>＋ ${T(bp.n)}</button>`; })}</div>
      </div>`)}</div>
      <div class="card mt"><h3>كل العبارات مرتبة (أعلى ٢٠)</h3>
        <div class="tbl-wrap"><table class="tbl"><thead><tr><th>#</th><th>العبارة</th><th>المجال</th><th>التكرار</th><th>النسبة</th></tr></thead>
        <tbody>${pa.ranked.slice(0, 20).map((r, i) => html`<tr><td>${ar(i + 1)}</td><td>${r.text}${r.sensitive ? html` <span class="chip st-not">حساسة</span>` : ''}</td><td class="small">${mod.PROBLEM_DOMAINS.find((d) => d.key === r.domain).name}</td><td>${ar(r.count)}</td><td>${pct(r.pct)}</td></tr>`)}</tbody></table></div>
      </div>`}

    ${tab === 'interviews' && !ro && html`<div class="card">
      <h3>🔒 طلبات المقابلة السرية</h3>
      <p class="small muted">الأسماء هنا فقط — لا تُطبع في أي تقرير ولا تظهر في رابط الاطلاع، ولا ترتبط بإجابات قائمة المشكلات.</p>
      ${(data.interviews.items || []).map((iv) => html`<div class=${`alert ${iv.sensitive && !iv.handled ? 'danger' : iv.handled ? 'ok' : 'info'} mb`}>
        <div class="grow"><b>${iv.name}</b> ${iv.class ? `— ${iv.class}` : ''} ${iv.sensitive ? html`<span class="chip st-not">اختار عبارات حساسة</span>` : ''}
          ${iv.note && html`<div class="small">${iv.note}</div>`}<div class="tiny muted">${hijri(iv.created_at.slice(0, 10))}</div></div>
        <button class="btn sm" onClick=${async () => { await api(`/api/interviews/${iv.id}`, { method: 'PUT', body: { handled: !iv.handled } }); load(); }}>${iv.handled ? 'إعادة فتح' : 'تمت المقابلة ✓'}</button>
        <button class="btn sm ghost" onClick=${async () => { if (confirm('حذف الطلب؟')) { await api(`/api/interviews/${iv.id}`, { method: 'DELETE' }); load(); } }}>✕</button>
      </div>`)}
      ${!(data.interviews.items || []).length && html`<p class="muted">لا توجد طلبات.</p>`}
    </div>`}
    ${preset && html`<${AddProgram} preset=${preset} onClose=${() => setPreset(null)} />`}`;
}
