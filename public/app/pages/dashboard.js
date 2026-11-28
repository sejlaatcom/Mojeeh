import { html, useEffect, useState, useStore, loadPrograms, loadCalendar, api, ar, pct, hijri, weekday, weekName, todayISO, addDays, T, semName } from '../lib.js';
import { Loading, ProgIcon, StageChip, StatusChip, Bar } from '../components.js';
import { alerts, computeIndicators, filterByStage } from '../logic.js';

export function Dashboard() {
  const s = useStore();
  const [survey, setSurvey] = useState(null);
  const [inputs, setInputs] = useState(null);
  useEffect(() => {
    loadPrograms(); loadCalendar();
    api(`/api/surveys/summary?semester=${s.sem}`).then(setSurvey).catch(() => setSurvey({}));
    api(`/api/kv/indicators:${s.sem}`).then(setInputs).catch(() => {});
  }, []);
  const all = s.programs[s.sem];
  const weeks = s.calendar[s.sem];
  if (!all || !weeks) return html`<${Loading} />`;
  const list = filterByStage(all, s.stageFilter);
  const today = todayISO();
  const curWeek = weeks.find((w) => today >= addDays(w.start, -2) && today <= w.end);
  const done = list.filter((p) => p.status === 'done');
  const benef = done.reduce((a, p) => a + (+p.beneficiaries || 0), 0);
  const photos = list.reduce((a, p) => a + (p.photo_count || 0), 0);
  const inds = computeIndicators(list, survey, inputs);
  const execInd = inds.find((i) => i.key === 'exec');
  const al = alerts(list, survey);
  const thisWeek = curWeek ? list.filter((p) => p.week === curWeek.study) : [];
  const next = list.filter((p) => p.status === 'pending' && p.planned_date >= today).slice(0, 5);
  const studyWeeks = weeks.filter((w) => w.study);
  const elapsed = studyWeeks.filter((w) => w.start <= today).length;

  return html`
    <div class="hero mb">
      <div class="row between" style="position:relative;z-index:1">
        <div>
          <div class="small" style="opacity:.85">${semName(s.sem)} — العام الدراسي ١٤٤٨هـ</div>
          <h1>${curWeek ? (curWeek.holiday ? curWeek.holiday : weekName(curWeek.study)) : today < weeks[0].start ? 'قبل بداية الفصل' : 'انتهى الفصل الدراسي'}</h1>
          <div class="small" style="opacity:.85">${weekday(today)} ${hijri(today)} • مضى ${ar(elapsed)} من ${ar(studyWeeks.length)} أسبوعًا دراسيًا</div>
        </div>
        <div style="min-width:220px">
          <div class="row between small"><span>نسبة التنفيذ</span><b>${pct(execInd.value)}</b></div>
          <${Bar} value=${execInd.value} target=${85} />
          <div class="tiny" style="opacity:.8;margin-top:4px">المستهدف ٨٥٪</div>
        </div>
      </div>
    </div>

    <div class="grid g4 mb">
      <div class="card stat"><div class="v">${ar(list.length)}</div><div class="l">برنامج في الخطة</div></div>
      <div class="card stat"><div class="v">${ar(done.length)}</div><div class="l">برنامج منفّذ</div></div>
      <div class="card stat"><div class="v">${ar(benef)}</div><div class="l">مستفيد</div></div>
      <div class="card stat"><div class="v">${ar(photos)}</div><div class="l">صورة شاهد</div></div>
    </div>

    <div class="grid g2">
      <div class="card">
        <div class="card-head"><h3>🔔 التنبيهات</h3></div>
        ${al.length ? html`<div class="col">${al.map((a) => html`<a class=${`alert ${a.type}`} href=${a.href || '#/'}><span>${a.icon}</span><span>${a.text}</span></a>`)}</div>`
          : html`<div class="alert ok">✓ لا توجد تنبيهات — عمل رائع!</div>`}
      </div>
      <div class="card">
        <div class="card-head"><h3>📌 ${curWeek && !curWeek.holiday ? `برامج ${weekName(curWeek.study)}` : 'البرامج القادمة'}</h3><a class="btn sm" href="#/plan">الخطة كاملة</a></div>
        ${(thisWeek.length ? thisWeek : next).map((p) => html`<a class="prog-row" href=${`#/program/${p.id}`} style="padding:8px 0">
          <${ProgIcon} domain=${p.domain} />
          <div class="grow"><div class="prog-title">${T(p.title)}</div>
            <div class="prog-meta">${weekday(p.planned_date)} ${hijri(p.planned_date, { year: false })} <${StageChip} p=${p} /></div></div>
          <${StatusChip} status=${p.status} />
        </a>`)}
        ${!thisWeek.length && !next.length && html`<p class="muted">لا توجد برامج قادمة.</p>`}
      </div>
    </div>

    <div class="card mt">
      <div class="card-head"><h3>📈 مؤشرات الخطة</h3><a class="btn sm" href="#/indicators">التفاصيل</a></div>
      <div class="grid g3">
        ${inds.map((i) => html`<div>
          <div class="row between small"><span>${i.name}</span><b>${pct(i.value)}</b></div>
          <${Bar} value=${i.value} target=${i.target} />
          <div class="tiny muted">المستهدف ${ar(i.target)}٪</div>
        </div>`)}
      </div>
    </div>

    ${!s.me.readonly && html`<div class="grid g4 mt">
      <a class="card stat" href="#/tracker?f=overdue"><div style="font-size:1.6rem">⏰</div><b>تسجيل تنفيذ</b><div class="l">ما فات موعده</div></a>
      <a class="card stat" href="#/surveys"><div style="font-size:1.6rem">📱</div><b>رموز QR</b><div class="l">الاستبانات والحضور</div></a>
      <a class="card stat" href=${`#/weekly`}><div style="font-size:1.6rem">🧾</div><b>المتابعة الأسبوعية</b><div class="l">نموذج هذا الأسبوع</div></a>
      <a class="card stat" href="#/reports"><div style="font-size:1.6rem">🖨️</div><b>السجل الكامل PDF</b><div class="l">بغلاف وفهرس</div></a>
    </div>`}`;
}
