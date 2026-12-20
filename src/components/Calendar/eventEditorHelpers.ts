import { useEffect } from "react";
import type { CalendarCategory, CalendarEvent, CalendarEventStatus } from "../../types/calendar";
import type { AppSelectOption } from "../shared/AppSelect";
import { CATEGORY_LABELS, formatAriaDate } from "./calendarUtils";

const BASE_TIMES: ReadonlyArray<string> = Array.from({ length: 36 }, (_, idx) => {
  const totalMins = 6 * 60 + idx * 30;
  const hh = String(Math.floor(totalMins / 60)).padStart(2, "0");
  const mm = String(totalMins % 60).padStart(2, "0");
  return `${hh}:${mm}`;
});

export const STATUS_OPTIONS: ReadonlyArray<AppSelectOption<CalendarEventStatus>> = [
  { value: "confirmed", label: "Confirmed" },
  { value: "provisional", label: "Provisional" },
  { value: "done", label: "Done" },
];

export const CATEGORY_OPTIONS: ReadonlyArray<AppSelectOption<CalendarCategory>> = (
  Object.keys(CATEGORY_LABELS) as CalendarCategory[]
).map((key) => ({ value: key, label: CATEGORY_LABELS[key] }));

export function buildTimeOptions(
  extra: Array<string | undefined>,
): ReadonlyArray<AppSelectOption<string>> {
  const set = new Set<string>(BASE_TIMES);
  for (const t of extra) {
    if (t && /^\d{2}:\d{2}$/.test(t)) set.add(t);
  }
  return Array.from(set)
    .sort((a, b) => a.localeCompare(b))
    .map((t) => ({ value: t, label: t }));
}

export function bumpEndTimeByOneHour(startTime: string): string {
  const m = /^(\d{2}):(\d{2})$/.exec(startTime);
  if (!m) return "10:00";
  const nextMins = Math.min(23 * 60 + 59, Number(m[1]) * 60 + Number(m[2]) + 60);
  const hh = String(Math.floor(nextMins / 60)).padStart(2, "0");
  const mm = String(nextMins % 60).padStart(2, "0");
  return `${hh}:${mm}`;
}

export function makeEventId(): string {
  return typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
    ? `ev-${crypto.randomUUID().slice(0, 8)}`
    : `ev-${Date.now()}`;
}

export function validateEventForm(fields: {
  title: string;
  date: string;
  endDate: string;
  allDay: boolean;
  startTime: string;
  endTime: string;
}): string | null {
  if (!fields.title.trim()) return "Enter a title.";
  if (!fields.date) return "Choose a start date.";
  if (fields.endDate && fields.endDate < fields.date) {
    return "End date must be on or after the start date.";
  }
  if (!fields.allDay && (!fields.endDate || fields.endDate === fields.date) && fields.endTime <= fields.startTime) {
    return "End time must be after start time.";
  }
  return null;
}

export function formatEventDateLine(ev: CalendarEvent): string {
  return ev.endDate && ev.endDate !== ev.date
    ? `${formatAriaDate(ev.date)} – ${formatAriaDate(ev.endDate)}`
    : formatAriaDate(ev.date);
}

export function formatEventTimeLine(ev: CalendarEvent): string {
  return ev.startTime ? `${ev.startTime}${ev.endTime ? ` – ${ev.endTime}` : ""}` : "All day";
}

export function useEscapeCancel(active: boolean, onCancel: () => void): void {
  useEffect(() => {
    if (!active) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        onCancel();
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [active, onCancel]);
}
