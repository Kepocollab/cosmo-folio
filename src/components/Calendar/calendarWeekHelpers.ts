import type { CalendarEvent } from "../../types";

export const START_HOUR = 8;
export const END_HOUR = 20;
export const ROW_HEIGHT = 52;

export function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

export function parseMinutes(time?: string | null): number | null {
  if (!time) return null;
  const [hStr, mStr] = time.split(":");
  const h = Number(hStr);
  const m = Number(mStr);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return null;
  return h * 60 + m;
}

export function formatMinutesHm(totalMin: number): string {
  const clamped = Math.max(0, Math.min(23 * 60 + 59, totalMin));
  return `${pad2(Math.floor(clamped / 60))}:${pad2(clamped % 60)}`;
}

export function computeWeekHourBounds(events: CalendarEvent[]): {
  startHour: number;
  endHour: number;
  hours: number[];
} {
  let startHour = START_HOUR;
  let endHour = END_HOUR;
  for (const ev of events) {
    const startMin = parseMinutes(ev.startTime);
    if (startMin === null) continue;
    const endMinRaw = parseMinutes(ev.endTime);
    const endMin = endMinRaw && endMinRaw > startMin ? endMinRaw : startMin + 60;
    startHour = Math.min(startHour, Math.max(0, Math.floor(startMin / 60)));
    endHour = Math.max(endHour, Math.min(24, Math.ceil(endMin / 60)));
  }
  const hours = Array.from({ length: Math.max(1, endHour - startHour) }, (_, i) => startHour + i);
  return { startHour, endHour, hours };
}

export function hourFromColumnClick(
  clientY: number,
  rectTop: number,
  startHour = START_HOUR,
  endHour = END_HOUR,
): number {
  const idx = Math.floor((clientY - rectTop) / ROW_HEIGHT);
  return Math.max(startHour, Math.min(endHour - 1, startHour + idx));
}

export function snapQuarterMinutes(
  clientY: number,
  rectTop: number,
  startHour = START_HOUR,
  endHour = END_HOUR,
  allowEndEdge = false,
): number {
  const rawMin = startHour * 60 + ((clientY - rectTop) / ROW_HEIGHT) * 60;
  const snapped = Math.round(rawMin / 15) * 15;
  const maxMin = allowEndEdge ? endHour * 60 : endHour * 60 - 15;
  return Math.max(startHour * 60, Math.min(maxMin, snapped));
}

export function isOvernightTimedEvent(ev: CalendarEvent): boolean {
  return Boolean(ev.startTime && ev.endDate && ev.endDate > ev.date);
}

export interface DayTimedSlice {
  slice: CalendarEvent;
  source: CalendarEvent;
  isOvernight: boolean;
}

export function resolveDayTimedSlices(dayIso: string, dayEvents: CalendarEvent[]): DayTimedSlice[] {
  const out: DayTimedSlice[] = [];
  for (const ev of dayEvents) {
    if (!ev.startTime) continue;
    if (isOvernightTimedEvent(ev) && ev.endDate) {
      if (ev.date === dayIso) {
        out.push({ slice: { ...ev, endTime: "23:59" }, source: ev, isOvernight: true });
      } else if (dayIso > ev.date && dayIso < ev.endDate) {
        out.push({
          slice: { ...ev, startTime: "00:00", endTime: "23:59" },
          source: ev,
          isOvernight: true,
        });
      } else if (ev.endDate === dayIso && (!ev.endTime || ev.endTime > "00:00")) {
        out.push({
          slice: { ...ev, startTime: "00:00", endTime: ev.endTime || "23:59" },
          source: ev,
          isOvernight: true,
        });
      }
      continue;
    }
    if (ev.date === dayIso && (!ev.endDate || ev.endDate <= ev.date)) {
      out.push({ slice: ev, source: ev, isOvernight: false });
    }
  }
  return out;
}

interface ClampedRange {
  start: number;
  end: number;
  top: number;
  height: number;
}

function resolveClampedRange(
  startTime: string | null | undefined,
  endTime: string | null | undefined,
  startHour = START_HOUR,
  endHour = END_HOUR,
): ClampedRange {
  const startMin = parseMinutes(startTime) ?? startHour * 60;
  const endMinRaw = parseMinutes(endTime);
  const endMin = endMinRaw && endMinRaw > startMin ? endMinRaw : startMin + 60;
  const start = Math.max(startHour * 60, Math.min(endHour * 60 - 30, startMin));
  const end = Math.max(start + 30, Math.min(endHour * 60, endMin));
  return {
    start,
    end,
    top: ((start - startHour * 60) / 60) * ROW_HEIGHT + 2,
    height: Math.max(26, ((end - start) / 60) * ROW_HEIGHT - 4),
  };
}

export interface WeekEventLayout {
  event: CalendarEvent;
  top: number;
  height: number;
  col: number;
  cols: number;
}

/** Splits overlapping timed events into equal side-by-side columns (`100% / cols`). */
export function layoutWeekDayEvents(
  events: CalendarEvent[],
  startHour = START_HOUR,
  endHour = END_HOUR,
): WeekEventLayout[] {
  if (events.length === 0) return [];
  const items = events
    .map((event) => ({
      event,
      ...resolveClampedRange(event.startTime, event.endTime, startHour, endHour),
    }))
    .sort((a, b) => a.start - b.start || b.end - a.end);

  const result: WeekEventLayout[] = [];
  let cluster: Array<(typeof items)[number]> = [];
  let clusterEnd = -1;

  const flushCluster = () => {
    if (cluster.length === 0) return;
    const colEnds: number[] = [];
    const placed: Array<{ item: (typeof items)[number]; col: number }> = [];
    for (const item of cluster) {
      let col = colEnds.findIndex((end) => end <= item.start);
      if (col === -1) {
        col = colEnds.length;
        colEnds.push(item.end);
      } else {
        colEnds[col] = item.end;
      }
      placed.push({ item, col });
    }
    const cols = Math.max(1, colEnds.length);
    for (const { item, col } of placed) {
      result.push({ event: item.event, top: item.top, height: item.height, col, cols });
    }
    cluster = [];
    clusterEnd = -1;
  };

  for (const item of items) {
    if (cluster.length > 0 && item.start >= clusterEnd) flushCluster();
    cluster.push(item);
    clusterEnd = Math.max(clusterEnd, item.end);
  }
  flushCluster();
  return result;
}
