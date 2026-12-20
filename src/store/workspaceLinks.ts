import { safeImageDataUrl } from "../lib/themedSvg";
import type {
  CalendarEvent,
  MailAttachment,
  MailMessage,
  ResourceItem,
} from "../types";
import { appendUniqueIds, inferFolderForMail, removeId } from "./mailDraftParser";

export function attachmentResourceTitle(filename: string): string {
  const dotIdx = filename.lastIndexOf(".");
  const base = (dotIdx > 0 ? filename.slice(0, dotIdx) : filename)
    .replace(/[-_]+/g, " ")
    .trim();
  return base || filename;
}

/** Match a saved resource to a mail attachment, surviving title renames via `sourceAttachmentId`. */
export function matchesSavedMailAttachment(
  res: ResourceItem,
  mailId: string,
  att: MailAttachment,
): boolean {
  if (res.sourceMailId !== mailId) return false;
  if (res.sourceAttachmentId) return res.sourceAttachmentId === att.id;
  const targetTitle = attachmentResourceTitle(att.filename).toLowerCase();
  return res.kind === att.resourceKind && res.title.toLowerCase() === targetTitle;
}

export function syncResourceEventLinks(
  resources: ResourceItem[],
  eventId: string,
  prevResourceId?: string,
  nextResourceId?: string,
): ResourceItem[] {
  if (prevResourceId === nextResourceId) {
    if (!nextResourceId) return resources;
    const target = resources.find((r) => r.id === nextResourceId);
    if (!target || target.linkedEventIds?.includes(eventId)) return resources;
  }
  return resources.map((r) => {
    if (prevResourceId && r.id === prevResourceId && prevResourceId !== nextResourceId) {
      return { ...r, linkedEventIds: removeId(r.linkedEventIds, eventId) };
    }
    if (nextResourceId && r.id === nextResourceId) {
      return { ...r, linkedEventIds: appendUniqueIds(r.linkedEventIds, [eventId]) };
    }
    return r;
  });
}

export function mergeImportedIcsEvents(
  existing: ReadonlyArray<CalendarEvent>,
  imported: ReadonlyArray<CalendarEvent>,
): CalendarEvent[] {
  const prevById = new Map(existing.map((ev) => [ev.id, ev]));
  return imported.map((ev) => {
    const prev = prevById.get(ev.id);
    const merged: CalendarEvent = prev
      ? {
          ...ev,
          linkedResourceId: ev.linkedResourceId ?? prev.linkedResourceId,
          sourceMailId: ev.sourceMailId ?? prev.sourceMailId,
        }
      : ev;
    prevById.set(merged.id, merged);
    return merged;
  });
}

export function syncResourceEventLinksBatch(
  resources: ResourceItem[],
  prevEvents: ReadonlyArray<CalendarEvent>,
  incoming: ReadonlyArray<CalendarEvent>,
): ResourceItem[] {
  const currentById = new Map(prevEvents.map((ev) => [ev.id, ev]));
  let next = resources;
  for (const ev of incoming) {
    const prev = currentById.get(ev.id);
    if (prev?.linkedResourceId || ev.linkedResourceId) {
      next = syncResourceEventLinks(next, ev.id, prev?.linkedResourceId, ev.linkedResourceId);
    }
    currentById.set(ev.id, ev);
  }
  return next;
}

export function unlinkEventFromResources(resources: ResourceItem[], eventId: string): ResourceItem[] {
  if (!resources.some((r) => r.linkedEventIds?.includes(eventId))) return resources;
  return resources.map((r) =>
    r.linkedEventIds?.includes(eventId)
      ? { ...r, linkedEventIds: removeId(r.linkedEventIds, eventId) }
      : r,
  );
}

export function restoreEventLinks(
  resources: ResourceItem[],
  event: CalendarEvent,
  extraResourceIds?: ReadonlyArray<string>,
): ResourceItem[] {
  const targetIds = new Set<string>(extraResourceIds ?? []);
  if (event.linkedResourceId) targetIds.add(event.linkedResourceId);
  if (targetIds.size === 0) return resources;
  return resources.map((r) =>
    targetIds.has(r.id)
      ? { ...r, linkedEventIds: appendUniqueIds(r.linkedEventIds, [event.id]) }
      : r,
  );
}

export function unlinkResourceFromEvents(events: CalendarEvent[], resourceId: string): CalendarEvent[] {
  if (!events.some((ev) => ev.linkedResourceId === resourceId)) return events;
  return events.map((ev) =>
    ev.linkedResourceId === resourceId ? { ...ev, linkedResourceId: undefined } : ev,
  );
}

export function restoreResourceLinks(
  events: CalendarEvent[],
  resource: ResourceItem,
  extraEventIds?: ReadonlyArray<string>,
): CalendarEvent[] {
  const targetIds = new Set<string>(extraEventIds ?? resource.linkedEventIds ?? []);
  if (targetIds.size === 0) return events;
  let changed = false;
  const next = events.map((ev) => {
    if (targetIds.has(ev.id) && !ev.linkedResourceId) {
      changed = true;
      return { ...ev, linkedResourceId: resource.id };
    }
    return ev;
  });
  return changed ? next : events;
}

export interface SaveAttachmentResult {
  item: ResourceItem;
  resources: ResourceItem[];
  events: CalendarEvent[];
  changed: boolean;
}

/** Save or deduplicate a mail attachment and keep Mail ↔ Calendar ↔ Resources links consistent. */
export function saveMailAttachmentIntoState(
  resources: ResourceItem[],
  events: CalendarEvent[],
  mail: MailMessage,
  att: MailAttachment,
  createResourceId: () => string,
  folder?: string,
): SaveAttachmentResult {
  const baseTitle = attachmentResourceTitle(att.filename);
  const matchingEvents = events.filter((ev) => ev.sourceMailId === mail.id);
  const matchingEventIds = matchingEvents.map((ev) => ev.id);
  const existing = resources.find((r) => matchesSavedMailAttachment(r, mail.id, att));

  if (existing) {
    const mergedEventIds = appendUniqueIds(existing.linkedEventIds, matchingEventIds);
    const needsIdBackfill = !existing.sourceAttachmentId;
    const needsResPatch =
      needsIdBackfill || (mergedEventIds?.length ?? 0) !== (existing.linkedEventIds?.length ?? 0);
    const needsEventPatch = matchingEvents.some((ev) => !ev.linkedResourceId);
    if (!needsResPatch && !needsEventPatch) {
      return { item: existing, resources, events, changed: false };
    }
    const updatedRes: ResourceItem = needsResPatch
      ? {
          ...existing,
          sourceAttachmentId: existing.sourceAttachmentId ?? att.id,
          linkedEventIds: mergedEventIds,
          updatedAt: new Date().toISOString(),
        }
      : existing;
    const nextResources = needsResPatch
      ? resources.map((r) => (r.id === existing.id ? updatedRes : r))
      : resources;
    const nextEvents = needsEventPatch
      ? events.map((ev) =>
          ev.sourceMailId === mail.id && !ev.linkedResourceId
            ? { ...ev, linkedResourceId: existing.id }
            : ev,
        )
      : events;
    return { item: updatedRes, resources: nextResources, events: nextEvents, changed: true };
  }

  const now = new Date().toISOString();
  const item: ResourceItem = {
    id: createResourceId(),
    title: baseTitle,
    kind: att.resourceKind,
    folder: folder ?? inferFolderForMail(mail),
    tags: ["from-mail", att.resourceKind],
    isFavorite: false,
    excerpt: att.previewText.replace(/\s+/g, " ").slice(0, 140),
    content: att.previewText,
    slides: att.slides,
    sheet: att.sheet,
    imageDataUrl: safeImageDataUrl(att.imageDataUrl),
    sourceMailId: mail.id,
    sourceAttachmentId: att.id,
    linkedEventIds: appendUniqueIds(undefined, matchingEventIds),
    fileSizeLabel: att.sizeLabel,
    mimeType: att.mimeType,
    createdAt: now,
    updatedAt: now,
  };
  const nextEvents = matchingEvents.some((ev) => !ev.linkedResourceId)
    ? events.map((ev) =>
        ev.sourceMailId === mail.id && !ev.linkedResourceId
          ? { ...ev, linkedResourceId: item.id }
          : ev,
      )
    : events;
  return { item, resources: [item, ...resources], events: nextEvents, changed: true };
}
