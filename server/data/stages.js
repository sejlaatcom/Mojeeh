// المراحل الدراسية وصياغة المصطلحات حسب نوع المدرسة
export const STAGES = {
  kg: { key: 'kg', name: 'رياض الأطفال', short: 'روضة', letter: 'k' },
  early: { key: 'early', name: 'الطفولة المبكرة', short: 'طفولة مبكرة', letter: 'e' },
  primary: { key: 'primary', name: 'الابتدائية', short: 'ابتدائي', letter: 'p' },
  middle: { key: 'middle', name: 'المتوسطة', short: 'متوسط', letter: 'm' },
  secondary: { key: 'secondary', name: 'الثانوية', short: 'ثانوي', letter: 's' },
};

export const STAGE_ORDER = ['kg', 'early', 'primary', 'middle', 'secondary'];

export const DOMAINS = {
  acad: { name: 'التوجيه التربوي والأكاديمي', color: '#7c3aed' },
  psy: { name: 'التوجيه النفسي', color: '#0891b2' },
  soc: { name: 'التوجيه الاجتماعي والأسري', color: '#2563eb' },
  prev: { name: 'التوجيه الوقائي', color: '#059669' },
  career: { name: 'التوجيه المهني', color: '#d97706' },
  behav: { name: 'تعزيز السلوك والقيم', color: '#ea580c' },
  serv: { name: 'الخدمات الإرشادية', color: '#0f766e' },
  admin: { name: 'التنظيم والمتابعة', color: '#475569' },
};

export const TARGETS = {
  st: '{students}',
  pa: 'أولياء الأمور',
  te: '{teachers}',
  all: 'المجتمع المدرسي',
};

/**
 * يعيد قاموس المصطلحات حسب جنس المدرسة ومراحلها.
 * gender: 'boys' | 'girls'
 */
export function terms(settings = {}) {
  const stages = settings.stages || [];
  const girls = settings.gender === 'girls';
  const onlyKg = stages.length === 1 && stages[0] === 'kg';
  const childhood = stages.length > 0 && stages.every((s) => s === 'kg' || s === 'early');
  const femaleStaff = girls || childhood;
  return {
    counselor: femaleStaff ? 'الموجهة الطلابية' : 'الموجه الطلابي',
    counselorShort: femaleStaff ? 'الموجهة' : 'الموجه',
    executed: femaleStaff ? 'نفّذت' : 'نفّذ',
    students: onlyKg ? 'الأطفال' : girls ? 'الطالبات' : childhood ? 'الطلبة' : 'الطلاب',
    student: onlyKg ? 'الطفل' : girls ? 'الطالبة' : 'الطالب',
    teachers: femaleStaff ? 'المعلمات' : 'المعلمين',
    teachersNom: femaleStaff ? 'المعلمات' : 'المعلمون',
    principal: onlyKg ? 'مديرة الروضة' : femaleStaff ? 'مديرة المدرسة' : 'مدير المدرسة',
    vice: femaleStaff ? 'وكيلة شؤون الطالبات' : 'وكيل شؤون الطلاب',
    supervisor: femaleStaff ? 'المشرفة التربوية' : 'المشرف التربوي',
    school: onlyKg ? 'الروضة' : 'المدرسة',
    activity: femaleStaff ? 'رائدة النشاط' : 'رائد النشاط',
    health: femaleStaff ? 'الموجهة الصحية' : 'الموجه الصحي',
    femaleStaff,
  };
}

export function applyTerms(text, t) {
  if (!text) return text;
  return String(text).replace(/\{(\w+)\}/g, (m, k) => (t[k] !== undefined ? t[k] : m));
}

// صفوف كل مرحلة (لصفحات الحضور والاستبانات)
export const CLASSES = {
  kg: ['المستوى الأول', 'المستوى الثاني', 'المستوى الثالث'],
  early: ['رياض الأطفال', 'الصف الأول', 'الصف الثاني', 'الصف الثالث'],
  primary: ['الأول الابتدائي', 'الثاني الابتدائي', 'الثالث الابتدائي', 'الرابع الابتدائي', 'الخامس الابتدائي', 'السادس الابتدائي'],
  middle: ['الأول المتوسط', 'الثاني المتوسط', 'الثالث المتوسط'],
  secondary: ['الأول الثانوي', 'الثاني الثانوي', 'الثالث الثانوي'],
};

export function classesFor(stages = []) {
  return STAGE_ORDER.filter((s) => stages.includes(s)).flatMap((s) => CLASSES[s]);
}

export const isKids = (stages = []) => stages.length > 0 && stages.every((s) => s === 'kg' || s === 'early');
