import { html, useEffect, useState, useStore, T, ar, weekName } from '../lib.js';
import { Loading, ProgIcon } from '../components.js';
import { DOMAINS, STAGES } from '../logic.js';
import { AddProgram } from './plan.js';

export function Library() {
  const s = useStore();
  const [lib, setLib] = useState(null);
  const [tab, setTab] = useState('bank');
  const [stage, setStage] = useState(s.me.settings.stages?.[0] || 'primary');
  const [preset, setPreset] = useState(null);
  useEffect(() => {
    Promise.all([import('/shared/programs.js'), import('/shared/library.js')]).then(([p, l]) => setLib({ ...p, ...l }));
  }, []);
  if (!lib) return html`<${Loading} />`;
  const ro = s.me.readonly;
  const add = (it) => setPreset({ ...it, stages: s.me.settings.stages, week: it.week || 1 });

  return html`
    <div class="page-head"><div><h1>بنك البرامج والمكتبة الرسمية</h1>
      <p class="muted">برامج المراحل الخمس، و٣٨ مبادرة جاهزة، و١٤ برنامجًا وخدمة من إطار دليل برامج وخدمات التوجيه الطلابي</p></div></div>
    <div class="tabs">
      <button class=${tab === 'bank' ? 'on' : ''} onClick=${() => setTab('bank')}>برامج المراحل</button>
      <button class=${tab === 'init' ? 'on' : ''} onClick=${() => setTab('init')}>المبادرات (${ar(lib.INITIATIVES.length)})</button>
      <button class=${tab === 'guide' ? 'on' : ''} onClick=${() => setTab('guide')}>برامج وخدمات الدليل (${ar(lib.GUIDE.length)})</button>
    </div>

    ${tab === 'bank' && html`
      <div class="seg mb">${Object.values(STAGES).map((st) => html`<button class=${stage === st.key ? 'on' : ''} onClick=${() => setStage(st.key)}>${st.name} (${ar(lib.programsForStage(st.key).length)})</button>`)}</div>
      ${lib.programsForStage(stage).sort((a, b) => a.w - b.w).map((p) => html`<details class="acc" key=${p.c}>
        <summary><span class="row nw"><${ProgIcon} domain=${p.d} /><span><span>${T(p.n)}</span><div class="tiny muted">${weekName(p.w)} • ${DOMAINS[p.d].name}</div></span></span><span class="chip gray">${p.c}</span></summary>
        <div class="acc-body small">
          <b>الأهداف:</b><ul>${p.g.map((g) => html`<li>${T(g)}</li>`)}</ul>
          <b>الإجراءات:</b><ol>${p.p.map((g) => html`<li>${T(g)}</li>`)}</ol>
          ${!ro && html`<button class="btn sm primary" onClick=${() => add({ code: p.c, title: p.n, domain: p.d, target: p.t, goals: p.g, steps: [...p.p, lib.DOC_STEP], week: p.w, plan_indicator: p.i || '', source: 'bank' })}>＋ أضف للخطة</button>`}
        </div></details>`)}`}

    ${tab === 'init' && html`<div class="grid g3">${lib.INITIATIVES.map(([d, n, g]) => html`<div class="card flat">
      <div class="row nw"><${ProgIcon} domain=${d} /><b>${T(n)}</b></div>
      <p class="small muted mt-s">${T(g)}</p>
      ${!ro && html`<button class="btn sm" onClick=${() => add({ title: n, domain: d, target: 'st', goals: [g], steps: ['التخطيط للمبادرة وتحديد المستهدفين', 'تنفيذ المبادرة', lib.DOC_STEP], source: 'initiative' })}>＋ أضف للخطة</button>`}
    </div>`)}</div>`}

    ${tab === 'guide' && html`
      <div class="alert info mb">صياغة استرشادية مبنية على إطار الدليل — يُنصح بمطابقتها مع نسخة الدليل المعتمدة لديك وتعديلها عند الحاجة.</div>
      ${lib.GUIDE.map((g) => html`<details class="acc"><summary><span class="row nw"><${ProgIcon} domain=${g.d} />${T(g.n)}</span></summary>
      <div class="acc-body small grid g3">
        <div><b>الأهداف</b><ul>${g.g.map((x) => html`<li>${T(x)}</li>`)}</ul></div>
        <div><b>الإجراءات</b><ol>${g.p.map((x) => html`<li>${T(x)}</li>`)}</ol></div>
        <div><b>المؤشرات</b><ul>${g.ind.map((x) => html`<li>${T(x)}</li>`)}</ul>
          ${!ro && html`<button class="btn sm primary" onClick=${() => add({ title: g.n, domain: g.d, target: 'st', goals: g.g, steps: [...g.p, lib.DOC_STEP], source: 'guide' })}>＋ أضف للخطة</button>`}</div>
      </div></details>`)}`}

    ${preset && html`<${AddProgram} preset=${preset} onClose=${() => setPreset(null)} />`}`;
}
