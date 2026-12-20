import { offsetDateIso } from "../data/seedCalendar";
import type {
  CalendarCategory,
  CalendarColor,
  CalendarEvent,
  MailMessage,
  ResourceItem,
  ResourceKind,
} from "../types";

export const CATEGORY_COLOR_MAP: Record<CalendarCategory, CalendarColor> = {
  course: "blue",
  exam: "red",
  deadline: "amber",
  club: "violet",
  community: "green",
  personal: "ink",
};

const MONTH_INDEX: Record<string, number> = {
  jan: 0, january: 0, feb: 1, february: 1, mar: 2, march: 2,
  apr: 3, april: 3, may: 4, jun: 5, june: 5,
  jul: 6, july: 6, aug: 7, august: 7, sep: 8, sept: 8, september: 8,
  oct: 9, october: 9, nov: 10, november: 10, dec: 11, december: 11,
};

const RESOURCE_LINK_PRIORITY: Record<ResourceKind, number> = {
  pdf: 0,
  slides: 1,
  note: 2,
  spreadsheet: 3,
  image: 4,
};

const TIME_RANGE_RE =
  /\b(\d{1,2})(?::(\d{2}))?\s*(am|pm)?\s*(?:[–—-]|\bto\b)\s*(\d{1,2})(?::(\d{2}))?\s*(am|pm)?\b/i;

const MONTH_DAY_YEAR_RE =
  /\b(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t|tember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\s+(\d{1,2})(?:st|nd|rd|th)?(?:,\s*(\d{4}))?\b/i;

const LOCATION_RE =
  /\b(?:[Ll]ocation\s*:\s*|[Ii]n\s+|[Aa]t\s+)(Room\s+[A-Za-z0-9-]+|[A-Z][A-Za-z0-9 ]{2,34}?)(?=[.,\n]|\s+(?:for|with|before|after|from|to|on|and|or|at)\b|$)|\b(Room\s+\d+[A-Za-z0-9-]*)(?=[.,\n]|\s+(?:for|with|before|after|from|to|on|and|or|at)\b|$)/;

function isValidYmd(y: number, mo: number, d: number): boolean {
  const dt = new Date(y, mo, d);
  return (
    mo >= 0 &&
    mo <= 11 &&
    d >= 1 &&
    d <= 31 &&
    dt.getFullYear() === y &&
    dt.getMonth() === mo &&
    dt.getDate() === d
  );
}

function toIsoLocal(dt: Date): string {
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}-${String(dt.getDate()).padStart(2, "0")}`;
}

function to24h(hourRaw: number, meridiem?: string): string {
  const tag = meridiem?.toLowerCase();
  const h =
    tag === "pm" && hourRaw < 12
      ? hourRaw + 12
      : tag === "am" && hourRaw === 12
        ? 0
        : hourRaw;
  return String(Math.min(23, Math.max(0, h))).padStart(2, "0");
}

function isValidClockParts(hour: number, minute: number, meridiem?: string): boolean {
  if (minute < 0 || minute > 59) return false;
  if (meridiem) return hour >= 1 && hour <= 12;
  return hour >= 0 && hour <= 23;
}

function resolveRefDate(baseDateIso?: string): Date {
  const parsedBase = baseDateIso ? Date.parse(baseDateIso) : Number.NaN;
  return Number.isNaN(parsedBase) ? new Date() : new Date(parsedBase);
}

function extractDateFromText(text: string, baseDateIso?: string): string {
  const isoMatch = /\b(\d{4})-(\d{2})-(\d{2})\b/.exec(text);
  if (isoMatch && isValidYmd(Number(isoMatch[1]), Number(isoMatch[2]) - 1, Number(isoMatch[3]))) {
    return isoMatch[0];
  }

  const refDate = resolveRefDate(baseDateIso);
  const mdMatch = MONTH_DAY_YEAR_RE.exec(text);
  if (mdMatch?.[1]) {
    const month = MONTH_INDEX[mdMatch[1].toLowerCase()];
    const day = Number(mdMatch[2] ?? 0);
    let parsedYear = mdMatch[3] ? Number(mdMatch[3]) : refDate.getFullYear();
    if (typeof month === "number" && isValidYmd(parsedYear, month, day)) {
      if (!mdMatch[3]) {
        const candidate = new Date(parsedYear, month, day);
        const refDay = new Date(refDate.getFullYear(), refDate.getMonth(), refDate.getDate());
        const diffDays = (candidate.getTime() - refDay.getTime()) / 86_400_000;
        if (diffDays < -30 && isValidYmd(parsedYear + 1, month, day)) {
          parsedYear += 1;
        }
      }
      return `${parsedYear}-${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
    }
  }

  if (/\btomorrow\b/i.test(text)) {
    const base = new Date(refDate.getTime());
    base.setDate(base.getDate() + 1);
    return toIsoLocal(base);
  }

  return offsetDateIso(1);
}

export function inferFolderForMail(mail: MailMessage): string {
  const text = `${mail.labels.join(" ")} ${mail.subject}`.toLowerCase();
  if (mail.accountId === "acc-community" || text.includes("pantry") || text.includes("mutual aid")) {
    return "Mutual Aid";
  }
  if (text.includes("robotics") || text.includes("rover")) return "Robotics Club";
  if (text.includes("math 210") || text.includes("eigen")) return "MATH 210 Linear Algebra";
  if (text.includes("psyc 105") || text.includes("memory")) return "PSYC 105 Cognitive Psych";
  return "CS 201 Algorithms";
}

export function inferCategoryForMail(mail: MailMessage): CalendarCategory {
  if (mail.accountId === "acc-community") return "community";
  const text = `${mail.labels.join(" ")} ${mail.subject}`.toLowerCase();
  if (/\b(midterm|final exam|exam|quiz)\b/.test(text)) return "exam";
  if (/\b(due|deadline|submit|submission)\b/.test(text)) return "deadline";
  if (/\b(robotics|club|demo night|sprint)\b/.test(text)) return "club";
  if (/\b(lecture|office hours|seminar|lab|cs\s*\d+|math\s*\d+|psyc\s*\d+)\b/.test(text)) {
    return "course";
  }
  return "personal";
}

/** Pick the highest-signal saved resource originating from a given email (PDF first). */
export function pickPreferredResourceForMail(
  resources: ReadonlyArray<ResourceItem>,
  mailId: string,
): ResourceItem | undefined {
  const matching = resources.filter((r) => r.sourceMailId === mailId);
  if (matching.length === 0) return undefined;
  return [...matching].sort(
    (a, b) => RESOURCE_LINK_PRIORITY[a.kind] - RESOURCE_LINK_PRIORITY[b.kind],
  )[0];
}

export function appendUniqueIds(
  existing: ReadonlyArray<string> | undefined,
  additions: ReadonlyArray<string>,
): string[] | undefined {
  const next = new Set(existing ?? []);
  for (const id of additions) {
    if (id) next.add(id);
  }
  return next.size > 0 ? Array.from(next) : undefined;
}

export function removeId(
  existing: ReadonlyArray<string> | undefined,
  targetId: string,
): string[] | undefined {
  if (!existing || existing.length === 0) return existing ? [] : undefined;
  const filtered = existing.filter((id) => id !== targetId);
  return filtered.length > 0 ? filtered : undefined;
}

export function parseMailEventDraft(
  mail: MailMessage,
  resources: ReadonlyArray<ResourceItem>,
  eventId: string,
): CalendarEvent {
  const linkedResourceId = pickPreferredResourceForMail(resources, mail.id)?.id;

  if (mail.suggestedEvent) {
    const se = mail.suggestedEvent;
    return {
      id: eventId,
      title: se.title,
      date: se.date,
      startTime: se.startTime,
      endTime: se.endTime,
      location: se.location,
      category: se.category,
      color: CATEGORY_COLOR_MAP[se.category],
      status: "confirmed",
      notes: `From ${mail.fromName}: ${mail.preview}`,
      linkedResourceId,
      sourceMailId: mail.id,
    };
  }

  const text = `${mail.subject}\n${mail.body}`;
  const date = extractDateFromText(text, mail.dateIso);
  const timeMatch = TIME_RANGE_RE.exec(text.replace(/\b\d{4}-\d{2}-\d{2}\b/g, " "));
  const hasTimeHint = Boolean(
    timeMatch && (timeMatch[2] || timeMatch[3] || timeMatch[5] || timeMatch[6]),
  );
  const sh = Number(timeMatch?.[1] ?? 0);
  const smin = Number(timeMatch?.[2] ?? 0);
  const eh = Number(timeMatch?.[4] ?? 0);
  const emin = Number(timeMatch?.[5] ?? 0);
  const endMer = timeMatch?.[6]?.toLowerCase();
  const startMer =
    timeMatch?.[3]?.toLowerCase() ??
    (endMer && (eh === 12 ? sh === 12 : sh <= eh || sh === 12) ? endMer : undefined);
  const resolvedEndMer =
    endMer ?? (startMer === "am" && eh === 12 && sh !== 12 ? "pm" : timeMatch?.[3]?.toLowerCase());
  const validStart = Boolean(timeMatch?.[1]) && isValidClockParts(sh, smin, startMer);
  const validEnd = Boolean(timeMatch?.[4]) && isValidClockParts(eh, emin, resolvedEndMer);
  const startTime =
    hasTimeHint && validStart
      ? `${to24h(sh, startMer)}:${timeMatch?.[2] ?? "00"}`
      : undefined;
  const rawEndTime =
    hasTimeHint && validEnd
      ? `${to24h(eh, resolvedEndMer)}:${timeMatch?.[5] ?? "00"}`
      : undefined;
  const endTime = startTime && rawEndTime && rawEndTime > startTime ? rawEndTime : undefined;
  const locMatch = LOCATION_RE.exec(mail.body);
  const category = inferCategoryForMail(mail);

  return {
    id: eventId,
    title: mail.subject.slice(0, 80),
    date,
    startTime,
    endTime,
    location: (locMatch?.[1] ?? locMatch?.[2])?.trim(),
    category,
    color: CATEGORY_COLOR_MAP[category],
    status: "provisional",
    notes: mail.preview,
    linkedResourceId,
    sourceMailId: mail.id,
  };
}
