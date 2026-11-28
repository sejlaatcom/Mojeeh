import { h, render } from 'preact';
import { useState, useEffect, useMemo, useRef, useCallback } from 'preact/hooks';
import htm from 'htm';

export const html = htm.bind(h);
export { h, render, useState, useEffect, useMemo, useRef, useCallback };

// ---------- الحالة العامة ----------
const listeners = new Set();
export const store = {
  me: null,
  sem: +(safeGet('sem') || 1),
  stageFilter: '',
  programs: { 1: null, 2: null },
  calendar: { 1: null, 2: null },
};
export function setStore(patch) {
  Object.assign(store, patch);
  listeners.forEach((l) => l());
}
export function useStore() {
  const [, set] = useState(0);
  useEffect(() => {
    const l = () => set((x) => x + 1);
    listeners.add(l);
    return () => listeners.delete(l);
  }, []);
  return store;
}

export function safeGet(k) { try { return localStorage.getItem(k); } catch { return null; } }
export function safeSet(k, v) { try { localStorage.setItem(k, v); } catch {} }

// ---------- الاتصال بالخادم ----------
export const viewToken = (location.pathname.match(/^\/v\/([\w-]+)/) || [])[1] || null;

export async function api(url, opts = {}) {
  const headers = { ...(opts.headers || {}) };
  if (viewToken) headers['X-View-Token'] = viewToken;
  let body = opts.body;
  if (body && !(body instanceof FormData)) {
    headers['Content-Type'] = 'application/json';
    body = JSON.stringify(body);
  }
  const res = await fetch(url, { method: opts.method || 'GET', headers, body, credentials: 'same-origin' });
  const data = res.headers.get('content-type')?.includes('json') ? await res.json() : null;
  if (!res.ok) {
    const err = new Error(data?.error || 'تعذر الاتصال');
    err.status = res.status;
    throw err;
  }
  return data;
}

export async function loadPrograms(sem = store.sem, force = false) {
  if (!force && store.programs[sem]) return store.programs[sem];
  const list = await api(`/api/programs?semester=${sem}`);
  setStore({ programs: { ...store.programs, [sem]: list } });
  return list;
}
export async function loadCalendar(sem = store.sem) {
  if (store.calendar[sem]) return store.calendar[sem];
  const weeks = await api(`/api/calendar/${sem}`);
  setStore({ calendar: { ...store.calendar, [sem]: weeks } });
  return weeks;
}
export function invalidate(sem = store.sem) {
  setStore({ programs: { ...store.programs, [sem]: null } });
}

// ---------- تنبيهات ----------
export function toast(msg, type = 'ok') {
  const el = document.createElement('div');
  el.className = `toast toast-${type}`;
  el.textContent = msg;
  document.body.appendChild(el);
  requestAnimationFrame(() => el.classList.add('show'));
  setTimeout(() => { el.classList.remove('show'); setTimeout(() => el.remove(), 300); }, 2800);
}

// ---------- التاريخ الهجري ----------
const hijriFmt = new Intl.DateTimeFormat('ar-SA-u-ca-islamic-umalqura', { day: 'numeric', month: 'numeric', year: 'numeric' });
const hijriLong = new Intl.DateTimeFormat('ar-SA-u-ca-islamic-umalqura', { day: 'numeric', month: 'long', year: 'numeric' });
const hijriMonth = new Intl.DateTimeFormat('ar-SA-u-ca-islamic-umalqura', { month: 'long' });
const weekdayFmt = new Intl.DateTimeFormat('ar-SA', { weekday: 'long' });
const gregFmt = new Intl.DateTimeFormat('ar-SA-u-ca-gregory', { day: 'numeric', month: 'numeric', year: 'numeric' });
const toDate = (iso) => new Date(iso + 'T12:00:00');
const parts = (fmt, d) => Object.fromEntries(fmt.formatToParts(d).map((p) => [p.type, p.value]));

export function hijri(iso, { year = true } = {}) {
  if (!iso) return '—';
  const p = parts(hijriFmt, toDate(iso));
  return year ? `${p.day}/${p.month}/${p.year}هـ` : `${p.day}/${p.month}`;
}
export const hijriText = (iso) => (iso ? hijriLong.format(toDate(iso)).replace(/\s?هـ$/, 'هـ') : '—');
export const hijriMonthName = (iso) => hijriMonth.format(toDate(iso));
export const weekday = (iso) => (iso ? weekdayFmt.format(toDate(iso)) : '');
export const greg = (iso) => (iso ? gregFmt.format(toDate(iso)) : '');
export const todayISO = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
export const addDays = (iso, n) => {
  const d = toDate(iso);
  d.setDate(d.getDate() + n);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
export const ar = (n) => (n === null || n === undefined || n === '' ? '—' : Number(n).toLocaleString('ar-SA'));
export const pct = (n) => (n === null || n === undefined || isNaN(n) ? '—' : `${ar(Math.round(n))}٪`);

export const ORDINALS = ['', 'الأول', 'الثاني', 'الثالث', 'الرابع', 'الخامس', 'السادس', 'السابع', 'الثامن', 'التاسع', 'العاشر',
  'الحادي عشر', 'الثاني عشر', 'الثالث عشر', 'الرابع عشر', 'الخامس عشر', 'السادس عشر', 'السابع عشر', 'الثامن عشر',
  'التاسع عشر', 'العشرون', 'الحادي والعشرون', 'الثاني والعشرون'];
export const weekName = (n) => `الأسبوع ${ORDINALS[n] || ar(n)}`;
export const semName = (s) => (s === 2 ? 'الفصل الدراسي الثاني' : 'الفصل الدراسي الأول');

// ---------- المصطلحات ----------
export function T(text) {
  const t = store.me?.terms || {};
  return String(text ?? '').replace(/\{(\w+)\}/g, (m, k) => (t[k] !== undefined ? t[k] : m));
}

// ---------- التوجيه ----------
export function useRoute() {
  const [hash, setHash] = useState(location.hash || '#/');
  useEffect(() => {
    const on = () => { setHash(location.hash || '#/'); window.scrollTo(0, 0); };
    addEventListener('hashchange', on);
    return () => removeEventListener('hashchange', on);
  }, []);
  const [path, query] = hash.slice(1).split('?');
  return { parts: path.split('/').filter(Boolean), query: new URLSearchParams(query || '') };
}
export const go = (h) => { location.hash = h; };

// ---------- ضغط الصور قبل الرفع ----------
export async function compressImage(file, max = 1600, quality = 0.82) {
  try {
    const bmp = await createImageBitmap(file);
    const s = Math.min(1, max / Math.max(bmp.width, bmp.height));
    const c = document.createElement('canvas');
    c.width = Math.round(bmp.width * s);
    c.height = Math.round(bmp.height * s);
    c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
    const blob = await new Promise((r) => c.toBlob(r, 'image/jpeg', quality));
    return new File([blob], 'photo.jpg', { type: 'image/jpeg' });
  } catch {
    return file;
  }
}

export function copyText(text) {
  if (navigator.clipboard?.writeText) return navigator.clipboard.writeText(text).then(() => toast('تم النسخ'));
  const ta = document.createElement('textarea');
  ta.value = text;
  document.body.appendChild(ta);
  ta.select();
  document.execCommand('copy');
  ta.remove();
  toast('تم النسخ');
}

export const origin = () => location.origin;
