import type { CalendarEvent } from "../types";
import { formatIsoCompact, isValidIsoDate, pad2, parseIsoDate, shiftIsoDate } from "./isoDate";

export { parseIcsToEvents, parseIcsWithReport, type IcsImportReport } from "./icsImport";

const utf8Encoder = new TextEncoder();

function escapeIcsText(value: string): string {
  return value.replace(/\\/g, "\\\\").replace(/\r\n|\r|\n/g, "\\n").replace(/;/g, "\\;").replace(/,/g, "\\,");
}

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
  return hour >= 23
    ? { time: `00:${pad2(minute)}`, rolledDay: true }
    : { time: `${pad2(hour + 1)}:${pad2(minute)}`, rolledDay: false };
}

function formatDtstampUtc(now: Date): string {
  return `${now.getUTCFullYear()}${pad2(now.getUTCMonth() + 1)}${pad2(now.getUTCDate())}T${pad2(now.getUTCHours())}${pad2(now.getUTCMinutes())}${pad2(now.getUTCSeconds())}Z`;
}

function getLocalTimeZone(): string | null {
  try {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    return tz && tz.trim().length > 0 ? tz.trim() : null;
  } catch {
    return null;
  }
}

export function exportEventsToIcs(events: CalendarEvent[]): string {
  const dtstamp = formatDtstampUtc(new Date());
  const lines: string[] = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//CosmoFolio//Student Workspace//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "X-WR-CALNAME:Folio",
  ];
  const localTz = getLocalTimeZone();
  if (localTz) lines.push(`X-WR-TIMEZONE:${localTz}`);

  for (const event of events) {
    const startDate = parseIsoDate(event.date);
    if (!startDate) continue;
    lines.push(
      "BEGIN:VEVENT",
      `UID:${escapeIcsText(event.id)}@cosmofolio.local`,
      `DTSTAMP:${dtstamp}`,
      `SUMMARY:${escapeIcsText(event.title)}`,
    );
    const startTimeCompact = event.startTime ? formatTimeCompact(event.startTime) : null;
    if (startTimeCompact && event.startTime) {
      lines.push(`DTSTART:${formatIsoCompact(startDate)}T${startTimeCompact}`);
      const endTimeCompact = event.endTime ? formatTimeCompact(event.endTime) : null;
      if (endTimeCompact && event.endTime) {
        const hasValidEndDate = Boolean(event.endDate && isValidIsoDate(event.endDate));
        const explicitSpanOk =
          hasValidEndDate &&
          event.endDate &&
          (event.endDate > event.date || (event.endDate === event.date && event.endTime > event.startTime));
        if (explicitSpanOk && event.endDate) {
          lines.push(`DTEND:${formatIsoCompact(parseIsoDate(event.endDate) ?? startDate)}T${endTimeCompact}`);
        } else if (event.endTime > event.startTime) {
          lines.push(`DTEND:${formatIsoCompact(startDate)}T${endTimeCompact}`);
        } else if (event.endTime < event.startTime) {
          const nextDay = shiftIsoDate(event.date, 1) ?? event.date;
          lines.push(`DTEND:${formatIsoCompact(parseIsoDate(nextDay) ?? startDate)}T${endTimeCompact}`);
        } else {
          const fb = addOneHour(event.startTime);
          const endDay = fb.rolledDay ? shiftIsoDate(event.date, 1) ?? event.date : event.date;
          lines.push(`DTEND:${formatIsoCompact(parseIsoDate(endDay) ?? startDate)}T${formatTimeCompact(fb.time) ?? "100000"}`);
        }
      } else {
        const fb = addOneHour(event.startTime);
        const endDay = fb.rolledDay ? shiftIsoDate(event.date, 1) ?? event.date : event.date;
        lines.push(`DTEND:${formatIsoCompact(parseIsoDate(endDay) ?? startDate)}T${formatTimeCompact(fb.time) ?? "100000"}`);
      }
    } else {
      lines.push(`DTSTART;VALUE=DATE:${formatIsoCompact(startDate)}`);
      const inclusiveEnd = event.endDate && isValidIsoDate(event.endDate) && event.endDate >= event.date ? event.endDate : event.date;
      const exclusiveEnd = shiftIsoDate(inclusiveEnd, 1);
      const endParsed = exclusiveEnd ? parseIsoDate(exclusiveEnd) : null;
      if (endParsed) lines.push(`DTEND;VALUE=DATE:${formatIsoCompact(endParsed)}`);
    }
    if (event.location) lines.push(`LOCATION:${escapeIcsText(event.location)}`);
    if (event.notes) lines.push(`DESCRIPTION:${escapeIcsText(event.notes)}`);
    const icsStatus = event.status === "provisional" ? "TENTATIVE" : "CONFIRMED";
    lines.push(`CATEGORIES:${event.category.toUpperCase()}`, `STATUS:${icsStatus}`);
    if (event.status === "done") lines.push("X-FOLIO-DONE:TRUE");
    lines.push(`X-FOLIO-COLOR:${event.color}`, "END:VEVENT");
  }
  lines.push("END:VCALENDAR");
  return `${lines.map(foldLine).join("\r\n")}\r\n`;
}
