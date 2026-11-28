// مؤشرات خطة التوجيه الطلابي الست
export const PLAN_INDICATORS = [
  { key: 'exec', name: 'نسبة تنفيذ برامج الخطة', target: 85, auto: true, unit: '%',
    how: 'البرامج المنفذة ÷ البرامج التي حان موعدها' },
  { key: 'absence', name: 'انخفاض الغياب والتأخر', target: 15, auto: false, unit: '%',
    how: '(نسبة الغياب في الشهر الأول − نسبة الغياب الحالية) ÷ نسبة الشهر الأول' },
  { key: 'cases', name: 'الحالات التي تلقت تدخلًا إرشاديًا', target: 100, auto: false, unit: '%',
    how: 'الحالات التي تلقت تدخلًا ÷ الحالات المرصودة' },
  { key: 'parents', name: 'مشاركة أولياء الأمور', target: 60, auto: true, unit: '%',
    how: 'متوسط حضور أولياء الأمور في برامجهم ÷ عدد {students}' },
  { key: 'satisfaction', name: 'الرضا عن خدمات التوجيه', target: 80, auto: true, unit: '%',
    how: 'متوسط نتائج استبانتي رضا {students} وأولياء الأمور' },
  { key: 'academic', name: 'تحسن الحالات الأكاديمية', target: 20, auto: false, unit: '%',
    how: 'المتأخرون دراسيًا الذين تحسن مستواهم ÷ إجمالي المتأخرين' },
];

// مؤشرات التقويم المدرسي ذات الصلة بالتوجيه الطلابي (١٤ مؤشرًا) — صياغة استرشادية قابلة للتعديل
export const CAL_INDICATORS = [
  { key: 'c1', name: 'تنفيذ البرامج الإرشادية المخطط لها', domains: ['*'] },
  { key: 'c2', name: 'برامج تعزيز الانضباط والمواظبة', codes: ['A28', 'C01', 'C09'] },
  { key: 'c3', name: 'برامج تعزيز السلوك الإيجابي والقيم', domains: ['behav'] },
  { key: 'c4', name: 'التدخل الإرشادي للحالات الفردية', codes: ['A19', 'C07', 'C02'] },
  { key: 'c5', name: 'الإحالة للجهات المختصة ومتابعتها', codes: ['A20', 'E02', 'B08'] },
  { key: 'c6', name: 'الشراكة مع الأسرة وإشراك أولياء الأمور', targets: ['pa'] },
  { key: 'c7', name: 'رعاية المتأخرين دراسيًا', codes: ['C04', 'C06', 'E03', 'C20'] },
  { key: 'c8', name: 'رعاية الموهوبين والمتفوقين', codes: ['A26', 'C12'] },
  { key: 'c9', name: 'البرامج الوقائية', domains: ['prev'] },
  { key: 'c10', name: 'الصحة النفسية والإرشاد النفسي', domains: ['psy'] },
  { key: 'c11', name: 'التوجيه المهني والتعليمي', domains: ['career'] },
  { key: 'c12', name: 'التهيئة الإرشادية والتكيف المدرسي', codes: ['A02', 'B01', 'K01', 'P01', 'E01'] },
  { key: 'c13', name: 'قياس رضا المستفيدين', codes: ['A15', 'A16'] },
  { key: 'c14', name: 'حماية {students} والوقاية من الإيذاء والتنمر', codes: ['A09', 'A23', 'B06', 'B11', 'C13'] },
];

export function calIndicatorsFor(program) {
  const res = [];
  for (const ci of CAL_INDICATORS) {
    if (ci.domains && (ci.domains.includes('*') || ci.domains.includes(program.domain))) res.push(ci.key);
    else if (ci.codes && program.code && ci.codes.includes(program.code)) res.push(ci.key);
    else if (ci.targets && ci.targets.includes(program.target)) res.push(ci.key);
  }
  return res;
}
