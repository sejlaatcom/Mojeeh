import { html, useStore } from '../lib.js';
import { StageFilter } from '../components.js';

const GROUPS = [
  { n: 'الخطة', items: [
    ['plan', 'الخطة كاملة', 'كل البرامج بأهدافها وتواريخها أسبوعًا بأسبوع'],
    ['plan-brief', 'الخطة مختصرة', 'جدول مختصر للبرامج حسب الأسابيع'],
  ] },
  { n: 'التنفيذ والتوثيق', items: [
    ['tracker', 'سجل متابعة التنفيذ', 'الحالة والتواريخ والمستفيدون والشواهد'],
    ['record', 'سجل البرامج الإرشادية', 'البرامج المنفذة بتقاريرها'],
    ['program-reports', 'تقارير تنفيذ البرامج بصورها', 'تقرير مستقل لكل برنامج منفذ'],
  ] },
  { n: 'المؤشرات والتقارير الدورية', items: [
    ['indicators', 'تقرير المؤشرات', 'المؤشرات الست والمتابعة الشهرية وتغطية مؤشرات التقويم'],
    ['semester', 'التقرير الفصلي', 'ملخص الإنجاز والمؤشرات والتوصيات'],
    ['surveys', 'تقرير نتائج الاستبانات', 'رضا الطلبة وأولياء الأمور وتقييم البرامج'],
    ['remedial', 'تقرير الخطة العلاجية', 'تحليل قائمة المشكلات والبرامج المقترحة'],
  ] },
  { n: 'المتابعة واللجنة', items: [
    ['weekly-all', 'المتابعة الأسبوعية (كل الأسابيع)', 'نماذج متابعة خطة العمل المحفوظة'],
    ['decision', 'قرار تشكيل اللجنة', 'نص القرار والأعضاء والمهام'],
    ['minutes', 'محاضر الاجتماعات', 'كل المحاضر مع متابعة التوصيات'],
  ] },
  { n: 'نماذج فارغة للطباعة', items: [
    ['blank-attendance', 'كشف حضور فارغ', 'بخانة توقيع'],
    ['blank-program', 'نموذج تقرير تنفيذ برنامج', 'للتعبئة اليدوية'],
    ['blank-weekly', 'نموذج المتابعة الأسبوعية', 'للتعبئة اليدوية'],
    ['blank-minutes', 'نموذج محضر اجتماع', 'للتعبئة اليدوية'],
  ] },
];

export function Reports() {
  const s = useStore();
  return html`
    <div class="page-head"><div><h1>التقارير PDF</h1><p class="muted">أفقية A4 بترويسة الوزارة في كل صفحة، بنص حاد قابل للبحث — من الكمبيوتر والجوال والآيباد</p></div><${StageFilter} /></div>
    <a class="card mb row" href="#/print/full" style="background:linear-gradient(120deg,var(--navy),var(--green));color:#fff">
      <span style="font-size:2rem">📘</span>
      <div class="grow"><b style="font-size:1.15rem">السجل الكامل في ملف واحد</b><div class="small" style="opacity:.85">غلاف وفهرس + الخطة + سجل المتابعة + التقارير + المؤشرات + اللجنة + المتابعة الأسبوعية</div></div>
      <span class="btn">فتح ←</span>
    </a>
    ${GROUPS.map((g) => html`<h3 class="mt">${g.n}</h3><div class="grid g3">
      ${g.items.map(([k, n, d]) => html`<a class="card flat row nw" href=${`#/print/${k}`}><span style="font-size:1.4rem">📄</span><div><b>${n}</b><div class="small muted">${d}</div></div></a>`)}
    </div>`)}
    <p class="small muted mt">للحفظ PDF: افتح التقرير ثم اضغط «طباعة / حفظ PDF» واختر «حفظ كـ PDF». على الآيفون: مشاركة ← طباعة ← تكبير المعاينة ← مشاركة ← حفظ في الملفات.</p>`;
}
