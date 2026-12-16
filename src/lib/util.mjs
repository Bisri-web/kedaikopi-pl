const WIB_OFFSET_MS = 7 * 60 * 60 * 1000;

/** Tanggal hari ini menurut zona waktu Asia/Jakarta (WIB), format YYYY-MM-DD. */
export function todayKey(date = new Date()) {
  return new Date(date.getTime() + WIB_OFFSET_MS).toISOString().slice(0, 10);
}

/** Mengubah timestamp ISO menjadi tanggal WIB YYYY-MM-DD. */
export function dateKeyOf(isoString) {
  const t = Date.parse(isoString);
  if (Number.isNaN(t)) return '';
  return new Date(t + WIB_OFFSET_MS).toISOString().slice(0, 10);
}

export function compactDate(dateKey) {
  return String(dateKey).replaceAll('-', '');
}

export function isValidDateKey(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const d = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value;
}

export function isoNow() {
  return new Date().toISOString();
}

export function shiftDateKey(offsetDays, base = new Date()) {
  const d = new Date(base.getTime() + offsetDays * 86400000);
  return todayKey(d);
}

export function isNonEmptyString(v) {
  return typeof v === 'string' && v.trim().length > 0;
}

export function isValidPhone(v) {
  return typeof v === 'string' && /^[0-9+\-\s]{8,20}$/.test(v.trim());
}

export function toInt(v) {
  if (typeof v === 'number' && Number.isInteger(v)) return v;
  if (typeof v === 'string' && /^-?\d+$/.test(v.trim())) return Number.parseInt(v, 10);
  return NaN;
}

export function round2(v) {
  return Math.round(v * 100) / 100;
}
