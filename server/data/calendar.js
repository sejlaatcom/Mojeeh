// التقويم الدراسي ١٤٤٨هـ — قابل للتعديل من الإعدادات
// الفصل الأول: بحسب ما نُشر عن التقويم المعتمد (بداية ١٠ ربيع الأول ١٤٤٨هـ)
// الفصل الثاني: تقديري حتى اعتماده — يمكن للموجه تعديل التواريخ من الإعدادات.

export const CALENDARS = {
  general: {
    key: 'general',
    name: 'التقويم العام',
    semesters: {
      1: {
        start: '2026-08-23', end: '2027-01-07',
        holidays: [
          { from: '2026-09-23', to: '2026-09-24', label: 'إجازة اليوم الوطني' },
          { from: '2026-11-22', to: '2026-11-26', label: 'إجازة الخريف' },
        ],
        exams: { from: '2026-12-27', to: '2027-01-07', label: 'الاختبارات النهائية' },
      },
      2: {
        start: '2027-01-17', end: '2027-06-10',
        holidays: [
          { from: '2027-02-22', to: '2027-02-22', label: 'إجازة يوم التأسيس' },
          { from: '2027-03-07', to: '2027-03-18', label: 'إجازة عيد الفطر' },
          { from: '2027-05-16', to: '2027-05-20', label: 'إجازة عيد الأضحى' },
        ],
        exams: { from: '2027-05-30', to: '2027-06-10', label: 'الاختبارات النهائية' },
      },
    },
  },
  makkah: {
    key: 'makkah',
    name: 'تقويم مكة المكرمة والمدينة المنورة وجدة والطائف',
    weekShift: 1, // يبدأ بعد التقويم العام بأسبوع
    semesters: {
      1: {
        start: '2026-08-30', end: '2027-01-07',
        holidays: [
          { from: '2026-09-23', to: '2026-09-24', label: 'إجازة اليوم الوطني' },
          { from: '2026-11-22', to: '2026-11-26', label: 'إجازة الخريف' },
        ],
        exams: { from: '2026-12-27', to: '2027-01-07', label: 'الاختبارات النهائية' },
      },
      2: {
        start: '2027-01-17', end: '2027-06-10',
        holidays: [
          { from: '2027-02-22', to: '2027-02-22', label: 'إجازة يوم التأسيس' },
          { from: '2027-03-07', to: '2027-03-18', label: 'إجازة عيد الفطر' },
          { from: '2027-05-16', to: '2027-05-20', label: 'إجازة عيد الأضحى' },
        ],
        exams: { from: '2027-05-30', to: '2027-06-10', label: 'الاختبارات النهائية' },
      },
    },
  },
};

// مناسبات عالمية ووطنية (شهر-يوم ميلادي)
export const OCCASIONS = [
  { md: '09-23', name: 'اليوم الوطني السعودي' },
  { md: '10-05', name: 'اليوم العالمي للمعلم' },
  { md: '10-10', name: 'اليوم العالمي للصحة النفسية' },
  { md: '11-16', name: 'اليوم العالمي للتسامح' },
  { md: '11-20', name: 'اليوم العالمي للطفل' },
  { md: '12-03', name: 'اليوم العالمي لذوي الإعاقة' },
  { md: '12-05', name: 'اليوم العالمي للتطوع' },
  { md: '12-18', name: 'اليوم العالمي للغة العربية' },
  { md: '01-24', name: 'اليوم الدولي للتعليم' },
  { md: '02-22', name: 'يوم التأسيس' },
  { md: '03-11', name: 'يوم العلم' },
  { md: '04-02', name: 'اليوم العالمي للتوعية بالتوحد' },
  { md: '04-07', name: 'اليوم العالمي للصحة' },
  { md: '05-15', name: 'اليوم الدولي للأسر' },
  { md: '05-31', name: 'اليوم العالمي للامتناع عن التبغ' },
];

const DAY = 864e5;
export const toISO = (d) => d.toISOString().slice(0, 10);
export const parse = (s) => new Date(s + 'T12:00:00Z');

/** يبني أسابيع الفصل: كل أسبوع من الأحد إلى الخميس */
export function buildWeeks(sem) {
  const weeks = [];
  let start = parse(sem.start);
  // ابدأ من الأحد
  start = new Date(start.getTime() - start.getUTCDay() * DAY);
  const end = parse(sem.end);
  const inRange = (iso, r) => iso >= r.from && iso <= r.to;
  let study = 0;
  for (let i = 0; start <= end; i++) {
    const days = [0, 1, 2, 3, 4].map((k) => toISO(new Date(start.getTime() + k * DAY)));
    const offDays = days.filter((d) => (sem.holidays || []).some((h) => inRange(d, h)));
    const holiday = (sem.holidays || []).find((h) => days.every((d) => inRange(d, h)));
    const exam = sem.exams && days.some((d) => inRange(d, sem.exams));
    const w = {
      index: i + 1,
      start: days[0],
      end: days[4],
      days,
      holiday: holiday ? holiday.label : null,
      offDays,
      notes: [],
      exam: !!exam,
    };
    if (!holiday) w.study = ++study;
    for (const h of sem.holidays || []) {
      if (!holiday && days.some((d) => inRange(d, h))) w.notes.push(h.label);
    }
    if (exam) w.notes.push(sem.exams.label);
    const y1 = days[0].slice(0, 4);
    for (const o of OCCASIONS) {
      // المناسبة ضمن الأسبوع (من السبت السابق إلى الجمعة)
      for (const y of [y1, String(+y1 + 1)]) {
        const iso = `${y}-${o.md}`;
        const sat = toISO(new Date(start.getTime() - DAY));
        const fri = toISO(new Date(start.getTime() + 5 * DAY));
        if (iso >= sat && iso <= fri) w.notes.push(o.name);
      }
    }
    weeks.push(w);
    start = new Date(start.getTime() + 7 * DAY);
  }
  return weeks;
}

export function getSemester(calKey, semNo, overrides) {
  const base = CALENDARS[calKey] || CALENDARS.general;
  const o = overrides && overrides[`${calKey}_${semNo}`];
  const clean = o ? Object.fromEntries(Object.entries(o).filter(([, v]) => v !== '' && v !== null && v !== undefined)) : {};
  return { ...base.semesters[semNo], ...clean };
}
