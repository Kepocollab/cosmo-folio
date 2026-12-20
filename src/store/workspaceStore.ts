import { diffIsoDays, shiftIsoDate } from "../lib/isoDate";
import { computeExcerpt, computeSpreadsheetExcerpt } from "../lib/textExcerpt";
import { isValidWorkspaceState } from "../lib/workspaceBackup";
import type {
  CalendarEvent, CalendarPrefs, MailAttachment, MailMessage, MailReplyMessage,
  MailSuggestedEvent, ResourceItem, UserProfile, WorkspaceState,
} from "../types";
import { parseMailEventDraft } from "./mailDraftParser";
import {
  WORKSPACE_STORAGE_KEY, WORKSPACE_VERSION, cloneSeedState, computeSlidesExcerpt,
  dispatchStorageError, getSafeStorage, loadWorkspaceState, nextId, resolveSender, sameIdList,
} from "./storeHelpers";
import { captureWorkspaceSnapshot, insertAt, mapById, removeById } from "./undoHistory";
import {
  getEventResourceIds, linkResourceAndEvent, mergeFolderPackIntoState, restoreResourceLinks,
  saveMailAttachmentIntoState, syncResourceEventLinks, syncResourceEventLinksBatch,
  unlinkEventFromResources, unlinkResourceAndEvent, unlinkResourceFromEvents, withEventResourceIds,
} from "./workspaceLinks";
import { computeBulkMailSyncState, computeBulkScheduleState, type BulkMailSyncResult, type BulkScheduleEntry } from "./workspaceMailSync";

export type { BulkMailSyncResult, BulkScheduleEntry };

export { WORKSPACE_STORAGE_KEY };
type Listener = () => void;
const listeners = new Set<Listener>();
let memoryState: WorkspaceState | null = null;
let storageListenerAttached = false;

function commit(next: WorkspaceState): boolean {
  const storage = getSafeStorage();
  if (storage) {
    try { storage.setItem(WORKSPACE_STORAGE_KEY, JSON.stringify(next)); }
    catch { dispatchStorageError("Could not save changes locally (browser storage full)."); return false; }
  }
  memoryState = next;
  for (const listener of listeners) listener();
  return true;
}
function handleCrossTabStorage(event: StorageEvent): void {
  const storage = getSafeStorage();
  if ((storage && event.storageArea !== storage) || (event.key !== null && event.key !== WORKSPACE_STORAGE_KEY)) return;
  if (event.key === null || !event.newValue) memoryState = cloneSeedState();
  else {
    try {
      const parsed: unknown = JSON.parse(event.newValue);
      if (!isValidWorkspaceState(parsed)) return;
      memoryState = parsed;
    } catch { return; }
  }
  for (const listener of listeners) listener();
}
export const getState = (): WorkspaceState => (memoryState ??= loadWorkspaceState());
export const subscribe = (listener: Listener): (() => void) => {
  listeners.add(listener);
  if (!storageListenerAttached && typeof window !== "undefined") { window.addEventListener("storage", handleCrossTabStorage); storageListenerAttached = true; }
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0 && storageListenerAttached && typeof window !== "undefined") { window.removeEventListener("storage", handleCrossTabStorage); storageListenerAttached = false; }
  };
};
const patchEvent = (id: string, fn: (e: CalendarEvent) => CalendarEvent): boolean => {
  const s = getState(); const events = mapById(s.events, id, fn); return events !== s.events ? commit({ ...s, events }) : false;
};
const patchMail = (id: string, fn: (m: MailMessage) => MailMessage): boolean => {
  const s = getState(); const messages = mapById(s.messages, id, fn); return messages !== s.messages ? commit({ ...s, messages }) : false;
};

export type AddResourceInput = Omit<ResourceItem, "id" | "createdAt" | "updatedAt"> & Partial<Pick<ResourceItem, "id" | "createdAt" | "updatedAt">>;
export interface SendNewMailInput { accountId: string; toEmail: string; subject: string; body: string; attachments?: MailAttachment[]; }
export interface MailBundleResult { snapshot: WorkspaceState; savedResources: ResourceItem[]; createdEvents: CalendarEvent[]; }
export interface FolderPackInput { folder: string; resources: ResourceItem[]; events: CalendarEvent[]; }

export function addResource(input: AddResourceInput): ResourceItem | null {
  const s = getState(); const now = new Date().toISOString();
  const item: ResourceItem = { ...input, id: input.id ?? nextId("res"), createdAt: input.createdAt ?? now, updatedAt: input.updatedAt ?? now };
  return commit({ ...s, resources: [item, ...s.resources] }) ? item : null;
}
export function updateResource(id: string, patch: Partial<Omit<ResourceItem, "id">>): ResourceItem | null {
  const s = getState(); const target = s.resources.find((r) => r.id === id);
  if (!target) return null;
  const nextKind = patch.kind ?? target.kind;
  const fallback = (patch.title ?? target.title).trim() || target.excerpt;
  const nextExcerpt = patch.excerpt !== undefined ? patch.excerpt
    : typeof patch.content === "string" && (nextKind === "note" || nextKind === "pdf") ? computeExcerpt(patch.content, fallback)
    : patch.sheet !== undefined && nextKind === "spreadsheet" ? computeSpreadsheetExcerpt(patch.sheet, fallback)
    : patch.slides !== undefined && nextKind === "slides" ? computeSlidesExcerpt(patch.slides, fallback)
    : target.excerpt;
  const updated: ResourceItem = { ...target, ...patch, excerpt: nextExcerpt, id: target.id, updatedAt: new Date().toISOString() };
  return commit({ ...s, resources: mapById(s.resources, id, () => updated) }) ? updated : null;
}
export const toggleResourceFavorite = (id: string): boolean => {
  const s = getState(); const resources = mapById(s.resources, id, (r) => ({ ...r, isFavorite: !r.isFavorite }));
  return resources !== s.resources ? commit({ ...s, resources }) : false;
};
export const deleteResource = (id: string): ResourceItem | null => {
  const s = getState(); const { found, next } = removeById(s.resources, id);
  return found && commit({ ...s, resources: next, events: unlinkResourceFromEvents(s.events, id) }) ? found : null;
};
export const restoreResource = (item: ResourceItem, index?: number, extraEventIds?: ReadonlyArray<string>): boolean => {
  const s = getState(); const resources = insertAt(s.resources, item, index);
  return resources !== s.resources ? commit({ ...s, resources, events: restoreResourceLinks(s.events, item, extraEventIds) }) : false;
};
export function upsertEvent(event: CalendarEvent): CalendarEvent | null {
  const s = getState(); const prev = s.events.find((e) => e.id === event.id);
  const onlyPrimaryChanged = Boolean(prev) && sameIdList(event.linkedResourceIds, prev?.linkedResourceIds) && event.linkedResourceId !== prev?.linkedResourceId;
  const nextIds = onlyPrimaryChanged ? (event.linkedResourceId ? [event.linkedResourceId] : []) : getEventResourceIds(event);
  const normalized = withEventResourceIds(event, nextIds);
  const events = prev ? mapById(s.events, normalized.id, () => normalized) : [...s.events, normalized];
  const resources = syncResourceEventLinks(s.resources, normalized.id, prev ? getEventResourceIds(prev) : [], getEventResourceIds(normalized));
  return commit({ ...s, events, resources }) ? normalized : null;
}
export function upsertEventsBatch(incoming: CalendarEvent[]): number {
  if (incoming.length === 0) return 0;
  const s = getState(); const normalized = incoming.map((ev) => withEventResourceIds(ev, getEventResourceIds(ev)));
  const map = new Map<string, CalendarEvent>(s.events.map((e) => [e.id, e]));
  for (const ev of normalized) map.set(ev.id, ev);
  return commit({ ...s, events: Array.from(map.values()), resources: syncResourceEventLinksBatch(s.resources, s.events, normalized) }) ? normalized.length : 0;
}
export const moveEventDate = (id: string, nextDate: string, fromIso?: string): boolean =>
  patchEvent(id, (e) => {
    const delta = diffIsoDays(fromIso ?? e.date, nextDate);
    if (delta === null && (fromIso || e.endDate)) return e;
    if (delta !== null && (fromIso || e.endDate)) {
      const shiftedStart = shiftIsoDate(e.date, delta);
      return shiftedStart ? { ...e, date: shiftedStart, endDate: e.endDate ? shiftIsoDate(e.endDate, delta) ?? undefined : undefined } : e;
    }
    return { ...e, date: nextDate, endDate: undefined };
  });
export const moveTimedEvent = (id: string, nextDate: string, startTime: string, endTime: string): boolean =>
  patchEvent(id, (e) => {
    if (e.endDate && e.endDate > e.date) {
      const delta = diffIsoDays(e.date, nextDate);
      if (delta === null) return e;
      const shiftedEnd = shiftIsoDate(e.endDate, delta);
      return { ...e, date: nextDate, startTime, endTime, endDate: shiftedEnd && shiftedEnd > nextDate ? shiftedEnd : undefined };
    }
    return { ...e, date: nextDate, startTime, endTime, endDate: undefined };
  });
export const toggleEventDone = (id: string): boolean => patchEvent(id, (e) => ({ ...e, status: e.status === "done" ? "confirmed" : "done" }));
export const deleteEvent = (id: string): CalendarEvent | null => {
  const s = getState(); const { found, next } = removeById(s.events, id);
  return found && commit({ ...s, events: next, resources: unlinkEventFromResources(s.resources, id) }) ? found : null;
};
export const linkResourceToEvent = (resourceId: string, eventId: string): boolean => {
  const s = getState(); const res = linkResourceAndEvent(s.resources, s.events, resourceId, eventId);
  return res.changed ? commit({ ...s, resources: res.resources, events: res.events }) : false;
};
export const unlinkResourceFromEvent = (resourceId: string, eventId: string): boolean => {
  const s = getState(); const res = unlinkResourceAndEvent(s.resources, s.events, resourceId, eventId);
  return res.changed ? commit({ ...s, resources: res.resources, events: res.events }) : false;
};
export const updateCalendarPrefs = (patch: Partial<CalendarPrefs>): boolean => {
  const s = getState(); return commit({ ...s, calendarPrefs: { ...s.calendarPrefs, ...patch } });
};
export const updateUserProfile = (profile: UserProfile): boolean =>
  commit({ ...getState(), userProfile: { name: profile.name.trim(), email: profile.email.trim() } });
export const toggleMailRead = (id: string, forceUnread?: boolean): boolean =>
  patchMail(id, (m) => ({ ...m, isUnread: typeof forceUnread === "boolean" ? forceUnread : !m.isUnread }));
export const toggleMailStar = (id: string): boolean => patchMail(id, (m) => ({ ...m, isStarred: !m.isStarred }));
export const archiveMail = (id: string): boolean => patchMail(id, (m) => ({ ...m, isArchived: true, isUnread: false }));
export const unarchiveMail = (id: string): boolean => patchMail(id, (m) => ({ ...m, isArchived: false }));
export const deleteMail = (id: string): MailMessage | null => {
  const s = getState(); const { found, next } = removeById(s.messages, id);
  return found && commit({ ...s, messages: next }) ? found : null;
};
export const importMailMessage = (message: MailMessage): boolean => {
  const s = getState();
  const messages = s.messages.some((m) => m.id === message.id) ? mapById(s.messages, message.id, () => message) : [message, ...s.messages];
  return commit({ ...s, messages });
};
export function sendReply(mailId: string, body: string): MailReplyMessage | null {
  const trimmed = body.trim(); const s = getState();
  const msg = trimmed ? s.messages.find((m) => m.id === mailId) : undefined;
  if (!msg) return null;
  const sender = resolveSender(s, msg.accountId);
  const reply: MailReplyMessage = { id: nextId("rep"), fromName: sender.name, fromEmail: sender.email, dateIso: new Date().toISOString(), body: trimmed, isSelf: true };
  return commit({ ...s, messages: mapById(s.messages, mailId, (m) => ({ ...m, isUnread: false, thread: [...m.thread, reply] })) }) ? reply : null;
}
export function sendNewMail(input: SendNewMailInput): MailMessage | null {
  const s = getState(); const account = s.mailAccounts.find((a) => a.id === input.accountId) ?? s.mailAccounts[0];
  const sender = resolveSender(s, input.accountId); const body = input.body.trim();
  const message: MailMessage = {
    id: nextId("mail"), accountId: account?.id ?? input.accountId, fromName: sender.name, fromEmail: sender.email,
    toEmail: input.toEmail.trim(), subject: input.subject.trim() || "(No subject)", dateIso: new Date().toISOString(),
    preview: body.replace(/\s+/g, " ").slice(0, 120), body, isUnread: false, isStarred: false, isArchived: false,
    labels: ["Sent"], attachments: input.attachments ? structuredClone(input.attachments) : [], thread: [],
  };
  return commit({ ...s, messages: [message, ...s.messages] }) ? message : null;
}
export const markAllRead = (accountId?: string): boolean => {
  const s = getState(); let changed = false;
  const messages = s.messages.map((m) => {
    if ((!accountId || m.accountId === accountId) && !m.isArchived && m.isUnread) { changed = true; return { ...m, isUnread: false }; }
    return m;
  });
  return changed ? commit({ ...s, messages }) : false;
};
export function saveAttachmentToResources(mail: MailMessage, att: MailAttachment, folder?: string): ResourceItem | null {
  const s = getState();
  const result = saveMailAttachmentIntoState(s.resources, s.events, mail, att, () => nextId("res"), folder);
  if (!result.changed) return result.item;
  return commit({ ...s, resources: result.resources, events: result.events }) ? result.item : null;
}
export const buildEventDraftFromMail = (mail: MailMessage, suggestedOverride?: MailSuggestedEvent): CalendarEvent =>
  parseMailEventDraft(mail, getState().resources, nextId("evt"), suggestedOverride);
export function planMailBundle(mail: MailMessage, suggestedList: MailSuggestedEvent[]): MailBundleResult | null {
  const s = getState(); const snapshot = captureWorkspaceSnapshot(s);
  let [nextResources, nextEvents, changed] = [s.resources, s.events, false];
  const savedResources: ResourceItem[] = [];
  for (const att of mail.attachments) {
    const res = saveMailAttachmentIntoState(nextResources, nextEvents, mail, att, () => nextId("res"));
    [nextResources, nextEvents] = [res.resources, res.events];
    savedResources.push(res.item); if (res.changed) changed = true;
  }
  const savedIds = savedResources.map((r) => r.id); const createdEvents: CalendarEvent[] = [];
  for (const se of suggestedList) {
    const draft = parseMailEventDraft(mail, nextResources, nextId("evt"), se);
    const linked = savedIds.length > 0 ? withEventResourceIds(draft, [...getEventResourceIds(draft), ...savedIds]) : draft;
    nextEvents = [...nextEvents, linked];
    nextResources = syncResourceEventLinks(nextResources, linked.id, [], getEventResourceIds(linked));
    createdEvents.push(linked); changed = true;
  }
  return changed && commit({ ...s, resources: nextResources, events: nextEvents }) ? { snapshot, savedResources, createdEvents } : null;
}
export function syncAllMailAndAttachments(incomingMessages: MailMessage[], accountId?: string | null): BulkMailSyncResult | null {
  const { nextState, changed, result } = computeBulkMailSyncState(getState(), incomingMessages, () => nextId("res"), accountId);
  if (changed && !commit(nextState)) return null;
  return result;
}
export function scheduleDigestEventsBatch(entries: ReadonlyArray<BulkScheduleEntry>): { snapshot: WorkspaceState; createdEvents: CalendarEvent[] } | null {
  if (entries.length === 0) return null;
  const { nextState, snapshot, createdEvents } = computeBulkScheduleState(getState(), entries, () => nextId("evt"));
  return commit(nextState) ? { snapshot, createdEvents } : null;
}
export function importFolderPack(pack: FolderPackInput): boolean {
  if (pack.resources.length === 0 && pack.events.length === 0) return false;
  const s = getState();
  const merged = mergeFolderPackIntoState(s.resources, s.events, pack.resources, pack.events);
  const next: WorkspaceState = { ...s, resources: merged.resources, events: merged.events };
  return isValidWorkspaceState(next) ? commit(next) : false;
}
export const restoreWorkspaceSnapshot = (snapshot: WorkspaceState): boolean =>
  isValidWorkspaceState(snapshot) ? commit(captureWorkspaceSnapshot(snapshot)) : false;
export const startBlankWorkspace = (): boolean => {
  const s = getState();
  return commit({ version: WORKSPACE_VERSION, resources: [], events: [], messages: [], mailAccounts: s.mailAccounts, calendarPrefs: s.calendarPrefs, userProfile: s.userProfile });
};
export const resetDemoData = (): boolean => commit(cloneSeedState());
export const importWorkspaceState = (next: WorkspaceState): boolean =>
  isValidWorkspaceState(next) ? commit(structuredClone(next)) : false;
export const workspaceActions = {
  addResource, updateResource, toggleResourceFavorite, deleteResource, restoreResource,
  upsertEvent, upsertEventsBatch, moveEventDate, moveTimedEvent, toggleEventDone, deleteEvent,
  linkResourceToEvent, unlinkResourceFromEvent, updateCalendarPrefs, updateUserProfile,
  toggleMailRead, toggleMailStar, archiveMail, unarchiveMail, deleteMail, importMailMessage,
  sendReply, sendNewMail, markAllRead, saveAttachmentToResources, buildEventDraftFromMail,
  planMailBundle, syncAllMailAndAttachments, scheduleDigestEventsBatch, importFolderPack, restoreWorkspaceSnapshot, startBlankWorkspace, importWorkspaceState, resetDemoData,
};
