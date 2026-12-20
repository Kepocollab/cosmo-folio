import type { CalendarEvent } from "../types";
import { shiftIsoDate } from "./isoDate";

const TIME_HHMM_RE = /^([01]\d|2[0-3]):([0-5]\d)$/;
const MINUTES_IN_DAY = 24 * 60;

function parseTimeMinutes(hhmm: string | undefined): number | null {
  if (!hhmm) return null;
  const match = TIME_HHMM_RE.exec(hhmm.trim());
  if (!match) return null;
  return Number(match[1]) * 60 + Number(match[2]);
}

function getTimeRange(startTime: string | undefined, endTime: string | undefined): [number, number] | null {
  const start = parseTimeMinutes(startTime);
  if (start === null) return null;
  const rawEnd = parseTimeMinutes(endTime);
  if (rawEnd === null) return [start, Math.min(MINUTES_IN_DAY, start + 60)];
  if (rawEnd < start) return [start, MINUTES_IN_DAY];
  if (rawEnd === start) return [start, Math.min(MINUTES_IN_DAY, start + 60)];
  return [start, rawEnd];
}

function rangesOverlap(a: [number, number], b: [number, number]): boolean {
  return a[0] < b[1] && b[0] < a[1];
}

function getSpilloverRange(event: CalendarEvent): [number, number] | null {
  if (!event.endDate || event.endDate <= event.date) return null;
  const start = parseTimeMinutes(event.startTime);
  const rawEnd = parseTimeMinutes(event.endTime);
  if (start === null || rawEnd === null || rawEnd >= start || rawEnd === 0) return null;
  return [0, rawEnd];
}

/** Find timed events on the same date (including previous-day overnight spillover) that overlap `candidate`. */
export function findEventConflicts(
  candidate: { date: string; startTime?: string; endTime?: string },
  events: ReadonlyArray<CalendarEvent>,
  ignoreEventId?: string,
): CalendarEvent[] {
  const candidateRange = getTimeRange(candidate.startTime, candidate.endTime);
  if (!candidateRange) return [];
  const prevDay = shiftIsoDate(candidate.date, -1);
  const conflicts: CalendarEvent[] = [];
  for (const event of events) {
    if (ignoreEventId && event.id === ignoreEventId) continue;
    const eventRange =
      event.date === candidate.date
        ? getTimeRange(event.startTime, event.endTime)
        : prevDay && event.date === prevDay
          ? getSpilloverRange(event)
          : null;
    if (!eventRange) continue;
    if (rangesOverlap(candidateRange, eventRange)) conflicts.push(event);
  }
  return conflicts;
}

/** Map each ISO date with overlapping timed events (including overnight spillover) to conflicting event IDs. */
export function computeConflictIdsByDate(events: ReadonlyArray<CalendarEvent>): Map<string, Set<string>> {
  const byDate = new Map<string, Array<{ id: string; range: [number, number] }>>();
  const push = (date: string, entry: { id: string; range: [number, number] }) => {
    const list = byDate.get(date);
    if (list) list.push(entry);
    else byDate.set(date, [entry]);
  };
  for (const event of events) {
    const range = getTimeRange(event.startTime, event.endTime);
    if (!range) continue;
    push(event.date, { id: event.id, range });
    const spill = getSpilloverRange(event);
    const nextDay = spill ? shiftIsoDate(event.date, 1) : null;
    if (spill && nextDay) push(nextDay, { id: event.id, range: spill });
  }

  const conflicts = new Map<string, Set<string>>();
  for (const [date, items] of byDate.entries()) {
    if (items.length < 2) continue;
    const ids = new Set<string>();
    for (let i = 0; i < items.length; i += 1) {
      for (let j = i + 1; j < items.length; j += 1) {
        if (rangesOverlap(items[i].range, items[j].range)) {
          ids.add(items[i].id);
          ids.add(items[j].id);
        }
      }
    }
    if (ids.size > 0) conflicts.set(date, ids);
  }
  return conflicts;
}
