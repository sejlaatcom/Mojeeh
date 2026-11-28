import { html, useStore, setStore, store, safeSet, ar, T, invalidate } from './lib.js';
import { DOMAINS, STAGES, STATUS, stageTag, showStageTags } from './logic.js';

export const Loading = () => html`<div class="spinner"></div>`;

export function Modal({ title, onClose, children, wide, footer }) {
  return html`<div class="modal-bg" onClick=${(e) => e.target === e.currentTarget && onClose?.()}>
    <div class=${`modal ${wide ? 'wide' : ''}`} role="dialog" aria-modal="true">
      <div class="card-head"><h2 style="margin:0">${title}</h2><button class="icon-btn" aria-label="إغلاق" onClick=${onClose}>✕</button></div>
      ${children}
      ${footer && html`<div class="row mt" style="justify-content:flex-end">${footer}</div>`}
    </div>
  </div>`;
}

const DOMAIN_ICON = { acad: '📘', psy: '💚', soc: '👥', prev: '🛡️', career: '🧭', behav: '🌱', serv: '🤝', admin: '📋' };
export const ProgIcon = ({ domain }) =>
  html`<div class="prog-icon" style=${`background:${DOMAINS[domain]?.color || '#0f766e'}`} aria-hidden="true">${DOMAIN_ICON[domain] || '•'}</div>`;

export function StageChip({ p }) {
  if (!showStageTags()) return null;
  const tag = stageTag(p);
  if (!tag) return null;
  return html`<span class=${`chip ${tag === 'مشترك' ? 'shared' : 'stage'}`}>${tag}</span>`;
}
export const StatusChip = ({ status }) => html`<span class=${`chip ${STATUS[status]?.cls || ''}`}>${STATUS[status]?.short || status}</span>`;

export function SemesterSwitch() {
  const s = useStore();
  const set = (v) => { safeSet('sem', v); setStore({ sem: v }); };
  return html`<div class="seg" role="tablist" aria-label="الفصل الدراسي">
    <button class=${s.sem === 1 ? 'on' : ''} onClick=${() => set(1)}>الفصل الأول</button>
    <button class=${s.sem === 2 ? 'on' : ''} onClick=${() => set(2)}>الفصل الثاني</button>
  </div>`;
}

export function StageFilter() {
  const s = useStore();
  const stages = s.me?.settings?.stages || [];
  if (stages.length < 2) return null;
  const opts = [['', 'كل المراحل'], ...stages.map((k) => [k, STAGES[k].short]), ['shared', 'مشترك']];
  return html`<div class="seg" aria-label="فلتر المرحلة">
    ${opts.map(([k, n]) => html`<button class=${s.stageFilter === k ? 'on' : ''} onClick=${() => setStore({ stageFilter: k })}>${n}</button>`)}
  </div>`;
}

export function Bar({ value, target }) {
  const v = Math.max(0, Math.min(100, value || 0));
  const cls = target ? (value >= target ? '' : value >= target * 0.7 ? 'warn' : 'bad') : '';
  return html`<div class=${`progress ${cls}`}><i style=${`width:${v}%`}></i></div>`;
}

export function Counter({ value = 0, onChange, readonly }) {
  return html`<div class="counter">
    ${!readonly && html`<button type="button" onClick=${() => onChange(Math.max(0, (+value || 0) - 1))} aria-label="إنقاص">−</button>`}
    <span class="n">${ar(+value || 0)}</span>
    ${!readonly && html`<button type="button" onClick=${() => onChange((+value || 0) + 1)} aria-label="زيادة">+</button>`}
  </div>`;
}

export const QrImg = ({ url, size = 180 }) =>
  html`<img src=${`/api/qr?text=${encodeURIComponent(url)}`} width=${size} height=${size} alt="رمز QR" style=${`width:${size}px;height:${size}px`} />`;

export function Field({ label, hint, children }) {
  return html`<div class="field"><label class="f">${label}</label>${children}${hint && html`<div class="hint">${hint}</div>`}</div>`;
}

export function Empty({ children }) {
  return html`<div class="empty">${children}</div>`;
}

export function refresh() { invalidate(store.sem); }
export { T };
