import { CATEGORY_COLOR_MAP } from "../lib/categoryColors";
import { safeImageDataUrl } from "../lib/themedSvg";
import type { CalendarEvent, MailAttachment, MailMessage, ResourceItem } from "../types";
import { appendUniqueIds, inferFolderForMail, removeId } from "./mailDraftParser";

const dedupeIds = (ids: ReadonlyArray<string>): string[] => {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const id of ids) {
    if (id && !seen.has(id)) { seen.add(id); out.push(id); }
  }
  return out;
};

const toIdArray = (input?: string | ReadonlyArray<string>): string[] =>
  !input ? [] : typeof input === "string" ? [input] : dedupeIds(input);

export function attachmentResourceTitle(filename: string): string {
  const dotIdx = filename.lastIndexOf(".");
  const base = (dotIdx > 0 ? filename.slice(0, dotIdx) : filename).replace(/[-_]+/g, " ").trim();
  return base || filename;
}

export function getEventResourceIds(ev: Pick<CalendarEvent, "linkedResourceId" | "linkedResourceIds">): string[] {
  return dedupeIds([...(ev.linkedResourceIds ?? []), ...(ev.linkedResourceId ? [ev.linkedResourceId] : [])]);
}

export function withEventResourceIds(ev: CalendarEvent, ids: ReadonlyArray<string>): CalendarEvent {
  const deduped = dedupeIds(ids);
  return { ...ev, linkedResourceIds: deduped.length > 0 ? deduped : undefined, linkedResourceId: deduped[0] };
}

/** Match a saved resource to a mail attachment, surviving title renames via `sourceAttachmentId`. */
export function matchesSavedMailAttachment(res: ResourceItem, mailId: string, att: MailAttachment): boolean {
  if (res.sourceMailId !== mailId) return false;
  if (res.sourceAttachmentId) return res.sourceAttachmentId === att.id;
  return res.kind === att.resourceKind && res.title.toLowerCase() === attachmentResourceTitle(att.filename).toLowerCase();
}

export function syncResourceEventLinks(
  resources: ResourceItem[],
  eventId: string,
  prevResourceIds?: string | ReadonlyArray<string>,
  nextResourceIds?: string | ReadonlyArray<string>,
): ResourceItem[] {
  const prevSet = new Set(toIdArray(prevResourceIds));
  const nextSet = new Set(toIdArray(nextResourceIds));
  let changed = false;
  const updated = resources.map((r) => {
    const hasLink = Boolean(r.linkedEventIds?.includes(eventId));
    if (prevSet.has(r.id) && !nextSet.has(r.id) && hasLink) {
      changed = true;
      return { ...r, linkedEventIds: removeId(r.linkedEventIds, eventId) };
    }
    if (nextSet.has(r.id) && !hasLink) {
      changed = true;
      return { ...r, linkedEventIds: appendUniqueIds(r.linkedEventIds, [eventId]) };
    }
    return r;
  });
  return changed ? updated : resources;
}

export function linkResourceAndEvent(
  resources: ResourceItem[],
  events: CalendarEvent[],
  resourceId: string,
  eventId: string,
): { resources: ResourceItem[]; events: CalendarEvent[]; changed: boolean } {
  const res = resources.find((r) => r.id === resourceId);
  const ev = events.find((e) => e.id === eventId);
  if (!res || !ev) return { resources, events, changed: false };
  const evIds = getEventResourceIds(ev);
  const needEv = !evIds.includes(resourceId);
  const needRes = !res.linkedEventIds?.includes(eventId);
  if (!needEv && !needRes) return { resources, events, changed: false };
  return {
    events: needEv ? events.map((e) => (e.id === eventId ? withEventResourceIds(e, [...evIds, resourceId]) : e)) : events,
    resources: needRes ? resources.map((r) => (r.id === resourceId ? { ...r, linkedEventIds: appendUniqueIds(r.linkedEventIds, [eventId]) } : r)) : resources,
    changed: true,
  };
}

export function unlinkResourceAndEvent(
  resources: ResourceItem[],
  events: CalendarEvent[],
  resourceId: string,
  eventId: string,
): { resources: ResourceItem[]; events: CalendarEvent[]; changed: boolean } {
  const res = resources.find((r) => r.id === resourceId);
  const ev = events.find((e) => e.id === eventId);
  const evIds = ev ? getEventResourceIds(ev) : [];
  const needEv = evIds.includes(resourceId);
  const needRes = Boolean(res?.linkedEventIds?.includes(eventId));
  if (!needEv && !needRes) return { resources, events, changed: false };
  return {
    events: needEv ? events.map((e) => (e.id === eventId ? withEventResourceIds(e, evIds.filter((id) => id !== resourceId)) : e)) : events,
    resources: needRes ? resources.map((r) => (r.id === resourceId ? { ...r, linkedEventIds: removeId(r.linkedEventIds, eventId) } : r)) : resources,
    changed: true,
  };
}

export function mergeImportedIcsEvents(
  existing: ReadonlyArray<CalendarEvent>,
  imported: ReadonlyArray<CalendarEvent>,
): CalendarEvent[] {
  const prevById = new Map(existing.map((ev) => [ev.id, ev]));
  return imported.map((ev) => {
    const prev = prevById.get(ev.id);
    if (!prev) { prevById.set(ev.id, ev); return ev; }
    const mergedIds = dedupeIds([...getEventResourceIds(ev), ...getEventResourceIds(prev)]);
    const color = ev.category === prev.category && ev.color === CATEGORY_COLOR_MAP[ev.category] ? prev.color : ev.color;
    const status = prev.status === "done" && ev.status === "confirmed" ? "done" : ev.status;
    const merged = withEventResourceIds({ ...ev, color, status, sourceMailId: ev.sourceMailId ?? prev.sourceMailId }, mergedIds);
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
    const prevIds = prev ? getEventResourceIds(prev) : [];
    const nextIds = getEventResourceIds(ev);
    if (prevIds.length > 0 || nextIds.length > 0) next = syncResourceEventLinks(next, ev.id, prevIds, nextIds);
    currentById.set(ev.id, ev);
  }
  return next;
}

export function unlinkEventFromResources(resources: ResourceItem[], eventId: string): ResourceItem[] {
  if (!resources.some((r) => r.linkedEventIds?.includes(eventId))) return resources;
  return resources.map((r) => (r.linkedEventIds?.includes(eventId) ? { ...r, linkedEventIds: removeId(r.linkedEventIds, eventId) } : r));
}

export function restoreEventLinks(resources: ResourceItem[], event: CalendarEvent, extraResourceIds?: ReadonlyArray<string>): ResourceItem[] {
  const targetIds = new Set<string>([...(extraResourceIds ?? []), ...getEventResourceIds(event)]);
  if (targetIds.size === 0) return resources;
  return resources.map((r) => (targetIds.has(r.id) ? { ...r, linkedEventIds: appendUniqueIds(r.linkedEventIds, [event.id]) } : r));
}

export function unlinkResourceFromEvents(events: CalendarEvent[], resourceId: string): CalendarEvent[] {
  let changed = false;
  const next = events.map((ev) => {
    const ids = getEventResourceIds(ev);
    if (!ids.includes(resourceId)) return ev;
    changed = true;
    return withEventResourceIds(ev, ids.filter((id) => id !== resourceId));
  });
  return changed ? next : events;
}

export function restoreResourceLinks(events: CalendarEvent[], resource: ResourceItem, extraEventIds?: ReadonlyArray<string>): CalendarEvent[] {
  const targetIds = new Set<string>(extraEventIds ?? resource.linkedEventIds ?? []);
  if (targetIds.size === 0) return events;
  let changed = false;
  const next = events.map((ev) => {
    if (!targetIds.has(ev.id)) return ev;
    const ids = getEventResourceIds(ev);
    if (ids.includes(resource.id)) return ev;
    changed = true;
    return withEventResourceIds(ev, [...ids, resource.id]);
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
  const matchingEventIds = events.filter((ev) => ev.sourceMailId === mail.id).map((ev) => ev.id);
  const existing = resources.find((r) => matchesSavedMailAttachment(r, mail.id, att));
  const linkEvents = (resId: string): { nextEvents: CalendarEvent[]; patched: boolean } => {
    let patched = false;
    const nextEvents = events.map((ev) => {
      if (ev.sourceMailId !== mail.id) return ev;
      const ids = getEventResourceIds(ev);
      if (ids.includes(resId)) return ev;
      patched = true;
      return withEventResourceIds(ev, [...ids, resId]);
    });
    return { nextEvents: patched ? nextEvents : events, patched };
  };
  if (existing) {
    const mergedEventIds = appendUniqueIds(existing.linkedEventIds, matchingEventIds);
    const needsRes = !existing.sourceAttachmentId || (mergedEventIds?.length ?? 0) !== (existing.linkedEventIds?.length ?? 0);
    const { nextEvents, patched } = linkEvents(existing.id);
    if (!needsRes && !patched) return { item: existing, resources, events, changed: false };
    const updated: ResourceItem = needsRes
      ? { ...existing, sourceAttachmentId: existing.sourceAttachmentId ?? att.id, linkedEventIds: mergedEventIds, updatedAt: new Date().toISOString() }
      : existing;
    return { item: updated, resources: needsRes ? resources.map((r) => (r.id === existing.id ? updated : r)) : resources, events: nextEvents, changed: true };
  }
  const now = new Date().toISOString();
  const item: ResourceItem = {
    id: createResourceId(), title: attachmentResourceTitle(att.filename), kind: att.resourceKind,
    folder: folder ?? inferFolderForMail(mail, resources.map((r) => r.folder)),
    tags: ["from-mail", att.resourceKind], isFavorite: false,
    excerpt: att.previewText.replace(/\s+/g, " ").slice(0, 140), content: att.previewText,
    slides: att.slides, sheet: att.sheet, imageDataUrl: safeImageDataUrl(att.imageDataUrl),
    sourceMailId: mail.id, sourceAttachmentId: att.id,
    linkedEventIds: appendUniqueIds(undefined, matchingEventIds),
    fileSizeLabel: att.sizeLabel, mimeType: att.mimeType, createdAt: now, updatedAt: now,
  };
  return { item, resources: [item, ...resources], events: linkEvents(item.id).nextEvents, changed: true };
}

/** Merge a folder pack non-destructively by ID, preserving existing resource-event links. */
export function mergeFolderPackIntoState(
  stateResources: ResourceItem[],
  stateEvents: CalendarEvent[],
  packResources: ResourceItem[],
  packEvents: CalendarEvent[],
): { resources: ResourceItem[]; events: CalendarEvent[] } {
  const resMap = new Map<string, ResourceItem>(stateResources.map((r) => [r.id, r]));
  for (const incomingRes of packResources) {
    const prevRes = resMap.get(incomingRes.id);
    const cloned = structuredClone(incomingRes);
    if (prevRes?.linkedEventIds?.length) {
      cloned.linkedEventIds = dedupeIds([...(cloned.linkedEventIds ?? []), ...prevRes.linkedEventIds]);
    }
    resMap.set(cloned.id, cloned);
  }
  const evMap = new Map<string, CalendarEvent>(stateEvents.map((e) => [e.id, e]));
  const normalizedEvents: CalendarEvent[] = [];
  for (const incomingEv of packEvents) {
    const prevEv = evMap.get(incomingEv.id);
    const cloned = structuredClone(incomingEv);
    const mergedIds = prevEv
      ? [...getEventResourceIds(cloned), ...getEventResourceIds(prevEv)]
      : getEventResourceIds(cloned);
    const merged = withEventResourceIds(cloned, mergedIds);
    evMap.set(merged.id, merged);
    normalizedEvents.push(merged);
  }
  for (const incomingRes of packResources) {
    const res = resMap.get(incomingRes.id);
    if (!res?.linkedEventIds?.length) continue;
    for (const evId of res.linkedEventIds) {
      const ev = evMap.get(evId);
      if (!ev) continue;
      const evIds = getEventResourceIds(ev);
      if (!evIds.includes(res.id)) evMap.set(evId, withEventResourceIds(ev, [...evIds, res.id]));
    }
  }
  return {
    resources: syncResourceEventLinksBatch(Array.from(resMap.values()), stateEvents, normalizedEvents),
    events: Array.from(evMap.values()),
  };
}
