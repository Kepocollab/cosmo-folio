import { formatTimeClean } from "../../lib/isoDate";
import { extractMailSuggestedEvents } from "../../store/mailSentenceParser";
import { attachmentResourceTitle, matchesSavedMailAttachment } from "../../store/workspaceLinks";
import type {
  CalendarEvent,
  MailAccount,
  MailAttachment,
  MailFilter,
  MailMessage,
  MailSuggestedEvent,
  ResourceItem,
} from "../../types";

export interface FilterMailOptions {
  accountId: string | null;
  filter: MailFilter;
  showArchived: boolean;
  query: string;
}

const AVATAR_TONES: readonly string[] = [
  "bg-zinc-200/80 text-zinc-800 border-zinc-300/70 dark:bg-zinc-800 dark:text-zinc-100 dark:border-zinc-700",
  "bg-stone-200/80 text-stone-800 border-stone-300/70 dark:bg-stone-800 dark:text-stone-100 dark:border-stone-700",
  "bg-slate-200/80 text-slate-800 border-slate-300/70 dark:bg-slate-800 dark:text-slate-100 dark:border-slate-700",
  "bg-neutral-200/85 text-neutral-800 border-neutral-300/70 dark:bg-neutral-800 dark:text-neutral-100 dark:border-neutral-700",
  "bg-[#ECEEF2] text-[#2C3440] border-[#D7DCE4] dark:bg-[#23262D] dark:text-[#E5E8EE] dark:border-[#343944]",
  "bg-[#EFECE8] text-[#3B352E] border-[#DFD8CE] dark:bg-[#262421] dark:text-[#EAE5DE] dark:border-[#3B3732]",
];

const HONORIFIC_RE = /^(?:prof|dr|mr|mrs|ms)\.?$/i;
const CLOCK_TIME_RE = /\b(?:[01]?\d|2[0-3]):[0-5]\d\b/;
const MERIDIEM_TIME_RE = /\b(?:1[0-2]|[1-9])\s*(?:am|pm)\b/i;
const ISO_DATE_RE = /\b\d{4}-\d{2}-\d{2}\b/;
const MONTH_DAY_RE =
  /\b(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t|tember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\s+\d{1,2}\b/i;

/**
 * Filter and sort mail messages by archive bucket, account, status tab, and search query.
 */
export function filterMailMessages(
  messages: MailMessage[],
  opts: FilterMailOptions,
): MailMessage[] {
  const normalizedQuery = opts.query.trim().toLowerCase();

  return messages
    .filter((msg) => {
      if (msg.isArchived !== opts.showArchived) return false;
      if (opts.accountId && msg.accountId !== opts.accountId) return false;
      if (opts.filter === "unread" && !msg.isUnread) return false;
      if (opts.filter === "starred" && !msg.isStarred) return false;
      if (opts.filter === "sent" && !msg.labels.includes("Sent")) return false;

      if (normalizedQuery) {
        const haystack = [
          msg.fromName,
          msg.fromEmail,
          msg.toEmail,
          msg.subject,
          msg.preview,
          msg.body,
          ...msg.labels,
          ...msg.attachments.map((att) => att.filename),
        ]
          .join(" ")
          .toLowerCase();
        if (!haystack.includes(normalizedQuery)) return false;
      }

      return true;
    })
    .sort((a, b) => {
      const ta = Date.parse(a.dateIso);
      const tb = Date.parse(b.dateIso);
      if (Number.isNaN(ta) && Number.isNaN(tb)) return 0;
      if (Number.isNaN(ta)) return 1;
      if (Number.isNaN(tb)) return -1;
      return tb - ta;
    });
}

/** Format an ISO timestamp for list rows: clean 24h time if today (`08:40`), else short date (`Dec 19`). */
export function formatMailShortDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";

  const now = new Date();
  const isToday =
    date.getFullYear() === now.getFullYear() &&
    date.getMonth() === now.getMonth() &&
    date.getDate() === now.getDate();

  if (isToday) return formatTimeClean(iso);

  return date.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
  });
}

/** Format an ISO timestamp for full reader headers with clean 24h time. */
export function formatMailFullDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  const datePart = date.toLocaleDateString("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
    year: "numeric",
  });
  const timePart = formatTimeClean(iso);
  return timePart ? `${datePart} · ${timePart}` : datePart;
}

/** Derive crisp 1–2 character initials from sender display name or email local part. */
export function getSenderInitials(name: string, email: string): string {
  const rawTokens = name
    .trim()
    .split(/\s+/)
    .filter((token) => /[A-Za-z0-9]/.test(token));

  const withoutTitles =
    rawTokens.length >= 2 && HONORIFIC_RE.test(rawTokens[0])
      ? rawTokens.slice(1)
      : rawTokens;

  if (withoutTitles.length >= 2) {
    return `${withoutTitles[0][0]}${withoutTitles[withoutTitles.length - 1][0]}`.toUpperCase();
  }
  if (withoutTitles.length === 1) {
    return withoutTitles[0].slice(0, 2).toUpperCase();
  }

  const local = email.trim().split("@")[0] ?? "";
  const emailParts = local.split(/[._-]+/).filter(Boolean);
  if (emailParts.length >= 2) {
    return `${emailParts[0][0]}${emailParts[1][0]}`.toUpperCase();
  }
  if (local.length > 0) {
    return local.slice(0, 2).toUpperCase();
  }
  return "?";
}

/** Deterministically map a sender seed to calm editorial neutral Tailwind classes (Light/Dark safe). */
export function getSenderAvatarTone(seed: string): string {
  const normalized = seed.trim().toLowerCase();
  let hash = 0;
  for (let i = 0; i < normalized.length; i += 1) {
    hash = (hash * 31 + normalized.charCodeAt(i)) >>> 0;
  }
  return AVATAR_TONES[hash % AVATAR_TONES.length];
}

/** Return true if the message carries suggested event(s) or explicitly mentions a date/time pattern. */
export function isMailEventLikely(mail: MailMessage): boolean {
  if (mail.suggestedEvent || (mail.suggestedEvents && mail.suggestedEvents.length > 0)) return true;
  const text = `${mail.subject}\n${mail.body}`;
  return (
    CLOCK_TIME_RE.test(text) ||
    MERIDIEM_TIME_RE.test(text) ||
    ISO_DATE_RE.test(text) ||
    MONTH_DAY_RE.test(text)
  );
}

/** Return all explicit or extracted suggested events for a mail message. */
export function resolveMailSuggestedEvents(mail: MailMessage): MailSuggestedEvent[] {
  if (mail.suggestedEvents && mail.suggestedEvents.length > 0) {
    return mail.suggestedEvents;
  }
  return extractMailSuggestedEvents(mail);
}

/** Return the primary suggested event for a mail message, or null when none are detected. */
export function resolveMailSuggestedEvent(mail: MailMessage): MailSuggestedEvent | null {
  return resolveMailSuggestedEvents(mail)[0] ?? null;
}

/** Match a suggested event to an already-scheduled CalendarEvent if present. */
export function findMatchingCalendarEvent(
  mailId: string,
  suggestion: MailSuggestedEvent,
  events?: ReadonlyArray<CalendarEvent>,
): CalendarEvent | undefined {
  if (!events || events.length === 0) return undefined;
  const key = suggestion.title.trim().toLowerCase();
  return (
    events.find(
      (ev) => ev.sourceMailId === mailId && ev.title.trim().toLowerCase() === key,
    ) ??
    events.find(
      (ev) =>
        ev.sourceMailId === mailId &&
        ev.date === suggestion.date &&
        ev.startTime === suggestion.startTime,
    ) ??
    events.find(
      (ev) => ev.date === suggestion.date && ev.title.trim().toLowerCase() === key,
    )
  );
}

export { attachmentResourceTitle };

/** Find an existing saved Resource created from a given mail attachment. */
export function findSavedResourceForAttachment(
  resources: ResourceItem[],
  mailId: string,
  att: MailAttachment,
): ResourceItem | undefined {
  return resources.find((res) => matchesSavedMailAttachment(res, mailId, att));
}

/** Format a local `YYYY-MM-DD` date string for display in suggested event strips. */
export function formatEventDateLabel(isoDate: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate);
  if (!match) return isoDate;
  const date = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  return date.toLocaleDateString("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
  });
}

/** Return today's local date formatted as `YYYY-MM-DD`. */
export function todayIsoDate(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}

/** Check whether an event target belongs to an editable input, textarea, select, or contenteditable. */
export function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return true;
  return target.isContentEditable || Boolean(target.closest('[contenteditable="true"]'));
}

/** Human-readable short account label for badges or headers. */
export function resolveAccountLabel(
  accountsById: ReadonlyMap<string, MailAccount>,
  accountId: string,
): string | null {
  return accountsById.get(accountId)?.label ?? null;
}

export interface MailBucketCounts {
  archivedCount: number;
  unreadInInbox: number;
  unreadInBucket: number;
  starredInBucket: number;
  sentInBucket: number;
}

/** Aggregate archive, inbox-unread, and active-bucket counts for header and filter pills. */
export function computeMailCounts(
  messages: MailMessage[],
  accountId: string | null,
  showArchived: boolean,
): MailBucketCounts {
  let archivedCount = 0;
  let unreadInInbox = 0;
  let unreadInBucket = 0;
  let starredInBucket = 0;
  let sentInBucket = 0;

  for (const msg of messages) {
    if (accountId && msg.accountId !== accountId) continue;
    if (msg.isArchived) archivedCount += 1;
    else if (msg.isUnread) unreadInInbox += 1;

    if (msg.isArchived === showArchived) {
      if (msg.isUnread) unreadInBucket += 1;
      if (msg.isStarred) starredInBucket += 1;
      if (msg.labels.includes("Sent")) sentInBucket += 1;
    }
  }

  return { archivedCount, unreadInInbox, unreadInBucket, starredInBucket, sentInBucket };
}
