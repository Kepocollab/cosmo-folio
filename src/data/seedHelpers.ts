import { formatIsoDate, formatShortDate, nextBusinessDayIso, offsetDateIso } from "../lib/isoDate";

/** Return the academic term label derived from `refDate`'s calendar month. */
export function getDynamicTermLabel(refDate: Date = new Date()): string {
  const month = refDate.getMonth();
  if (month <= 1 || month === 11) return "Winter Term";
  if (month <= 4) return "Spring Term";
  if (month <= 7) return "Summer Term";
  return "Fall Term";
}

function isSeedHoliday(isoDate: string): boolean {
  return isoDate.endsWith("-12-25") || isoDate.endsWith("-01-01");
}

function toRefIso(ref?: Date | string): string | undefined {
  if (!ref) return undefined;
  return typeof ref === "string" ? ref : formatIsoDate(ref);
}

/** Return the first Mon–Fri date >= `minDaysAhead` days from `ref`, skipping Dec 25 and Jan 1. */
export function seedBusinessDate(minDaysAhead: number, ref?: Date | string): string {
  let candidate = nextBusinessDayIso(minDaysAhead, toRefIso(ref));
  while (isSeedHoliday(candidate)) {
    candidate = nextBusinessDayIso(1, candidate);
  }
  return candidate;
}

/** Return the first date >= `minDaysAhead` days from `ref` on `targetDay` (0=Sun..6=Sat), skipping Dec 25 and Jan 1. */
export function seedWeekdayDate(minDaysAhead: number, targetDay: number, ref?: Date | string): string {
  const startIso = offsetDateIso(minDaysAhead, toRefIso(ref));
  const [y, m, d] = startIso.split("-").map(Number);
  const target = new Date(y, m - 1, d);
  const delta = (targetDay - target.getDay() + 7) % 7;
  target.setDate(target.getDate() + delta);
  let iso = formatIsoDate(target);
  while (isSeedHoliday(iso)) {
    target.setDate(target.getDate() + 7);
    iso = formatIsoDate(target);
  }
  return iso;
}

/** Format a local `YYYY-MM-DD` seed date for human-readable copy (e.g. "Mon, Jan 4"). */
export function formatSeedDate(isoDate: string): string {
  return formatShortDate(isoDate);
}
