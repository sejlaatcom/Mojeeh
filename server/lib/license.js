// التحقق من رقم الطلب وإصدار الترخيص (سنة من تاريخ الشراء)
import { db } from '../db.js';

const YEAR = 365 * 864e5;

export const normalizeOrder = (s) =>
  String(s || '')
    .replace(/[٠-٩]/g, (d) => '٠١٢٣٤٥٦٧٨٩'.indexOf(d))
    .replace(/[۰-۹]/g, (d) => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d))
    .replace(/[^0-9A-Za-z]/g, '')
    .slice(0, 40);

export function addLicense(orderNo, { days = 365, from = new Date(), source = 'manual', note = null } = {}) {
  const expires = new Date(new Date(from).getTime() + days * 864e5).toISOString();
  db.prepare(`INSERT INTO licenses (order_no, status, expires_at, source, note) VALUES (?,?,?,?,?)
    ON CONFLICT(order_no) DO UPDATE SET status='active', expires_at=excluded.expires_at, source=excluded.source`)
    .run(orderNo, 'active', expires, source, note);
  return db.prepare('SELECT * FROM licenses WHERE order_no=?').get(orderNo);
}

/** التحقق من الطلب عبر واجهة سلة البرمجية (عند ضبط SALLA_ACCESS_TOKEN) */
async function verifyWithSalla(orderNo) {
  const tokenStr = process.env.SALLA_ACCESS_TOKEN;
  if (!tokenStr) return null;
  const okStatuses = (process.env.SALLA_OK_STATUSES || 'completed,delivered').split(',').map((s) => s.trim());
  const productIds = (process.env.SALLA_PRODUCT_IDS || '').split(',').map((s) => s.trim()).filter(Boolean);
  const headers = { Authorization: `Bearer ${tokenStr}`, Accept: 'application/json' };
  const base = 'https://api.salla.dev/admin/v2';
  const res = await fetch(`${base}/orders?reference_id=${encodeURIComponent(orderNo)}`, { headers });
  if (!res.ok) throw new Error('salla_unavailable');
  const body = await res.json();
  const order = (body.data || []).find((o) => String(o.reference_id) === orderNo);
  if (!order) return { ok: false, reason: 'not_found' };
  const slug = order.status?.slug || order.status?.customized?.slug || '';
  if (!okStatuses.includes(slug)) return { ok: false, reason: 'not_completed' };
  if (productIds.length) {
    const det = await fetch(`${base}/orders/${order.id}`, { headers }).then((r) => r.json()).catch(() => null);
    const items = det?.data?.items || [];
    const has = items.some((it) => productIds.includes(String(it.product?.id ?? it.product_id ?? '')));
    if (!has) return { ok: false, reason: 'wrong_product' };
  }
  const date = order.date?.date ? new Date(order.date.date.replace(' ', 'T')) : new Date();
  return { ok: true, date };
}

const MSG = {
  not_found: 'رقم الطلب غير موجود. تأكد من نسخه كما في رسالة تأكيد الطلب.',
  not_completed: 'يعمل الدخول برقم الطلب بعد اكتمال الطلب في المتجر. حاول لاحقًا.',
  wrong_product: 'هذا الطلب لا يتضمن أداة خطة التوجيه الطلابي.',
  expired: 'انتهت صلاحية الترخيص (سنة من تاريخ الشراء). جدّد اشتراكك لتكمل على خطتك وتقاريرك.',
  revoked: 'تم إيقاف هذا الترخيص. تواصل مع الدعم الفني.',
  invalid: 'رقم الطلب غير صحيح.',
  salla_unavailable: 'تعذر التحقق من الطلب حاليًا. حاول بعد قليل.',
};

export async function checkOrder(raw) {
  const orderNo = normalizeOrder(raw);
  if (orderNo.length < 3) return { ok: false, message: MSG.invalid };
  let lic = db.prepare('SELECT * FROM licenses WHERE order_no=?').get(orderNo);
  if (!lic) {
    const demo = (process.env.DEMO_ORDERS ?? (process.env.NODE_ENV === 'production' ? '' : '123456789'))
      .split(',').map((s) => s.trim()).filter(Boolean);
    if (demo.includes(orderNo)) {
      lic = addLicense(orderNo, { source: 'demo' });
    } else {
      try {
        const r = await verifyWithSalla(orderNo);
        if (r === null) return { ok: false, message: MSG.not_found };
        if (!r.ok) return { ok: false, message: MSG[r.reason] };
        if (Date.now() - r.date.getTime() > YEAR) return { ok: false, message: MSG.expired };
        lic = addLicense(orderNo, { from: r.date, source: 'salla' });
      } catch (e) {
        return { ok: false, message: MSG.salla_unavailable };
      }
    }
  }
  if (lic.status === 'revoked') return { ok: false, message: MSG.revoked };
  if (new Date(lic.expires_at) < new Date()) return { ok: false, message: MSG.expired };
  return { ok: true, orderNo, license: lic };
}
