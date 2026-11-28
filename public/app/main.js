import { html, render, useEffect, useState, useStore, setStore, store, api, useRoute, viewToken, T } from './lib.js';
import { Loading, SemesterSwitch } from './components.js';
import { Login, Setup } from './pages/auth.js';
import { Dashboard } from './pages/dashboard.js';
import { Plan } from './pages/plan.js';
import { ProgramPage } from './pages/program.js';
import { Tracker } from './pages/tracker.js';
import { Library } from './pages/library.js';
import { Indicators } from './pages/indicators.js';
import { Surveys } from './pages/surveys.js';
import { Weekly } from './pages/weekly.js';
import { Committee } from './pages/committee.js';
import { Reports } from './pages/reports.js';
import { Settings } from './pages/settings.js';
import { PrintPage } from './print.js';

const NAV = [
  { h: '', ico: '🏠', n: 'الرئيسية' },
  { h: 'plan', ico: '🗓️', n: 'الخطة' },
  { h: 'tracker', ico: '✅', n: 'سجل المتابعة' },
  { h: 'indicators', ico: '📈', n: 'المؤشرات' },
  { h: 'surveys', ico: '📱', n: 'الاستبانات' },
  { h: 'weekly', ico: '🧾', n: 'المتابعة الأسبوعية' },
  { h: 'committee', ico: '👥', n: 'لجنة التوجيه' },
  { h: 'library', ico: '📚', n: 'بنك البرامج' },
  { h: 'reports', ico: '🖨️', n: 'التقارير PDF' },
  { h: 'settings', ico: '⚙️', n: 'الإعدادات', owner: true },
];
const BOTTOM = ['', 'plan', 'tracker', 'reports'];

function Brand() {
  return html`<div class="brand">
    <div class="brand-logo"><img src="/icon.svg" width="42" height="42" alt="" /></div>
    <div><b>خطة التوجيه الطلابي</b><span>الذكية — ١٤٤٨هـ</span></div>
  </div>`;
}

function Layout({ route, children }) {
  const s = useStore();
  const [open, setOpen] = useState(false);
  const cur = route.parts[0] || '';
  const nav = NAV.filter((n) => !(n.owner && s.me.readonly));
  const link = (n) => html`<a href=${`#/${n.h}`} class=${cur === n.h || (cur === 'program' && n.h === 'plan') ? 'active' : ''} onClick=${() => setOpen(false)}>
    <span class="ico">${n.ico}</span>${n.n}</a>`;
  const logout = async () => { await api('/api/logout', { method: 'POST' }); location.href = '/'; };
  return html`
    ${s.me.readonly && html`<div class="readonly-bar">رابط اطلاع للقراءة فقط — ${s.me.settings.school || ''}</div>`}
    <div class="shell">
      ${open && html`<div class="scrim" onClick=${() => setOpen(false)}></div>`}
      <aside class=${`sidebar ${open ? 'open' : ''}`}>
        <${Brand} />
        <nav class="nav">${nav.map(link)}</nav>
        ${!s.me.readonly && html`<div class="nav-sep"></div><nav class="nav"><a href="#" onClick=${(e) => { e.preventDefault(); logout(); }}><span class="ico">↩</span>تسجيل الخروج</a></nav>`}
      </aside>
      <div class="main">
        <div class="topbar">
          <button class="icon-btn menu-btn" aria-label="القائمة" onClick=${() => setOpen(true)}>☰</button>
          <div class="grow">
            <div class="school">${s.me.settings.school || T('{school}')}</div>
            <div class="tiny muted">${T('{counselor}')}${s.me.settings.counselorName ? ` — ${s.me.settings.counselorName}` : ''}</div>
          </div>
          <${SemesterSwitch} />
        </div>
        <main class="content">${children}</main>
      </div>
    </div>
    <nav class="bottomnav">
      ${BOTTOM.map((h) => { const n = NAV.find((x) => x.h === h); return html`<a href=${`#/${h}`} class=${cur === h ? 'active' : ''}><span class="ico">${n.ico}</span>${n.n}</a>`; })}
      <button onClick=${() => setOpen(true)}><span class="ico">☰</span>المزيد</button>
    </nav>`;
}

function Router() {
  const route = useRoute();
  const s = useStore();
  const [p0, p1, p2] = route.parts;
  if (p0 === 'print') return html`<${PrintPage} kind=${p1} arg=${p2} query=${route.query} />`;
  let page;
  switch (p0) {
    case 'plan': page = html`<${Plan} query=${route.query} />`; break;
    case 'program': page = html`<${ProgramPage} id=${p1} key=${p1} />`; break;
    case 'tracker': page = html`<${Tracker} query=${route.query} />`; break;
    case 'library': page = html`<${Library} />`; break;
    case 'indicators': page = html`<${Indicators} />`; break;
    case 'surveys': page = html`<${Surveys} query=${route.query} />`; break;
    case 'weekly': page = html`<${Weekly} query=${route.query} />`; break;
    case 'committee': page = html`<${Committee} />`; break;
    case 'reports': page = html`<${Reports} />`; break;
    case 'settings': page = s.me.readonly ? html`<${Dashboard} />` : html`<${Settings} />`; break;
    default: page = html`<${Dashboard} />`;
  }
  return html`<${Layout} route=${route}>${page}<//>`;
}

function App() {
  const s = useStore();
  const [state, setState] = useState('loading');
  const [err, setErr] = useState('');
  const load = async () => {
    try {
      const me = await api('/api/me');
      setStore({ me, programs: { 1: null, 2: null }, calendar: { 1: null, 2: null } });
      document.title = `خطة التوجيه الطلابي الذكية${me.settings.school ? ' — ' + me.settings.school : ''}`;
      setState(me.settings.setupDone || me.readonly ? 'app' : 'setup');
    } catch (e) {
      if (viewToken) { setErr(e.message); setState('error'); } else setState('login');
    }
  };
  useEffect(() => { load(); }, []);
  if (state === 'loading') return html`<${Loading} />`;
  if (state === 'error') return html`<div class="auth-wrap"><div class="card auth-card"><h2>تعذر فتح الرابط</h2><p class="muted">${err}</p></div></div>`;
  if (state === 'login') return html`<${Login} onDone=${load} />`;
  if (state === 'setup') return html`<${Setup} onDone=${load} />`;
  return html`<${Router} key=${s.sem} />`;
}

render(html`<${App} />`, document.getElementById('app'));
