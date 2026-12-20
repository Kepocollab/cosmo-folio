import type { CalendarEvent, MailMessage, MailSuggestedEvent, ResourceItem, WorkspaceState } from "../types";
import { parseMailEventDraft } from "./mailDraftParser";
import { captureWorkspaceSnapshot } from "./undoHistory";
import { getEventResourceIds, saveMailAttachmentIntoState, syncResourceEventLinks, withEventResourceIds } from "./workspaceLinks";

export interface BulkMailSyncResult {
  snapshot: WorkspaceState;
  newlyFetchedIds: string[];
  newlyFiledResourceIds: string[];
  savedResources: ResourceItem[];
}

export interface BulkScheduleEntry {
  mail: MailMessage;
  suggested: MailSuggestedEvent;
}

export function computeBulkMailSyncState(
  state: WorkspaceState,
  incomingMessages: MailMessage[],
  createResourceId: () => string,
  accountId?: string | null,
): { nextState: WorkspaceState; changed: boolean; result: BulkMailSyncResult } {
  const snapshot = captureWorkspaceSnapshot(state);
  const existingIds = new Set(state.messages.map((m) => m.id));
  const toPrepend = incomingMessages.filter((m) => !existingIds.has(m.id) && (!accountId || m.accountId === accountId));
  const newlyFetchedIds = toPrepend.map((m) => m.id);
  const nextMessages = toPrepend.length > 0 ? [...toPrepend, ...state.messages] : state.messages;
  let nextResources = state.resources;
  let nextEvents = state.events;
  const newlyFiledResourceIds: string[] = [];
  const savedResources: ResourceItem[] = [];
  let changed = toPrepend.length > 0;

  for (const mail of nextMessages) {
    if (mail.isArchived || (accountId && mail.accountId !== accountId)) continue;
    for (const att of mail.attachments) {
      const prevCount = nextResources.length;
      const res = saveMailAttachmentIntoState(nextResources, nextEvents, mail, att, createResourceId);
      nextResources = res.resources;
      nextEvents = res.events;
      savedResources.push(res.item);
      if (res.changed) {
        if (nextResources.length > prevCount) newlyFiledResourceIds.push(res.item.id);
        changed = true;
      }
    }
  }

  return {
    nextState: { ...state, messages: nextMessages, resources: nextResources, events: nextEvents },
    changed,
    result: { snapshot, newlyFetchedIds, newlyFiledResourceIds, savedResources },
  };
}

export function computeBulkScheduleState(
  state: WorkspaceState,
  entries: ReadonlyArray<BulkScheduleEntry>,
  createEventId: () => string,
): { nextState: WorkspaceState; snapshot: WorkspaceState; createdEvents: CalendarEvent[] } {
  const snapshot = captureWorkspaceSnapshot(state);
  let nextEvents = state.events;
  let nextResources = state.resources;
  const createdEvents: CalendarEvent[] = [];

  for (const { mail, suggested } of entries) {
    const draft = parseMailEventDraft(mail, nextResources, createEventId(), suggested);
    const mailResIds = nextResources.filter((r) => r.sourceMailId === mail.id).map((r) => r.id);
    const linked = mailResIds.length > 0 ? withEventResourceIds(draft, [...getEventResourceIds(draft), ...mailResIds]) : draft;
    nextEvents = [...nextEvents, linked];
    nextResources = syncResourceEventLinks(nextResources, linked.id, [], getEventResourceIds(linked));
    createdEvents.push(linked);
  }

  return { nextState: { ...state, events: nextEvents, resources: nextResources }, snapshot, createdEvents };
}
