import { SEED_CALENDAR_PREFS, SEED_EVENTS, offsetDateIso } from "../data/seedCalendar";
import { SEED_MAIL_ACCOUNTS, SEED_MESSAGES } from "../data/seedMail";
import { SEED_RESOURCES } from "../data/seedResources";
import { isValidWorkspaceState } from "../lib/workspaceBackup";
import type {
  CalendarCategory, CalendarColor, CalendarEvent, CalendarPrefs,
  MailAttachment, MailMessage, MailReplyMessage, ResourceItem, WorkspaceState,
} from "../types";

export const WORKSPACE_STORAGE_KEY = "cosmo-folio.workspace.v1";
const WORKSPACE_VERSION = 1;
const CATEGORY_COLOR_MAP: Record<CalendarCategory, CalendarColor> = { course: "blue", exam: "red", deadline: "amber", club: "violet", community: "green", personal: "ink" };
const MONTH_INDEX: Record<string, number> = {
  jan: 0, january: 0, feb: 1, february: 1, mar: 2, march: 2, apr: 3, april: 3, may: 4, jun: 5, june: 5,
  jul: 6, july: 6, aug: 7, august: 7, sep: 8, sept: 8, september: 8, oct: 9, october: 9, nov: 10, november: 10, dec: 11, december: 11,
};
type Listener = () => void;
const listeners = new Set<Listener>();
let memoryState: WorkspaceState | null = null;
let idSeq = 1;
const nextId = (prefix: string): string => `${prefix}-${Date.now().toString(36)}-${(idSeq += 1)}`;
const getSafeStorage = (): Storage | null => {
  try { return typeof window !== "undefined" && window.localStorage ? window.localStorage : null; }
  catch { return null; }
};
const cloneSeedState = (): WorkspaceState => ({
  version: WORKSPACE_VERSION,
  resources: structuredClone(SEED_RESOURCES),
  events: structuredClone(SEED_EVENTS),
  mailAccounts: structuredClone(SEED_MAIL_ACCOUNTS),
  messages: structuredClone(SEED_MESSAGES),
  calendarPrefs: structuredClone(SEED_CALENDAR_PREFS),
});
function loadState(): WorkspaceState {
  const storage = getSafeStorage();
  try {
    const raw = storage?.getItem(WORKSPACE_STORAGE_KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : null;
    if (isValidWorkspaceState(parsed)) return parsed;
  } catch { /* fall back cleanly to seed state */ }
  return cloneSeedState();
}
function commit(next: WorkspaceState): void {
  memoryState = next;
  try { getSafeStorage()?.setItem(WORKSPACE_STORAGE_KEY, JSON.stringify(next)); } catch { /* ignore quota or serialization errors */ }
  for (const listener of listeners) listener();
}
export const getState = (): WorkspaceState => (memoryState ??= loadState());
export const subscribe = (listener: Listener): (() => void) => {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
};

const mapById = <T extends { id: string }>(items: T[], id: string, fn: (x: T) => T): T[] =>
  items.map((entry) => (entry.id === id ? fn(entry) : entry));

function insertAt<T extends { id: string }>(items: T[], item: T, index?: number): T[] {
  if (items.some((entry) => entry.id === item.id)) return items;
  const next = [...items];
  if (typeof index === "number" && index >= 0 && index <= next.length) next.splice(index, 0, item);
  else next.unshift(item);
  return next;
}

function removeById<T extends { id: string }>(items: T[], id: string): { found: T | null; next: T[] } {
  const found = items.find((entry) => entry.id === id) ?? null;
  return { found, next: found ? items.filter((entry) => entry.id !== id) : items };
}

function shiftIsoDate(dateStr: string, deltaDays: number): string | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr);
  if (!m) return null;
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]) + deltaDays);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function diffIsoDays(fromDate: string, toDate: string): number | null {
  const [a, b] = [/^(\d{4})-(\d{2})-(\d{2})$/.exec(fromDate), /^(\d{4})-(\d{2})-(\d{2})$/.exec(toDate)];
  if (!a || !b) return null;
  return Math.round((Date.UTC(Number(b[1]), Number(b[2]) - 1, Number(b[3])) - Date.UTC(Number(a[1]), Number(a[2]) - 1, Number(a[3]))) / 86_400_000);
}

function inferFolderForMail(mail: MailMessage): string {
  const text = `${mail.labels.join(" ")} ${mail.subject}`.toLowerCase();
  if (mail.accountId === "acc-community" || text.includes("pantry") || text.includes("mutual aid")) return "Mutual Aid";
  if (text.includes("robotics") || text.includes("rover")) return "Robotics Club";
  if (text.includes("math 210") || text.includes("eigen")) return "MATH 210 Linear Algebra";
  if (text.includes("psyc 105") || text.includes("memory")) return "PSYC 105 Cognitive Psych";
  return "CS 201 Algorithms";
}

function isValidYmd(y: number, mo: number, d: number): boolean {
  const dt = new Date(y, mo, d);
  return mo >= 0 && mo <= 11 && d >= 1 && d <= 31 && dt.getFullYear() === y && dt.getMonth() === mo && dt.getDate() === d;
}
function to24h(hourRaw: number, meridiem?: string): string {
  const tag = meridiem?.toLowerCase();
  const h = tag === "pm" && hourRaw < 12 ? hourRaw + 12 : tag === "am" && hourRaw === 12 ? 0 : hourRaw;
  return String(Math.min(23, Math.max(0, h))).padStart(2, "0");
}

export type AddResourceInput = Omit<ResourceItem, "id" | "createdAt" | "updatedAt"> &
  Partial<Pick<ResourceItem, "id" | "createdAt" | "updatedAt">>;
export interface SendNewMailInput { accountId: string; toEmail: string; subject: string; body: string; }

export function addResource(input: AddResourceInput): ResourceItem {
  const now = new Date().toISOString();
  const item: ResourceItem = { ...input, id: input.id ?? nextId("res"), createdAt: input.createdAt ?? now, updatedAt: input.updatedAt ?? now };
  const s = getState();
  commit({ ...s, resources: [item, ...s.resources] });
  return item;
}
export function updateResource(id: string, patch: Partial<Omit<ResourceItem, "id">>): ResourceItem | null {
  const s = getState();
  const target = s.resources.find((r) => r.id === id);
  if (!target) return null;
  const updated: ResourceItem = { ...target, ...patch, id: target.id, updatedAt: new Date().toISOString() };
  commit({ ...s, resources: mapById(s.resources, id, () => updated) });
  return updated;
}
export const toggleResourceFavorite = (id: string): void => {
  const s = getState();
  commit({ ...s, resources: mapById(s.resources, id, (r) => ({ ...r, isFavorite: !r.isFavorite })) });
};
export const restoreResource = (item: ResourceItem, index?: number): void => {
  const s = getState();
  const resources = insertAt(s.resources, item, index);
  if (resources !== s.resources) commit({ ...s, resources });
};

export function upsertEvent(event: CalendarEvent): CalendarEvent {
  const s = getState();
  const exists = s.events.some((e) => e.id === event.id);
  commit({ ...s, events: exists ? mapById(s.events, event.id, () => event) : [...s.events, event] });
  return event;
}
export function upsertEventsBatch(incoming: CalendarEvent[]): number {
  if (incoming.length === 0) return 0;
  const s = getState();
  const map = new Map<string, CalendarEvent>(s.events.map((e) => [e.id, e]));
  for (const ev of incoming) map.set(ev.id, ev);
  commit({ ...s, events: Array.from(map.values()) });
  return incoming.length;
}
export const moveEventDate = (id: string, nextDate: string): void => {
  const s = getState();
  commit({
    ...s,
    events: mapById(s.events, id, (e) => {
      if (!e.endDate) return { ...e, date: nextDate };
      const delta = diffIsoDays(e.date, nextDate);
      return { ...e, date: nextDate, endDate: delta !== null ? shiftIsoDate(e.endDate, delta) ?? undefined : undefined };
    }),
  });
};
export const moveTimedEvent = (id: string, nextDate: string, startTime: string, endTime: string): void => {
  const s = getState();
  commit({ ...s, events: mapById(s.events, id, (e) => ({ ...e, date: nextDate, startTime, endTime, endDate: undefined })) });
};
export const toggleEventDone = (id: string): void => {
  const s = getState();
  commit({ ...s, events: mapById(s.events, id, (e) => ({ ...e, status: e.status === "done" ? "confirmed" : "done" })) });
};
export const restoreEvent = (event: CalendarEvent, index?: number): void => {
  const s = getState();
  const events = insertAt(s.events, event, index);
  if (events !== s.events) commit({ ...s, events });
};
export const updateCalendarPrefs = (patch: Partial<CalendarPrefs>): void => {
  const s = getState();
  commit({ ...s, calendarPrefs: { ...s.calendarPrefs, ...patch } });
};

const patchMail = (id: string, fn: (m: MailMessage) => MailMessage): void => {
  const s = getState();
  commit({ ...s, messages: mapById(s.messages, id, fn) });
};
export const toggleMailRead = (id: string, forceUnread?: boolean): void =>
  patchMail(id, (m) => ({ ...m, isUnread: typeof forceUnread === "boolean" ? forceUnread : !m.isUnread }));
export const toggleMailStar = (id: string): void => patchMail(id, (m) => ({ ...m, isStarred: !m.isStarred }));
export const archiveMail = (id: string): void => patchMail(id, (m) => ({ ...m, isArchived: true, isUnread: false }));
export const unarchiveMail = (id: string): void => patchMail(id, (m) => ({ ...m, isArchived: false }));
export const deleteMail = (id: string): MailMessage | null => {
  const { found, next } = removeById(getState().messages, id);
  if (found) commit({ ...getState(), messages: next });
  return found;
};
export const restoreMail = (message: MailMessage, index?: number): void => {
  const s = getState();
  const messages = insertAt(s.messages, message, index);
  if (messages !== s.messages) commit({ ...s, messages });
};
export const deleteResource = (id: string): ResourceItem | null => {
  const { found, next } = removeById(getState().resources, id);
  if (found) commit({ ...getState(), resources: next });
  return found;
};
export const deleteEvent = (id: string): CalendarEvent | null => {
  const { found, next } = removeById(getState().events, id);
  if (found) commit({ ...getState(), events: next });
  return found;
};
export function sendReply(mailId: string, body: string): MailReplyMessage | null {
  const trimmed = body.trim();
  const s = getState();
  const msg = trimmed ? s.messages.find((m) => m.id === mailId) : undefined;
  if (!msg) return null;
  const account = s.mailAccounts.find((a) => a.id === msg.accountId) ?? s.mailAccounts[0];
  const reply: MailReplyMessage = {
    id: nextId("rep"), fromName: "Alex Chen", fromEmail: account?.email ?? "alex.chen@oakridge.edu",
    dateIso: new Date().toISOString(), body: trimmed, isSelf: true,
  };
  patchMail(mailId, (m) => ({ ...m, isUnread: false, thread: [...m.thread, reply] }));
  return reply;
}
export function sendNewMail(input: SendNewMailInput): MailMessage {
  const s = getState();
  const account = s.mailAccounts.find((a) => a.id === input.accountId) ?? s.mailAccounts[0];
  const body = input.body.trim();
  const message: MailMessage = {
    id: nextId("mail"), accountId: account?.id ?? input.accountId, fromName: "Alex Chen",
    fromEmail: account?.email ?? "alex.chen@oakridge.edu", toEmail: input.toEmail.trim(),
    subject: input.subject.trim() || "(No subject)", dateIso: new Date().toISOString(),
    preview: body.replace(/\s+/g, " ").slice(0, 120), body,
    isUnread: false, isStarred: false, isArchived: false, labels: ["Sent"], attachments: [], thread: [],
  };
  commit({ ...s, messages: [message, ...s.messages] });
  return message;
}
export const markAllRead = (accountId?: string): void => {
  const s = getState();
  commit({ ...s, messages: s.messages.map((m) => ((!accountId || m.accountId === accountId) && !m.isArchived ? { ...m, isUnread: false } : m)) });
};

export function saveAttachmentToResources(mail: MailMessage, att: MailAttachment, folder?: string): ResourceItem {
  const dotIdx = att.filename.lastIndexOf(".");
  const baseTitle = (dotIdx > 0 ? att.filename.slice(0, dotIdx) : att.filename).replace(/[-_]+/g, " ").trim() || att.filename;
  const existing = getState().resources.find((r) => r.sourceMailId === mail.id && r.kind === att.resourceKind && r.title.toLowerCase() === baseTitle.toLowerCase());
  if (existing) return existing;
  return addResource({
    title: baseTitle, kind: att.resourceKind, folder: folder ?? inferFolderForMail(mail), tags: ["from-mail", att.resourceKind],
    isFavorite: false, excerpt: att.previewText.replace(/\s+/g, " ").slice(0, 140), content: att.previewText,
    slides: att.slides, sheet: att.sheet, imageDataUrl: att.imageDataUrl, sourceMailId: mail.id,
    fileSizeLabel: att.sizeLabel, mimeType: att.mimeType,
  });
}

export function buildEventDraftFromMail(mail: MailMessage): CalendarEvent {
  if (mail.suggestedEvent) {
    const se = mail.suggestedEvent;
    return {
      id: nextId("evt"), title: se.title, date: se.date, startTime: se.startTime, endTime: se.endTime, location: se.location,
      category: se.category, color: CATEGORY_COLOR_MAP[se.category], status: "confirmed",
      notes: `From ${mail.fromName}: ${mail.preview}`, sourceMailId: mail.id,
    };
  }
  const text = `${mail.subject}\n${mail.body}`;
  let date = offsetDateIso(1);
  const isoMatch = /\b(\d{4})-(\d{2})-(\d{2})\b/.exec(text);
  if (isoMatch && isValidYmd(Number(isoMatch[1]), Number(isoMatch[2]) - 1, Number(isoMatch[3]))) date = isoMatch[0];
  else {
    const mdMatch = /\b(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t|tember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\s+(\d{1,2})\b/i.exec(text);
    const [yr, month, day] = [new Date().getFullYear(), mdMatch?.[1] ? MONTH_INDEX[mdMatch[1].toLowerCase()] : undefined, Number(mdMatch?.[2] ?? 0)];
    if (typeof month === "number" && isValidYmd(yr, month, day)) date = `${yr}-${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
  }
  const timeMatch = /\b(\d{1,2})(?::(\d{2}))?\s*(am|pm)?\s*[–-]\s*(\d{1,2})(?::(\d{2}))?\s*(am|pm)?\b/i.exec(text.replace(/\b\d{4}-\d{2}-\d{2}\b/g, " "));
  const hasTimeHint = Boolean(timeMatch && (timeMatch[2] || timeMatch[3] || timeMatch[5] || timeMatch[6]));
  const [sh, eh, endMer] = [Number(timeMatch?.[1] ?? 0), Number(timeMatch?.[4] ?? 0), timeMatch?.[6]?.toLowerCase()];
  const startMer = timeMatch?.[3]?.toLowerCase() ?? (endMer && (eh === 12 ? sh === 12 : sh <= eh || sh === 12) ? endMer : undefined);
  const locMatch = /(?:location|room|in|at)\s*[: ]\s*([A-Z][A-Za-z0-9 ]{2,34}?)(?=[.,\n]|$)/.exec(mail.body);
  const category: CalendarCategory = mail.accountId === "acc-community" ? "community" : "personal";
  return {
    id: nextId("evt"), title: mail.subject.slice(0, 80), date,
    startTime: hasTimeHint && timeMatch?.[1] ? `${to24h(sh, startMer)}:${timeMatch[2] ?? "00"}` : undefined,
    endTime: hasTimeHint && timeMatch?.[4] ? `${to24h(eh, endMer ?? timeMatch[3])}:${timeMatch[5] ?? "00"}` : undefined,
    location: locMatch?.[1]?.trim(), category, color: CATEGORY_COLOR_MAP[category],
    status: "provisional", notes: mail.preview, sourceMailId: mail.id,
  };
}

export const resetDemoData = (): void => commit(cloneSeedState());
export function importWorkspaceState(next: WorkspaceState): boolean {
  if (!isValidWorkspaceState(next)) return false;
  commit(structuredClone(next));
  return true;
}
export const workspaceActions = {
  addResource, updateResource, toggleResourceFavorite, deleteResource, restoreResource,
  upsertEvent, upsertEventsBatch, moveEventDate, moveTimedEvent, toggleEventDone, deleteEvent, restoreEvent, updateCalendarPrefs,
  toggleMailRead, toggleMailStar, archiveMail, unarchiveMail, deleteMail, restoreMail, sendReply, sendNewMail, markAllRead,
  saveAttachmentToResources, buildEventDraftFromMail, importWorkspaceState, resetDemoData,
};
