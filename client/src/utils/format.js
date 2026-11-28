const inr = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  maximumFractionDigits: 0,
});

export const FALLBACK_IMAGE =
  'https://images.unsplash.com/photo-1519741497674-611481863552?auto=format&fit=crop&w=600&q=80';

export function rupees(paise) {
  if (paise === undefined || paise === null || Number.isNaN(Number(paise))) return '₹0';
  return inr.format(Number(paise) / 100);
}

export function toPaise(value) {
  const number = Number(value);
  return Number.isFinite(number) ? Math.round(number * 100) : 0;
}

export function imageOf(item) {
  const first = item?.images?.[0];
  if (typeof first === 'string') return first;
  return first?.url || item?.image || FALLBACK_IMAGE;
}

export function isoDay(date) {
  return new Date(date).toISOString().slice(0, 10);
}

export function daysFromToday(offset) {
  return isoDay(Date.now() + offset * 86400000);
}

export function shortDate(value) {
  if (!value) return '';
  return new Date(value).toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'Asia/Kolkata',
  });
}

export function dateRange(start, end) {
  if (!start) return '';
  const a = shortDate(start);
  const b = shortDate(end);
  return a === b || !end ? a : `${a} to ${b}`;
}

export function statusLabel(status) {
  return String(status || '').replaceAll('_', ' ');
}

export function itemsTitle(booking) {
  return booking?.items?.map((i) => `${i.titleSnapshot}${i.qty > 1 ? ` x${i.qty}` : ''}`).join(', ') || 'Booking';
}

export function nameOf(value) {
  if (!value) return '';
  return typeof value === 'string' ? value : value.name || value.businessName || '';
}
