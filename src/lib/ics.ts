import type { CalendarCategory, CalendarColor, CalendarEvent } from "../types";

const CATEGORY_COLOR_MAP: Record<CalendarCategory, CalendarColor> = {
  course: "blue", exam: "red", deadline: "amber", club: "violet", community: "green", personal: "ink",
};
const VALID_CATEGORIES = new Set<CalendarCategory>(["course", "exam", "deadline", "club", "community", "personal"]);
const pad2 = (n: number): string => String(n).padStart(2, "0");

function escapeIcsText(value: string): string {
  return value.replace(/\\/g, "\\\\").replace(/\r\n|\r|\n/g, "\\n").replace(/;/g, "\\;").replace(/,/g, "\\,");
}

function unescapeIcsText(value: string): string {
  let out = "";
  for (let i = 0; i < value.length; i += 1) {
    if (value[i] === "\\" && i + 1 < value.length) {
      const next = value[i + 1];
      out += next === "n" || next === "N" ? "\n" : next;
      i += 1;
    } else {
      out += value[i];
    }
  }
  return out;
}

const utf8Encoder = new TextEncoder();

function foldLine(line: string): string {
  if (utf8Encoder.encode(line).length <= 75) return line;
  const chunks: string[] = [];
  let current = "";
  let currentBytes = 0;
  for (const ch of line) {
    const chBytes = utf8Encoder.encode(ch).length;
    if (current.length > 0 && currentBytes + chBytes > 75) {
      chunks.push(current);
      current = ` ${ch}`;
      currentBytes = 1 + chBytes;
    } else {
      current += ch;
      currentBytes += chBytes;
    }
  }
  if (current.length > 0) chunks.push(current);
  return chunks.join("\r\n");
}

function parseIsoDate(dateStr: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr);
  if (!m) return null;
  const [year, month, day] = [Number(m[1]), Number(m[2]), Number(m[3])];
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  const d = new Date(year, month - 1, day);
  return d.getFullYear() === year && d.getMonth() === month - 1 && d.getDate() === day ? d : null;
}

const formatDateCompact = (d: Date): string => `${d.getFullYear()}${pad2(d.getMonth() + 1)}${pad2(d.getDate())}`;
const formatIsoFromDate = (d: Date): string => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;

function addDays(dateStr: string, delta: number): string | null {
  const parsed = parseIsoDate(dateStr);
  if (!parsed) return null;
  parsed.setDate(parsed.getDate() + delta);
  return formatIsoFromDate(parsed);
}

function formatTimeCompact(hhmm: string): string | null {
  const m = /^(\d{2}):(\d{2})$/.exec(hhmm.trim());
  if (!m) return null;
  const [hour, minute] = [Number(m[1]), Number(m[2])];
  return hour <= 23 && minute <= 59 ? `${pad2(hour)}${pad2(minute)}00` : null;
}

function addOneHour(hhmm: string): { time: string; rolledDay: boolean } {
  const m = /^(\d{2}):(\d{2})$/.exec(hhmm.trim());
  if (!m) return { time: "10:00", rolledDay: false };
  const [hour, minute] = [Number(m[1]), Number(m[2])];
  return hour >= 23 ? { time: `00:${pad2(minute)}`, rolledDay: true } : { time: `${pad2(hour + 1)}:${pad2(minute)}`, rolledDay: false };
}

function formatDtstampUtc(now: Date): string {
  return `${now.getUTCFullYear()}${pad2(now.getUTCMonth() + 1)}${pad2(now.getUTCDate())}T${pad2(now.getUTCHours())}${pad2(now.getUTCMinutes())}${pad2(now.getUTCSeconds())}Z`;
}

export function exportEventsToIcs(events: CalendarEvent[]): string {
  const dtstamp = formatDtstampUtc(new Date());
  const lines: string[] = [
    "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//CosmoFolio//Student Workspace//EN", "CALSCALE:GREGORIAN", "METHOD:PUBLISH", "X-WR-CALNAME:Folio",
  ];
  for (const event of events) {
    const startDate = parseIsoDate(event.date);
    if (!startDate) continue;
    lines.push("BEGIN:VEVENT", `UID:${escapeIcsText(event.id)}@cosmofolio.local`, `DTSTAMP:${dtstamp}`, `SUMMARY:${escapeIcsText(event.title)}`);
    const startTimeCompact = event.startTime ? formatTimeCompact(event.startTime) : null;
    if (startTimeCompact && event.startTime) {
      lines.push(`DTSTART:${formatDateCompact(startDate)}T${startTimeCompact}`);
      const endTimeCompact = event.endTime ? formatTimeCompact(event.endTime) : null;
      if (endTimeCompact && event.endTime) {
        const hasValidEndDate = Boolean(event.endDate && parseIsoDate(event.endDate));
        const explicitSpanOk =
          hasValidEndDate &&
          event.endDate &&
          (event.endDate > event.date || (event.endDate === event.date && event.endTime > event.startTime));
        if (explicitSpanOk && event.endDate) {
          lines.push(`DTEND:${formatDateCompact(parseIsoDate(event.endDate) ?? startDate)}T${endTimeCompact}`);
        } else if (event.endTime > event.startTime) {
          lines.push(`DTEND:${formatDateCompact(startDate)}T${endTimeCompact}`);
        } else if (event.endTime < event.startTime) {
          const nextDay = addDays(event.date, 1) ?? event.date;
          lines.push(`DTEND:${formatDateCompact(parseIsoDate(nextDay) ?? startDate)}T${endTimeCompact}`);
        } else {
          const fb = addOneHour(event.startTime);
          const endDay = fb.rolledDay ? addDays(event.date, 1) ?? event.date : event.date;
          lines.push(`DTEND:${formatDateCompact(parseIsoDate(endDay) ?? startDate)}T${formatTimeCompact(fb.time) ?? "100000"}`);
        }
      } else {
        const fb = addOneHour(event.startTime);
        const endDay = fb.rolledDay ? addDays(event.date, 1) ?? event.date : event.date;
        lines.push(`DTEND:${formatDateCompact(parseIsoDate(endDay) ?? startDate)}T${formatTimeCompact(fb.time) ?? "100000"}`);
      }
    } else {
      lines.push(`DTSTART;VALUE=DATE:${formatDateCompact(startDate)}`);
      const inclusiveEnd = event.endDate && parseIsoDate(event.endDate) && event.endDate >= event.date ? event.endDate : event.date;
      const exclusiveEnd = addDays(inclusiveEnd, 1);
      const endParsed = exclusiveEnd ? parseIsoDate(exclusiveEnd) : null;
      if (endParsed) lines.push(`DTEND;VALUE=DATE:${formatDateCompact(endParsed)}`);
    }
    if (event.location) lines.push(`LOCATION:${escapeIcsText(event.location)}`);
    if (event.notes) lines.push(`DESCRIPTION:${escapeIcsText(event.notes)}`);
    const icsStatus = event.status === "provisional" ? "TENTATIVE" : event.status === "done" ? "COMPLETED" : "CONFIRMED";
    lines.push(`CATEGORIES:${event.category.toUpperCase()}`, `STATUS:${icsStatus}`, "END:VEVENT");
  }
  lines.push("END:VCALENDAR");
  return `${lines.map(foldLine).join("\r\n")}\r\n`;
}

interface ParsedDt { date: string; time?: string; isAllDay: boolean; }

function parseIcsDurationSeconds(raw: string): number | null {
  const m = /^\+?P(?:(\d+)W|(?:(\d+)D)?(?:T(?=\d)(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?)$/i.exec(raw.trim());
  if (!m) return null;
  const [, w, d, h, mi, s] = m;
  if (!w && !d && !h && !mi && !s) return null;
  const total = Number(w ?? 0) * 604800 + Number(d ?? 0) * 86400 + Number(h ?? 0) * 3600 + Number(mi ?? 0) * 60 + Number(s ?? 0);
  return Number.isSafeInteger(total) && total > 0 ? total : null;
}

function addDurationToTimed(start: ParsedDt, durationSec: number): ParsedDt | null {
  const base = parseIsoDate(start.date);
  const tm = start.time ? /^(\d{2}):(\d{2})$/.exec(start.time) : null;
  if (!base || !tm) return null;
  const days = Math.floor(durationSec / 86400);
  const rem = durationSec % 86400;
  base.setDate(base.getDate() + days);
  base.setHours(Number(tm[1]) + Math.floor(rem / 3600), Number(tm[2]) + Math.floor((rem % 3600) / 60), rem % 60, 0);
  if (Number.isNaN(base.getTime()) || base.getFullYear() > 9999) return null;
  return { date: formatIsoFromDate(base), time: `${pad2(base.getHours())}:${pad2(base.getMinutes())}`, isAllDay: false };
}

function parseIcsDateValue(rawValue: string, params: string): ParsedDt | null {
  const value = rawValue.trim();
  if (/^\d{8}$/.test(value) || (/VALUE=DATE\b/i.test(params) && /^\d{8}/.test(value))) {
    const iso = `${value.slice(0, 4)}-${value.slice(4, 6)}-${value.slice(6, 8)}`;
    return parseIsoDate(iso) ? { date: iso, isAllDay: true } : null;
  }
  const m = /^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})?(Z)?$/i.exec(value);
  if (!m) return null;
  const [y, mo, d, h, mi, s] = [Number(m[1]), Number(m[2]), Number(m[3]), Number(m[4]), Number(m[5]), m[6] ? Number(m[6]) : 0];
  if (mo < 1 || mo > 12 || d < 1 || d > 31 || h > 23 || mi > 59 || s > 59) return null;
  if (m[7]) {
    const utc = new Date(Date.UTC(y, mo - 1, d, h, mi, s));
    if (
      Number.isNaN(utc.getTime()) ||
      utc.getUTCFullYear() !== y ||
      utc.getUTCMonth() !== mo - 1 ||
      utc.getUTCDate() !== d
    ) return null;
    return { date: formatIsoFromDate(utc), time: `${pad2(utc.getHours())}:${pad2(utc.getMinutes())}`, isAllDay: false };
  }
  const iso = `${String(y).padStart(4, "0")}-${pad2(mo)}-${pad2(d)}`;
  return parseIsoDate(iso) ? { date: iso, time: `${pad2(h)}:${pad2(mi)}`, isAllDay: false } : null;
}

function mapCategory(raw: string | undefined): CalendarCategory {
  const token = raw?.split(",")[0]?.trim().toLowerCase() ?? "";
  return VALID_CATEGORIES.has(token as CalendarCategory) ? (token as CalendarCategory) : "personal";
}

function sanitizeUid(rawUid: string | undefined, fallbackIdx: number): string {
  const cleaned = rawUid?.replace(/@cosmofolio\.local$/i, "").trim();
  return cleaned ? cleaned.replace(/[^a-zA-Z0-9_-]/g, "-").slice(0, 80) : `ics-import-${Date.now()}-${fallbackIdx}`;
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
  if (!key) return null;
  return { key, params: semiIdx === -1 ? "" : line.slice(semiIdx + 1, colonIdx), value: line.slice(colonIdx + 1) };
}

export function parseIcsToEvents(icsText: string): CalendarEvent[] {
  if (!icsText || typeof icsText !== "string") return [];
  const rawLines = icsText.replace(/\r?\n[ \t]/g, "").split(/\r?\n/);
  const events: CalendarEvent[] = [];
  let inEvent = false;
  let subDepth = 0;
  let fields: Record<string, { params: string; value: string }> = {};

  for (const line of rawLines) {
    const upper = line.trim().toUpperCase();
    if (!upper) continue;
    if (upper === "BEGIN:VEVENT") { inEvent = true; subDepth = 0; fields = {}; continue; }
    if (upper === "END:VEVENT") {
      const start = inEvent && fields.DTSTART ? parseIcsDateValue(fields.DTSTART.value, fields.DTSTART.params) : null;
      if (start) {
        const rawStatus = fields.STATUS?.value.trim().toUpperCase();
        if (rawStatus === "CANCELLED") {
          inEvent = false; subDepth = 0; fields = {}; continue;
        }
        const durSec = !fields.DTEND && fields.DURATION ? parseIcsDurationSeconds(fields.DURATION.value) : null;
        const end = fields.DTEND
          ? parseIcsDateValue(fields.DTEND.value, fields.DTEND.params)
          : !start.isAllDay && durSec !== null
            ? addDurationToTimed(start, durSec)
            : null;
        const category = mapCategory(fields.CATEGORIES?.value);
        const status: CalendarEvent["status"] =
          rawStatus === "TENTATIVE" ? "provisional" : rawStatus === "COMPLETED" ? "done" : "confirmed";
        const event: CalendarEvent = {
          id: sanitizeUid(fields.UID?.value, events.length),
          title: (fields.SUMMARY ? unescapeIcsText(fields.SUMMARY.value).trim() : "") || "Untitled event",
          date: start.date,
          category,
          color: CATEGORY_COLOR_MAP[category],
          status,
        };
        if (start.isAllDay) {
          const daySpan = durSec !== null ? Math.floor(durSec / 86400) : 0;
          const inclusiveEnd = end?.isAllDay
            ? addDays(end.date, -1)
            : daySpan >= 2 && daySpan <= 365000
              ? addDays(start.date, daySpan - 1)
              : null;
          if (inclusiveEnd && inclusiveEnd > start.date) event.endDate = inclusiveEnd;
        } else {
          event.startTime = start.time;
          if (end && !end.isAllDay) {
            const isValidSpan =
              end.date > start.date ||
              (end.date === start.date && Boolean(end.time && start.time && end.time > start.time));
            if (isValidSpan) {
              event.endTime = end.time;
              if (end.date > start.date) event.endDate = end.date;
            }
          }
        }
        const location = fields.LOCATION ? unescapeIcsText(fields.LOCATION.value).trim() : "";
        const notes = fields.DESCRIPTION ? unescapeIcsText(fields.DESCRIPTION.value).trim() : "";
        if (location) event.location = location;
        if (notes) event.notes = notes;
        events.push(event);
      }
      inEvent = false; subDepth = 0; fields = {}; continue;
    }
    if (!inEvent) continue;
    if (upper.startsWith("BEGIN:")) { subDepth += 1; continue; }
    if (subDepth > 0) {
      if (upper.startsWith("END:")) subDepth -= 1;
      continue;
    }
    const parsedLine = splitIcsPropertyLine(line);
    if (!parsedLine) continue;
    fields[parsedLine.key] = { params: parsedLine.params, value: parsedLine.value };
  }
  return events;
}
