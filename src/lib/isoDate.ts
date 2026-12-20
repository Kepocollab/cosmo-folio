const ISO_DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const HHMM_RE = /^(\d{1,2}):(\d{2})(?::\d{2})?$/;

export const pad2 = (n: number): string => String(n).padStart(2, "0");

export function formatIsoDate(date: Date): string {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

export function todayIso(refDate: Date = new Date()): string {
  return formatIsoDate(refDate);
}

export function parseIsoDate(dateStr: string): Date | null {
  const m = ISO_DATE_RE.exec(dateStr);
  if (!m) return null;
  const year = Number(m[1]);
  const month = Number(m[2]);
  const day = Number(m[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  const dt = new Date(year, month - 1, day);
  return dt.getFullYear() === year && dt.getMonth() === month - 1 && dt.getDate() === day
    ? dt
    : null;
}

export function isValidIsoDate(value: unknown): value is string {
  return typeof value === "string" && parseIsoDate(value) !== null;
}

export function formatIsoCompact(input: Date | string): string {
  const dt = typeof input === "string" ? parseIsoDate(input) : input;
  if (!dt || Number.isNaN(dt.getTime())) return "";
  return `${dt.getFullYear()}${pad2(dt.getMonth() + 1)}${pad2(dt.getDate())}`;
}

export function shiftIsoDate(dateStr: string, deltaDays: number): string | null {
  const dt = parseIsoDate(dateStr);
  if (!dt || !Number.isFinite(deltaDays)) return null;
  dt.setDate(dt.getDate() + Math.trunc(deltaDays));
  return formatIsoDate(dt);
}

export function diffIsoDays(fromDate: string, toDate: string): number | null {
  const a = parseIsoDate(fromDate);
  const b = parseIsoDate(toDate);
  if (!a || !b) return null;
  const utcA = Date.UTC(a.getFullYear(), a.getMonth(), a.getDate());
  const utcB = Date.UTC(b.getFullYear(), b.getMonth(), b.getDate());
  return Math.round((utcB - utcA) / 86_400_000);
}

function resolveBaseDate(refIso?: string): Date {
  if (!refIso) return new Date();
  const ymd = parseIsoDate(refIso.slice(0, 10));
  if (ymd) return ymd;
  const ms = Date.parse(refIso);
  return Number.isNaN(ms) ? new Date() : new Date(ms);
}

export function offsetDateIso(deltaDays: number, refIso?: string): string {
  const base = resolveBaseDate(refIso);
  const target = new Date(base.getFullYear(), base.getMonth(), base.getDate() + deltaDays);
  return formatIsoDate(target);
}

export function nextBusinessDayIso(minDeltaDays: number, refIso?: string): string {
  const base = resolveBaseDate(refIso);
  const target = new Date(base.getFullYear(), base.getMonth(), base.getDate() + minDeltaDays);
  while (target.getDay() === 0 || target.getDay() === 6) {
    target.setDate(target.getDate() + 1);
  }
  return formatIsoDate(target);
}

export function formatShortDate(dateIso: string): string {
  const dt = parseIsoDate(dateIso);
  if (!dt) return dateIso;
  return dt.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });
}

export function formatWeekdayShort(dateIso: string): string {
  const dt = parseIsoDate(dateIso);
  if (!dt) return "";
  return dt.toLocaleDateString("en-US", { weekday: "short" });
}

export function formatTimeClean(input: string): string {
  const trimmed = input.trim();
  if (!trimmed) return "";
  const hm = HHMM_RE.exec(trimmed);
  if (hm) {
    const h = Number(hm[1]);
    const min = Number(hm[2]);
    if (h >= 0 && h <= 23 && min >= 0 && min <= 59) return `${pad2(h)}:${pad2(min)}`;
    return "";
  }
  const ms = Date.parse(trimmed);
  if (Number.isNaN(ms)) return "";
  const dt = new Date(ms);
  return `${pad2(dt.getHours())}:${pad2(dt.getMinutes())}`;
}
