import { computeExcerpt } from "../components/Resources/resourceHelpers";
import { SEED_CALENDAR_PREFS, SEED_EVENTS } from "../data/seedCalendar";
import { SEED_MAIL_ACCOUNTS, SEED_MESSAGES } from "../data/seedMail";
import { SEED_RESOURCES } from "../data/seedResources";
import { isValidWorkspaceState } from "../lib/workspaceBackup";
import type {
  CalendarEvent, CalendarPrefs,
  MailAttachment, MailMessage, MailReplyMessage, ResourceItem, WorkspaceState,
} from "../types";
import { parseMailEventDraft } from "./mailDraftParser";
import {
  restoreEventLinks, restoreResourceLinks, saveMailAttachmentIntoState,
  syncResourceEventLinks, syncResourceEventLinksBatch, unlinkEventFromResources, unlinkResourceFromEvents,
} from "./workspaceLinks";

export const WORKSPACE_STORAGE_KEY = "cosmo-folio.workspace.v1";
const WORKSPACE_VERSION = 1;
type Listener = () => void;
const listeners = new Set<Listener>();
let memoryState: WorkspaceState | null = null;
let storageListenerAttached = false;
let idSeq = 1;
const nextId = (prefix: string): string => `${prefix}-${Date.now().toString(36)}-${(idSeq += 1)}`;
const getSafeStorage = (): Storage | null => {
  try { return typeof window !== "undefined" && window.localStorage ? window.localStorage : null; }
  catch { return null; }
};
const cloneSeedState = (): WorkspaceState => ({
  version: WORKSPACE_VERSION,
  resources: structuredClone(SEED_RESOURCES), events: structuredClone(SEED_EVENTS),
  mailAccounts: structuredClone(SEED_MAIL_ACCOUNTS), messages: structuredClone(SEED_MESSAGES),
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
  try {
    getSafeStorage()?.setItem(WORKSPACE_STORAGE_KEY, JSON.stringify(next));
  } catch {
    if (typeof window !== "undefined" && typeof window.dispatchEvent === "function" && typeof CustomEvent === "function") {
      window.dispatchEvent(new CustomEvent("folio:storage-error", { detail: "Could not save changes locally (browser storage full)." }));
    }
  }
  for (const listener of listeners) listener();
}
function handleCrossTabStorage(event: StorageEvent): void {
  const storage = getSafeStorage();
  if (storage && event.storageArea !== storage) return;
  if (event.key !== null && event.key !== WORKSPACE_STORAGE_KEY) return;
  if (event.key === null || !event.newValue) {
    memoryState = cloneSeedState();
  } else {
    try {
      const parsed: unknown = JSON.parse(event.newValue);
      if (!isValidWorkspaceState(parsed)) return;
      memoryState = parsed;
    } catch { return; }
  }
  for (const listener of listeners) listener();
}
export const getState = (): WorkspaceState => (memoryState ??= loadState());
export const subscribe = (listener: Listener): (() => void) => {
  listeners.add(listener);
  if (!storageListenerAttached && typeof window !== "undefined") {
    window.addEventListener("storage", handleCrossTabStorage);
    storageListenerAttached = true;
  }
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0 && storageListenerAttached && typeof window !== "undefined") {
      window.removeEventListener("storage", handleCrossTabStorage);
      storageListenerAttached = false;
    }
  };
};

function mapById<T extends { id: string }>(items: T[], id: string, fn: (x: T) => T): T[] {
  let changed = false;
  const next = items.map((entry) => {
    if (entry.id !== id) return entry;
    changed = true;
    return fn(entry);
  });
  return changed ? next : items;
}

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
  const nextKind = patch.kind ?? target.kind;
  const nextExcerpt =
    patch.excerpt === undefined && typeof patch.content === "string" && (nextKind === "note" || nextKind === "pdf")
      ? computeExcerpt(patch.content, (patch.title ?? target.title).trim() || target.excerpt)
      : patch.excerpt ?? target.excerpt;
  const updated: ResourceItem = { ...target, ...patch, excerpt: nextExcerpt, id: target.id, updatedAt: new Date().toISOString() };
  commit({ ...s, resources: mapById(s.resources, id, () => updated) });
  return updated;
}
export const toggleResourceFavorite = (id: string): void => {
  const s = getState();
  const resources = mapById(s.resources, id, (r) => ({ ...r, isFavorite: !r.isFavorite }));
  if (resources !== s.resources) commit({ ...s, resources });
};
export const restoreResource = (item: ResourceItem, index?: number, extraEventIds?: ReadonlyArray<string>): void => {
  const s = getState();
  const resources = insertAt(s.resources, item, index);
  if (resources !== s.resources) commit({ ...s, resources, events: restoreResourceLinks(s.events, item, extraEventIds) });
};

export function upsertEvent(event: CalendarEvent): CalendarEvent {
  const s = getState();
  const prev = s.events.find((e) => e.id === event.id);
  const events = prev ? mapById(s.events, event.id, () => event) : [...s.events, event];
  const resources = syncResourceEventLinks(s.resources, event.id, prev?.linkedResourceId, event.linkedResourceId);
  commit({ ...s, events, resources });
  return event;
}
export function upsertEventsBatch(incoming: CalendarEvent[]): number {
  if (incoming.length === 0) return 0;
  const s = getState();
  const map = new Map<string, CalendarEvent>(s.events.map((e) => [e.id, e]));
  for (const ev of incoming) map.set(ev.id, ev);
  const resources = syncResourceEventLinksBatch(s.resources, s.events, incoming);
  commit({ ...s, events: Array.from(map.values()), resources });
  return incoming.length;
}
const patchEvent = (id: string, fn: (e: CalendarEvent) => CalendarEvent): void => {
  const s = getState();
  const events = mapById(s.events, id, fn);
  if (events !== s.events) commit({ ...s, events });
};
export const moveEventDate = (id: string, nextDate: string): void =>
  patchEvent(id, (e) => {
    if (!e.endDate) return { ...e, date: nextDate };
    const delta = diffIsoDays(e.date, nextDate);
    return { ...e, date: nextDate, endDate: delta !== null ? shiftIsoDate(e.endDate, delta) ?? undefined : undefined };
  });
export const moveTimedEvent = (id: string, nextDate: string, startTime: string, endTime: string): void =>
  patchEvent(id, (e) => ({ ...e, date: nextDate, startTime, endTime, endDate: undefined }));
export const toggleEventDone = (id: string): void =>
  patchEvent(id, (e) => ({ ...e, status: e.status === "done" ? "confirmed" : "done" }));
export const restoreEvent = (event: CalendarEvent, index?: number, extraResourceIds?: ReadonlyArray<string>): void => {
  const s = getState();
  const events = insertAt(s.events, event, index);
  if (events !== s.events) commit({ ...s, events, resources: restoreEventLinks(s.resources, event, extraResourceIds) });
};
export const updateCalendarPrefs = (patch: Partial<CalendarPrefs>): void => {
  const s = getState();
  commit({ ...s, calendarPrefs: { ...s.calendarPrefs, ...patch } });
};

const patchMail = (id: string, fn: (m: MailMessage) => MailMessage): void => {
  const s = getState();
  const messages = mapById(s.messages, id, fn);
  if (messages !== s.messages) commit({ ...s, messages });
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
  const s = getState();
  const { found, next } = removeById(s.resources, id);
  if (found) commit({ ...s, resources: next, events: unlinkResourceFromEvents(s.events, id) });
  return found;
};
export const deleteEvent = (id: string): CalendarEvent | null => {
  const s = getState();
  const { found, next } = removeById(s.events, id);
  if (found) commit({ ...s, events: next, resources: unlinkEventFromResources(s.resources, id) });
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
  const s = getState();
  const result = saveMailAttachmentIntoState(s.resources, s.events, mail, att, () => nextId("res"), folder);
  if (result.changed) commit({ ...s, resources: result.resources, events: result.events });
  return result.item;
}

export function buildEventDraftFromMail(mail: MailMessage): CalendarEvent {
  return parseMailEventDraft(mail, getState().resources, nextId("evt"));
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
