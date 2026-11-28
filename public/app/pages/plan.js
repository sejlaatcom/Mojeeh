import { html, useEffect, useState, useStore, store, loadPrograms, loadCalendar, api, toast, ar, hijri, weekday, weekName, T, invalidate, go } from '../lib.js';
import { Loading, ProgIcon, StageChip, StatusChip, StageFilter, Modal, Field } from '../components.js';
import { filterByStage, DOMAINS, TARGETS, STAGES, PLAN_INDICATORS, missingDocs } from '../logic.js';

export function Plan() {
  const s = useStore();
  const [adding, setAdding] = useState(null);
  const [view, setView] = useState('weeks');
  useEffect(() => { loadPrograms(); loadCalendar(); }, []);
  const all = s.programs[s.sem];
  const weeks = s.calendar[s.sem];
  if (!all || !weeks) return html`<${Loading} />`;
  const list = filterByStage(all, s.stageFilter);

  const copy = async () => {
    if (all.length && !confirm('سيتم استبدال برامج الفصل الثاني الحالية. متابعة؟')) return;
    try {
      const r = await api('/api/plan/copy-to-s2', { method: 'POST', body: { replace: true } });
      toast(`نُسخ ${ar(r.copied)} برنامجًا للفصل الثاني`);
      invalidate(2); loadPrograms(2, true);
    } catch (e) { toast(e.message, 'err'); }
  };

  return html`
    <div class="page-head">
      <div><h1>الخطة الأسبوعية</h1><p class="muted">${ar(list.length)} برنامجًا موزعة على أسابيع التقويم بتواريخها الهجرية (أم القرى)</p></div>
      <div class="row">
        <${StageFilter} />
        <div class="seg"><button class=${view === 'weeks' ? 'on' : ''} onClick=${() => setView('weeks')}>أسابيع</button><button class=${view === 'table' ? 'on' : ''} onClick=${() => setView('table')}>جدول</button></div>
        ${!s.me.readonly && html`<button class="btn primary" onClick=${() => setAdding({ week: null })}>＋ إضافة برنامج</button>`}
        <a class="btn" href="#/print/plan">🖨️ PDF</a>
      </div>
    </div>

    ${s.sem === 2 && !s.me.readonly && html`<div class="card mb row between" style="background:var(--mint-2)">
      <div><b>نسخ برامج الفصل الأول</b><div class="small muted">انسخ برامج خطة الفصل الأول إلى أسابيع الفصل الثاني بضغطة، ثم عدّل ما تشاء.</div></div>
      <button class="btn primary" onClick=${copy}>${all.length ? 'إعادة النسخ من الفصل الأول' : 'انسخ برامج الفصل الأول'}</button>
    </div>`}

    ${view === 'table' ? html`<${PlanTable} list=${list} />` : weeks.map((w) => {
      const items = w.study ? list.filter((p) => p.week === w.study) : [];
      return html`<div class=${`week ${w.holiday ? 'holiday' : ''}`} key=${w.index}>
        <div class="week-head">
          <b>${w.holiday ? w.holiday : weekName(w.study)}</b>
          <span class="small muted">${hijri(w.start, { year: false })} – ${hijri(w.end)}</span>
          ${w.notes.map((n) => html`<span class="chip gray">${n}</span>`)}
          <span class="grow"></span>
          ${w.study && !s.me.readonly && html`<button class="btn sm ghost" onClick=${() => setAdding({ week: w.study })}>＋</button>`}
        </div>
        ${!w.holiday && html`<div class="week-body">
          ${items.length ? items.map((p) => html`<div class="prog-row" onClick=${() => go(`#/program/${p.id}`)}>
            <${ProgIcon} domain=${p.domain} />
            <div class="grow">
              <div class="prog-title">${T(p.title)}</div>
              <div class="prog-meta">
                <span>${weekday(p.planned_date)} ${hijri(p.planned_date, { year: false })}</span>
                <span>• ${T(TARGETS[p.target] || '')}</span>
                <${StageChip} p=${p} />
                ${missingDocs(p).length ? html`<span class="chip st-post">ينقصه توثيق</span>` : ''}
              </div>
            </div>
            <${StatusChip} status=${p.status} />
          </div>`) : html`<div class="small muted" style="padding:10px 14px">لا توجد برامج</div>`}
        </div>`}
      </div>`;
    })}
    ${adding && html`<${AddProgram} week=${adding.week} onClose=${() => setAdding(null)} />`}`;
}

function PlanTable({ list }) {
  return html`<div class="tbl-wrap"><table class="tbl">
    <thead><tr><th>الأسبوع</th><th>البرنامج</th><th>المجال</th><th>الفئة</th><th>التاريخ</th><th>الحالة</th></tr></thead>
    <tbody>${list.map((p) => html`<tr onClick=${() => go(`#/program/${p.id}`)} style="cursor:pointer">
      <td class="nowrap">${weekName(p.week)}</td>
      <td><b>${T(p.title)}</b> <${StageChip} p=${p} /></td>
      <td class="small">${DOMAINS[p.domain]?.name}</td>
      <td class="small">${T(TARGETS[p.target] || '')}</td>
      <td class="nowrap small">${hijri(p.planned_date)}</td>
      <td><${StatusChip} status=${p.status} /></td>
    </tr>`)}</tbody></table></div>`;
}

/** إضافة برنامج: من بنك البرامج، المبادرات، الدليل، أو برنامج جديد */
export function AddProgram({ week, onClose, preset }) {
  const s = useStore();
  const [tab, setTab] = useState(preset ? 'custom' : 'bank');
  const [lib, setLib] = useState(null);
  const [q, setQ] = useState('');
  const [f, setF] = useState(preset || { title: '', domain: 'serv', target: 'st', goals: [''], steps: [''], week: week || 1, stages: s.me.settings.stages, plan_indicator: '' });
  useEffect(() => {
    Promise.all([import('/shared/programs.js'), import('/shared/library.js')]).then(([p, l]) => setLib({ programs: p, library: l }));
    loadCalendar();
  }, []);
  const weeks = s.calendar[s.sem] || [];
  const studyWeeks = weeks.filter((w) => w.study);

  const save = async (data) => {
    try {
      const wk = studyWeeks.find((w) => w.study === +data.week) || studyWeeks[0];
      const r = await api('/api/programs', { method: 'POST', body: { semester: s.sem, planned_date: data.planned_date || wk?.days[0], ...data, week: +data.week } });
      toast('أُضيف البرنامج للخطة');
      invalidate(); loadPrograms(s.sem, true);
      onClose();
      go(`#/program/${r.id}`);
    } catch (e) { toast(e.message, 'err'); }
  };
  const fromItem = (it) => setF({ ...f, ...it, week: week || it.week || f.week });
  const existing = new Set((s.programs[s.sem] || []).map((p) => p.code).filter(Boolean));

  let items = [];
  if (lib && tab === 'bank') {
    items = lib.programs.PROGRAMS.map((p) => ({ code: p.c, title: p.n, domain: p.d, target: p.t, goals: p.g, steps: [...p.p, lib.programs.DOC_STEP], week: p.w, plan_indicator: p.i || '', source: 'bank',
      stages: Object.entries(lib.programs.LETTER).filter(([, l]) => p.s.includes(l)).map(([k]) => k) }));
  } else if (lib && tab === 'init') {
    items = lib.library.INITIATIVES.map(([d, n, g], i) => ({ code: null, title: n, domain: d, target: 'st', goals: [g], steps: ['التخطيط للمبادرة وتحديد المستهدفين', 'تنفيذ المبادرة', lib.programs.DOC_STEP], source: 'initiative', key: 'I' + i }));
  } else if (lib && tab === 'guide') {
    items = lib.library.GUIDE.map((g, i) => ({ code: null, title: g.n, domain: g.d, target: 'st', goals: g.g, steps: [...g.p, lib.programs.DOC_STEP], source: 'guide', key: 'G' + i }));
  }
  const ql = q.trim();
  if (ql) items = items.filter((it) => T(it.title).includes(ql));

  return html`<${Modal} title="إضافة برنامج للخطة" wide onClose=${onClose}>
    <div class="tabs">
      <button class=${tab === 'bank' ? 'on' : ''} onClick=${() => setTab('bank')}>بنك البرامج</button>
      <button class=${tab === 'init' ? 'on' : ''} onClick=${() => setTab('init')}>المبادرات (٣٨)</button>
      <button class=${tab === 'guide' ? 'on' : ''} onClick=${() => setTab('guide')}>الدليل (١٤)</button>
      <button class=${tab === 'custom' ? 'on' : ''} onClick=${() => setTab('custom')}>برنامج جديد</button>
    </div>
    ${tab !== 'custom' ? html`
      <input class="input mb" placeholder="ابحث…" value=${q} onInput=${(e) => setQ(e.target.value)} />
      ${!lib ? html`<${Loading} />` : html`<div style="max-height:55vh;overflow:auto">
        ${items.map((it) => html`<div class="prog-row" key=${it.code || it.key} onClick=${() => { fromItem(it); setTab('custom'); }}>
          <${ProgIcon} domain=${it.domain} />
          <div class="grow"><div class="prog-title">${T(it.title)}</div>
            <div class="prog-meta">${DOMAINS[it.domain]?.name}${it.stages ? html` • ${it.stages.map((k) => STAGES[k].short).join('، ')}` : ''}</div></div>
          ${it.code && existing.has(it.code) ? html`<span class="chip">في الخطة</span>` : html`<span class="btn sm">اختيار</span>`}
        </div>`)}
      </div>`}`
    : html`<${ProgramForm} f=${f} setF=${setF} weeks=${studyWeeks} />
      <div class="row mt" style="justify-content:flex-end"><button class="btn" onClick=${onClose}>إلغاء</button><button class="btn primary" disabled=${!f.title} onClick=${() => save(f)}>حفظ في الخطة</button></div>`}
  <//>`;
}

export function ProgramForm({ f, setF, weeks }) {
  const s = useStore();
  const set = (k, v) => setF({ ...f, [k]: v });
  const listEdit = (k, label) => html`<${Field} label=${label}>
    ${(f[k] || []).map((x, i) => html`<div class="row nw mb" style="margin-bottom:6px">
      <input class="input" value=${T(x)} onInput=${(e) => { const a = [...f[k]]; a[i] = e.target.value; set(k, a); }} />
      <button class="btn sm danger" onClick=${() => set(k, f[k].filter((_, j) => j !== i))}>✕</button></div>`)}
    <button class="btn sm" onClick=${() => set(k, [...(f[k] || []), ''])}>＋ إضافة</button>
  <//>`;
  return html`<div>
    <${Field} label="عنوان البرنامج"><input class="input" value=${T(f.title)} onInput=${(e) => set('title', e.target.value)} /><//>
    <div class="grid g3">
      <${Field} label="المجال"><select class="input" value=${f.domain} onChange=${(e) => set('domain', e.target.value)}>
        ${Object.entries(DOMAINS).map(([k, d]) => html`<option value=${k}>${d.name}</option>`)}</select><//>
      <${Field} label="الفئة المستهدفة"><select class="input" value=${f.target} onChange=${(e) => set('target', e.target.value)}>
        ${Object.entries(TARGETS).map(([k, d]) => html`<option value=${k}>${T(d)}</option>`)}</select><//>
      ${weeks && html`<${Field} label="الأسبوع"><select class="input" value=${f.week} onChange=${(e) => set('week', +e.target.value)}>
        ${weeks.map((w) => html`<option value=${w.study}>${weekName(w.study)} (${hijri(w.start, { year: false })})</option>`)}</select><//>`}
      <${Field} label="مؤشر الخطة المرتبط"><select class="input" value=${f.plan_indicator || ''} onChange=${(e) => set('plan_indicator', e.target.value)}>
        <option value="">— نسبة التنفيذ فقط —</option>
        ${PLAN_INDICATORS.filter((i) => i.key !== 'exec').map((i) => html`<option value=${i.key}>${T(i.name)}</option>`)}</select><//>
    </div>
    ${(s.me.settings.stages || []).length > 1 && html`<${Field} label="المرحلة">
      <div class="row">${s.me.settings.stages.map((k) => html`<label class="row nw small" style="gap:4px"><input type="checkbox" checked=${(f.stages || []).includes(k)}
        onChange=${(e) => set('stages', e.target.checked ? [...(f.stages || []), k] : (f.stages || []).filter((x) => x !== k))} />${STAGES[k].name}</label>`)}</div>
    <//>`}
    ${listEdit('goals', 'الأهداف')}
    ${listEdit('steps', 'خطوات التنفيذ')}
  </div>`;
}
