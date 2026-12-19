import type { CalendarCategory, CalendarColor, CalendarEvent } from "../../types";

export interface CalendarMonthCell {
  iso: string;
  day: number;
  inCurrentMonth: boolean;
}

export interface CalendarWeekDay {
  iso: string;
  weekday: string;
  dayNum: number;
}

export interface EventSwatch {
  pill: string;
  dot: string;
  border: string;
  text: string;
}

export const CATEGORY_LABELS: Record<CalendarCategory, string> = {
  course: "Course",
  exam: "Exam",
  deadline: "Deadline",
  club: "Club",
  community: "Community",
  personal: "Personal",
};

export const COLOR_OPTIONS: Array<{ value: CalendarColor; label: string }> = [
  { value: "blue", label: "Blue" },
  { value: "ink", label: "Ink" },
  { value: "green", label: "Green" },
  { value: "amber", label: "Amber" },
  { value: "violet", label: "Violet" },
  { value: "red", label: "Red" },
];

const SWATCH_MAP: Record<CalendarColor, EventSwatch> = {
  blue: {
    pill: "bg-[var(--accent-tint)] text-[var(--fg)] hover:bg-[var(--accent)]/18",
    dot: "bg-[var(--accent)]",
    border: "border-[var(--accent)]/35",
    text: "text-[var(--accent)]",
  },
  green: {
    pill: "bg-[var(--ok-tint)] text-[var(--fg)] hover:bg-[var(--ok)]/18",
    dot: "bg-[var(--ok)]",
    border: "border-[var(--ok)]/35",
    text: "text-[var(--ok)]",
  },
  amber: {
    pill: "bg-[var(--warn-tint)] text-[var(--fg)] hover:bg-[var(--warn)]/18",
    dot: "bg-[var(--warn)]",
    border: "border-[var(--warn)]/35",
    text: "text-[var(--warn)]",
  },
  red: {
    pill: "bg-[var(--danger-tint)] text-[var(--fg)] hover:bg-[var(--danger)]/18",
    dot: "bg-[var(--danger)]",
    border: "border-[var(--danger)]/35",
    text: "text-[var(--danger)]",
  },
  violet: {
    pill: "bg-[var(--violet-tint)] text-[var(--fg)] hover:bg-[var(--violet)]/18",
    dot: "bg-[var(--violet)]",
    border: "border-[var(--violet)]/35",
    text: "text-[var(--violet)]",
  },
  ink: {
    pill: "bg-[var(--surface-alt)] text-[var(--fg)] hover:bg-[var(--surface-hover)]",
    dot: "bg-[var(--fg)]/70",
    border: "border-[var(--line-strong)]",
    text: "text-[var(--fg)]",
  },
};

const WEEKDAYS_SHORT = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] as const;
const EN_CONNECTORS = new Set([
  "a", "an", "and", "at", "by", "for", "from", "in", "of", "on", "or", "the", "to", "with", "&",
]);

const ARIA_DATE_FMT = new Intl.DateTimeFormat("en-US", { weekday: "long", month: "long", day: "numeric", year: "numeric" });
const SHORT_DATE_FMT = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric" });
const MONTH_TITLE_FMT = new Intl.DateTimeFormat("en-US", { month: "long", year: "numeric" });
const SHORT_MONTH_FMT = new Intl.DateTimeFormat("en-US", { month: "short" });
const SHORT_DATE_YEAR_FMT = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: "numeric" });

function toIsoDate(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function parseIsoParts(iso: string): [number, number, number] | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!m) return null;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  return mo >= 1 && mo <= 12 && d >= 1 && d <= 31 ? [y, mo, d] : null;
}

export function todayIso(): string {
  return toIsoDate(new Date());
}

export function shiftIsoDate(iso: string, deltaDays: number): string {
  const p = parseIsoParts(iso);
  return p ? toIsoDate(new Date(p[0], p[1] - 1, p[2] + deltaDays)) : iso;
}

export function diffIsoDays(a: string, b: string): number {
  const pa = parseIsoParts(a);
  const pb = parseIsoParts(b);
  if (!pa || !pb) return 0;
  return Math.round((Date.UTC(pb[0], pb[1] - 1, pb[2]) - Date.UTC(pa[0], pa[1] - 1, pa[2])) / 86_400_000);
}

export function formatAriaDate(iso: string): string {
  const p = parseIsoParts(iso);
  return p ? ARIA_DATE_FMT.format(new Date(p[0], p[1] - 1, p[2])) : iso;
}

export function formatShortDate(iso: string): string {
  const p = parseIsoParts(iso);
  return p ? SHORT_DATE_FMT.format(new Date(p[0], p[1] - 1, p[2])) : iso;
}

export function formatMonthTitle(year: number, monthIndex: number): string {
  return MONTH_TITLE_FMT.format(new Date(year, monthIndex, 1));
}

export function buildWeekDays(
  anchorDate: string,
  weekStartsOn: 0 | 1,
  showWeekends: boolean,
): CalendarWeekDay[] {
  const p = parseIsoParts(anchorDate);
  const base = p ? new Date(p[0], p[1] - 1, p[2]) : new Date();
  const jsDay = base.getDay();
  const offset = weekStartsOn === 1 ? (jsDay + 6) % 7 : jsDay;
  const start = new Date(base.getFullYear(), base.getMonth(), base.getDate() - offset);

  const days: CalendarWeekDay[] = [];
  for (let i = 0; i < 7; i += 1) {
    const cur = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i);
    const dow = cur.getDay();
    if (!showWeekends && (dow === 0 || dow === 6)) continue;
    days.push({ iso: toIsoDate(cur), weekday: WEEKDAYS_SHORT[dow], dayNum: cur.getDate() });
  }
  return days;
}

export function formatWeekRangeTitle(
  anchorDate: string,
  weekStartsOn: 0 | 1,
  showWeekends: boolean,
): string {
  const days = buildWeekDays(anchorDate, weekStartsOn, showWeekends);
  if (days.length === 0) return "";
  const first = parseIsoParts(days[0].iso);
  const last = parseIsoParts(days[days.length - 1].iso);
  if (!first || !last) return "";

  const startDate = new Date(first[0], first[1] - 1, first[2]);
  const endDate = new Date(last[0], last[1] - 1, last[2]);
  if (first[0] === last[0] && first[1] === last[1]) {
    return `${SHORT_MONTH_FMT.format(startDate)} ${first[2]} – ${last[2]}, ${first[0]}`;
  }
  if (first[0] === last[0]) {
    return `${SHORT_DATE_FMT.format(startDate)} – ${SHORT_DATE_YEAR_FMT.format(endDate)}`;
  }
  return `${SHORT_DATE_YEAR_FMT.format(startDate)} – ${SHORT_DATE_YEAR_FMT.format(endDate)}`;
}

/**
 * Always returns 6 fixed rows (42 cells with weekends, 30 cells without weekends)
 * so switching between any two months produces 0 px vertical height shift.
 */
export function buildMonthGrid(
  year: number,
  monthIndex: number,
  weekStartsOn: 0 | 1,
  showWeekends: boolean,
): { headers: string[]; cells: CalendarMonthCell[] } {
  const mondayStart = weekStartsOn === 1;
  const fullHeaders = mondayStart
    ? ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]
    : ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  const headers = showWeekends ? fullHeaders : ["Mon", "Tue", "Wed", "Thu", "Fri"];

  const jsDay = new Date(year, monthIndex, 1).getDay();
  const offset = mondayStart ? (jsDay + 6) % 7 : jsDay;
  const start = new Date(year, monthIndex, 1 - offset);

  const cells: CalendarMonthCell[] = [];
  for (let i = 0; i < 42; i += 1) {
    const cur = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i);
    const dow = cur.getDay();
    if (!showWeekends && (dow === 0 || dow === 6)) continue;
    cells.push({
      iso: toIsoDate(cur),
      day: cur.getDate(),
      inCurrentMonth: cur.getMonth() === monthIndex,
    });
  }
  return { headers, cells };
}

export function indexEventsByDate(events: CalendarEvent[]): Map<string, CalendarEvent[]> {
  const map = new Map<string, CalendarEvent[]>();
  const push = (iso: string, ev: CalendarEvent) => {
    const list = map.get(iso);
    if (list) list.push(ev);
    else map.set(iso, [ev]);
  };
  for (const ev of events) {
    push(ev.date, ev);
    if (ev.endDate && ev.endDate > ev.date) {
      const span = Math.min(diffIsoDays(ev.date, ev.endDate), 366);
      for (let step = 1; step <= span; step += 1) push(shiftIsoDate(ev.date, step), ev);
    }
  }
  for (const list of map.values()) {
    list.sort(
      (a, b) => (a.startTime ?? "99:99").localeCompare(b.startTime ?? "99:99") || a.title.localeCompare(b.title),
    );
  }
  return map;
}

export function resolveEventSwatch(color: CalendarColor): EventSwatch {
  return SWATCH_MAP[color] ?? SWATCH_MAP.blue;
}

export function compactEventTitle(title: string): string {
  const cleaned = title.replace(/`/g, "").replace(/\*\*/g, "").replace(/\s{2,}/g, " ").trim();
  if (!cleaned) return title.trim();
  const words = cleaned.split(/\s+/).filter(Boolean);
  if (words.length <= 4) return cleaned;

  const picked: string[] = [];
  for (let i = 0; i < words.length; i += 1) {
    const word = words[i];
    const norm = word.replace(/^[^a-zA-Z0-9&]+|[^a-zA-Z0-9&]+$/g, "").toLowerCase();
    if (i > 0 && EN_CONNECTORS.has(norm)) continue;
    picked.push(word);
    if (picked.length === 4) break;
  }
  const output = (picked.length > 0 ? picked : words.slice(0, 4))
    .join(" ")
    .replace(/[,;:\-–—]+$/, "")
    .trim();
  return output || cleaned;
}
