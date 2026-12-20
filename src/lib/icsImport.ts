import type { CalendarCategory, CalendarColor, CalendarEvent } from "../types";
import { CATEGORY_COLOR_MAP, VALID_CATEGORIES } from "./categoryColors";
import { diffIsoDays, formatIsoDate, isValidIsoDate, pad2, parseIsoDate, shiftIsoDate } from "./isoDate";

export interface IcsImportReport {
  events: CalendarEvent[];
  cancelledIds: string[];
  recurringExpandedCount: number;
  skippedCount: number;
  timezoneWarnings: number;
}

interface ParsedDt { date: string; time?: string; isAllDay: boolean; }
interface RawField { params: string; value: string; }

const VALID_COLORS = new Set<CalendarColor>(["blue", "green", "amber", "red", "violet", "ink"]);
const WEEKDAY_MAP: Readonly<Record<string, number>> = { SU: 0, MO: 1, TU: 2, WE: 3, TH: 4, FR: 5, SA: 6 };
const MAX_RRULE_OCCURRENCES = 52;
const MAX_RRULE_DAYS = 365;
const TZID_PARAM_RE = /(?:^|;)TZID=(?:"([^"]+)"|([^;]+))/i;

function unescapeIcsText(value: string): string {
  let out = "";
  for (let i = 0; i < value.length; i += 1) {
    if (value[i] === "\\" && i + 1 < value.length) {
      const next = value[i + 1];
      out += next === "n" || next === "N" ? "\n" : next;
      i += 1;
    } else out += value[i];
  }
  return out;
}

function fnv1aHex(input: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i += 1) { hash ^= input.charCodeAt(i); hash = Math.imul(hash, 0x01000193); }
  return (hash >>> 0).toString(16).padStart(8, "0");
}

function sanitizeUid(rawUid: string | undefined, fallbackIdx: number): string {
  const cleaned = rawUid?.replace(/@cosmofolio\.local$/i, "").trim() ?? "";
  if (!cleaned) return `ics-import-${Date.now()}-${fallbackIdx}`;
  const safe = cleaned.replace(/[^a-zA-Z0-9_-]/g, "-");
  return cleaned.length > 64 ? `${safe.slice(0, 55)}-${fnv1aHex(cleaned)}` : safe;
}

function tzWallToUtc(y: number, mo: number, d: number, h: number, mi: number, s: number, tzid: string): Date | null {
  try {
    const fmt = new Intl.DateTimeFormat("en-US", {
      timeZone: tzid, year: "numeric", month: "2-digit", day: "2-digit",
      hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23",
    });
    const offsetAt = (utcMs: number): number => {
      const n: Record<string, number> = {};
      for (const p of fmt.formatToParts(new Date(utcMs))) if (p.type !== "literal") n[p.type] = Number(p.value);
      return Date.UTC(n.year, n.month - 1, n.day, n.hour === 24 ? 0 : n.hour, n.minute, n.second) - utcMs;
    };
    const wallUtc = Date.UTC(y, mo - 1, d, h, mi, s);
    return new Date(wallUtc - offsetAt(wallUtc - offsetAt(wallUtc)));
  } catch { return null; }
}

function parseIcsDateValue(rawValue: string, params: string, onTzWarning: () => void): ParsedDt | null {
  const value = rawValue.trim();
  if (/^\d{8}$/.test(value) || (/VALUE=DATE\b/i.test(params) && /^\d{8}/.test(value))) {
    const iso = `${value.slice(0, 4)}-${value.slice(4, 6)}-${value.slice(6, 8)}`;
    return isValidIsoDate(iso) ? { date: iso, isAllDay: true } : null;
  }
  const m = /^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})?(Z)?$/i.exec(value);
  if (!m) return null;
  const [y, mo, d, h, mi, s] = [Number(m[1]), Number(m[2]), Number(m[3]), Number(m[4]), Number(m[5]), m[6] ? Number(m[6]) : 0];
  const iso = `${String(y).padStart(4, "0")}-${pad2(mo)}-${pad2(d)}`;
  if (!isValidIsoDate(iso) || h > 23 || mi > 59 || s > 59) return null;
  if (m[7]) {
    const utc = new Date(Date.UTC(y, mo - 1, d, h, mi, s));
    if (Number.isNaN(utc.getTime()) || utc.getUTCFullYear() !== y || utc.getUTCMonth() !== mo - 1 || utc.getUTCDate() !== d) return null;
    return { date: formatIsoDate(utc), time: `${pad2(utc.getHours())}:${pad2(utc.getMinutes())}`, isAllDay: false };
  }
  const tzid = (TZID_PARAM_RE.exec(params)?.[1] ?? TZID_PARAM_RE.exec(params)?.[2] ?? "").trim();
  if (tzid) {
    const converted = tzWallToUtc(y, mo, d, h, mi, s, tzid);
    if (converted && !Number.isNaN(converted.getTime())) return { date: formatIsoDate(converted), time: `${pad2(converted.getHours())}:${pad2(converted.getMinutes())}`, isAllDay: false };
    onTzWarning();
  }
  return { date: iso, time: `${pad2(h)}:${pad2(mi)}`, isAllDay: false };
}

function parseIcsDurationSeconds(raw: string): number | null {
  const m = /^\+?P(?:(\d+)W|(?:(\d+)D)?(?:T(?=\d)(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?)$/i.exec(raw.trim());
  if (!m || (!m[1] && !m[2] && !m[3] && !m[4] && !m[5])) return null;
  const total = Number(m[1] ?? 0) * 604800 + Number(m[2] ?? 0) * 86400 + Number(m[3] ?? 0) * 3600 + Number(m[4] ?? 0) * 60 + Number(m[5] ?? 0);
  return Number.isSafeInteger(total) && total > 0 ? total : null;
}

function addDurationToTimed(start: ParsedDt, durationSec: number): ParsedDt | null {
  const base = parseIsoDate(start.date);
  const tm = start.time ? /^(\d{2}):(\d{2})$/.exec(start.time) : null;
  if (!base || !tm) return null;
  base.setDate(base.getDate() + Math.floor(durationSec / 86400));
  const rem = durationSec % 86400;
  base.setHours(Number(tm[1]) + Math.floor(rem / 3600), Number(tm[2]) + Math.floor((rem % 3600) / 60), rem % 60, 0);
  return Number.isNaN(base.getTime()) || base.getFullYear() > 9999
    ? null
    : { date: formatIsoDate(base), time: `${pad2(base.getHours())}:${pad2(base.getMinutes())}`, isAllDay: false };
}

function expandRruleDates(startIso: string, rruleRaw: string | undefined): string[] {
  const startDate = rruleRaw ? parseIsoDate(startIso) : null;
  if (!rruleRaw || !startDate) return [startIso];
  const parts: Record<string, string> = {};
  for (const seg of rruleRaw.split(";")) {
    const eq = seg.indexOf("=");
    if (eq > 0) parts[seg.slice(0, eq).trim().toUpperCase()] = seg.slice(eq + 1).trim().toUpperCase();
  }
  const freq = parts.FREQ;
  if (freq !== "DAILY" && freq !== "WEEKLY" && freq !== "MONTHLY") return [startIso];
  const intervalRaw = parts.INTERVAL ? Number.parseInt(parts.INTERVAL, 10) : 1;
  const interval = Number.isFinite(intervalRaw) && intervalRaw >= 1 ? intervalRaw : 1;
  const countRaw = parts.COUNT ? Number.parseInt(parts.COUNT, 10) : MAX_RRULE_OCCURRENCES;
  const maxCount = Math.min(MAX_RRULE_OCCURRENCES, Number.isFinite(countRaw) && countRaw >= 1 ? countRaw : 1);
  const windowCap = shiftIsoDate(startIso, MAX_RRULE_DAYS) ?? startIso;
  const untilIso = parts.UNTIL ? parseIcsDateValue(parts.UNTIL, "", () => {})?.date ?? null : null;
  const endCap = untilIso && untilIso < windowCap ? untilIso : windowCap;
  const out: string[] = [];

  if (freq === "DAILY") {
    for (let cur: string | null = startIso; cur && out.length < maxCount && cur <= endCap; cur = shiftIsoDate(cur, interval)) out.push(cur);
  } else if (freq === "WEEKLY") {
    const tokens = parts.BYDAY ? parts.BYDAY.split(",").map((t) => t.replace(/^[+-]?\d+/, "").trim()) : [];
    const targetDays = new Set<number>(tokens.map((t) => WEEKDAY_MAP[t]).filter((n): n is number => n !== undefined));
    if (targetDays.size === 0) targetDays.add(startDate.getDay());
    const ordered = Array.from(targetDays).sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7));
    const weekStart = shiftIsoDate(startIso, -((startDate.getDay() + 6) % 7));
    if (!weekStart) return [startIso];
    for (let w = 0; out.length < maxCount && w <= MAX_RRULE_DAYS; w += interval) {
      const monday = shiftIsoDate(weekStart, w * 7);
      if (!monday || monday > endCap) break;
      for (const dow of ordered) {
        const candidate = shiftIsoDate(monday, (dow + 6) % 7);
        if (!candidate || candidate < startIso) continue;
        if (candidate > endCap || out.length >= maxCount) break;
        out.push(candidate);
      }
    }
  } else {
    const [sy, sm, td] = [startDate.getFullYear(), startDate.getMonth(), startDate.getDate()];
    for (let mOff = 0; out.length < maxCount && mOff <= 24; mOff += interval) {
      const total = sy * 12 + sm + mOff;
      const iso = `${String(Math.floor(total / 12)).padStart(4, "0")}-${pad2((total % 12) + 1)}-${pad2(td)}`;
      if (!isValidIsoDate(iso)) continue;
      if (iso > endCap) break;
      out.push(iso);
    }
  }
  return out.length > 0 ? out : [startIso];
}

function mapCategories(values: ReadonlyArray<string>): CalendarCategory {
  for (const line of values) for (const raw of line.split(",")) {
    const token = raw.trim().toLowerCase() as CalendarCategory;
    if (VALID_CATEGORIES.has(token)) return token;
  }
  return "personal";
}

function splitIcsPropertyLine(line: string): { key: string; params: string; value: string } | null {
  let inQuotes = false;
  let semiIdx = -1;
  let colonIdx = -1;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (ch === '"') inQuotes = !inQuotes;
    else if (!inQuotes) {
      if (ch === ";" && semiIdx === -1) semiIdx = i;
      else if (ch === ":") { colonIdx = i; break; }
    }
  }
  if (colonIdx <= 0) return null;
  const key = line.slice(0, semiIdx === -1 ? colonIdx : semiIdx).trim().toUpperCase();
  return key ? { key, params: semiIdx === -1 ? "" : line.slice(semiIdx + 1, colonIdx), value: line.slice(colonIdx + 1) } : null;
}

function finalizeEventBlock(fields: Record<string, RawField>, categoryLines: string[], report: IcsImportReport): void {
  const rawStatus = fields.STATUS?.value.trim().toUpperCase();
  if (rawStatus === "CANCELLED") {
    if (fields.UID?.value.trim()) report.cancelledIds.push(sanitizeUid(fields.UID.value, report.cancelledIds.length));
    return;
  }
  const warnTz = () => { report.timezoneWarnings += 1; };
  const start = fields.DTSTART ? parseIcsDateValue(fields.DTSTART.value, fields.DTSTART.params, warnTz) : null;
  if (!start) { report.skippedCount += 1; return; }
  const durSec = !fields.DTEND && fields.DURATION ? parseIcsDurationSeconds(fields.DURATION.value) : null;
  const end = fields.DTEND
    ? parseIcsDateValue(fields.DTEND.value, fields.DTEND.params, warnTz)
    : !start.isAllDay && durSec !== null ? addDurationToTimed(start, durSec) : null;
  const category = mapCategories(categoryLines);
  const rawColor = fields["X-FOLIO-COLOR"]?.value.trim().toLowerCase() as CalendarColor | undefined;
  const color: CalendarColor = rawColor && VALID_COLORS.has(rawColor) ? rawColor : CATEGORY_COLOR_MAP[category];
  const isDone = fields["X-FOLIO-DONE"]?.value.trim().toUpperCase() === "TRUE" || rawStatus === "COMPLETED";
  const status: CalendarEvent["status"] = rawStatus === "TENTATIVE" ? "provisional" : isDone ? "done" : "confirmed";
  const base: CalendarEvent = {
    id: sanitizeUid(fields.UID?.value, report.events.length),
    title: (fields.SUMMARY ? unescapeIcsText(fields.SUMMARY.value).trim() : "") || "Untitled event",
    date: start.date, category, color, status,
  };
  if (start.isAllDay) {
    const daySpan = durSec !== null ? Math.floor(durSec / 86400) : 0;
    const incEnd = end?.isAllDay ? shiftIsoDate(end.date, -1) : daySpan >= 2 && daySpan <= 365000 ? shiftIsoDate(start.date, daySpan - 1) : null;
    if (incEnd && incEnd > start.date) base.endDate = incEnd;
  } else {
    base.startTime = start.time;
    if (end && !end.isAllDay && (end.date > start.date || (end.date === start.date && Boolean(end.time && start.time && end.time > start.time)))) {
      base.endTime = end.time;
      if (end.date > start.date) base.endDate = end.date;
    }
  }
  const location = fields.LOCATION ? unescapeIcsText(fields.LOCATION.value).trim() : "";
  const notes = fields.DESCRIPTION ? unescapeIcsText(fields.DESCRIPTION.value).trim() : "";
  if (location) base.location = location; if (notes) base.notes = notes;
  const occDates = expandRruleDates(start.date, fields.RRULE?.value);
  const spanDays = base.endDate ? diffIsoDays(start.date, base.endDate) ?? 0 : 0;
  occDates.forEach((occDate, idx) => {
    const occEnd = spanDays > 0 ? shiftIsoDate(occDate, spanDays) ?? undefined : undefined;
    report.events.push(idx === 0 ? base : { ...base, id: `${base.id}-r${idx}`, date: occDate, ...(occEnd ? { endDate: occEnd } : {}) });
  });
  if (occDates.length > 1) report.recurringExpandedCount += occDates.length - 1;
}
export function parseIcsWithReport(icsText: string): IcsImportReport {
  const report: IcsImportReport = { events: [], cancelledIds: [], recurringExpandedCount: 0, skippedCount: 0, timezoneWarnings: 0 };
  if (!icsText || typeof icsText !== "string") return report;
  let inEvent = false; let subDepth = 0; let fields: Record<string, RawField> = {}; let categoryLines: string[] = [];
  for (const line of icsText.replace(/\r?\n[ \t]/g, "").split(/\r?\n/)) {
    const upper = line.trim().toUpperCase();
    if (!upper) continue;
    if (upper === "BEGIN:VEVENT") { inEvent = true; subDepth = 0; fields = {}; categoryLines = []; continue; }
    if (upper === "END:VEVENT") { if (inEvent) finalizeEventBlock(fields, categoryLines, report); inEvent = false; subDepth = 0; fields = {}; categoryLines = []; continue; }
    if (!inEvent) continue;
    if (upper.startsWith("BEGIN:")) { subDepth += 1; continue; }
    if (subDepth > 0) { if (upper.startsWith("END:")) subDepth -= 1; continue; }
    const parsedLine = splitIcsPropertyLine(line);
    if (!parsedLine) continue;
    if (parsedLine.key === "CATEGORIES") categoryLines.push(parsedLine.value);
    fields[parsedLine.key] = { params: parsedLine.params, value: parsedLine.value };
  }
  return report;
}
export function parseIcsToEvents(icsText: string): CalendarEvent[] { return parseIcsWithReport(icsText).events; }
