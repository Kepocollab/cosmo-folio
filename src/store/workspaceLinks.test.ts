import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { exportEventsToIcs, parseIcsToEvents } from "../lib/ics";
import { captureWorkspaceSnapshot } from "./undoHistory";
import { mergeImportedIcsEvents } from "./workspaceLinks";
import {
  WORKSPACE_STORAGE_KEY,
  buildEventDraftFromMail,
  deleteEvent,
  deleteResource,
  getState,
  resetDemoData,
  restoreResource,
  restoreWorkspaceSnapshot,
  saveAttachmentToResources,
  subscribe,
  updateResource,
  upsertEvent,
  upsertEventsBatch,
} from "./workspaceStore";

describe("workspaceStore link integrity & cross-tab storage sync", () => {
  beforeEach(() => {
    resetDemoData();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("cleans dangling bidirectional links on delete and restores them on undo", () => {
    const mail = getState().messages.find((m) => m.id === "mail-cs201-officehours");
    expect(mail).toBeDefined();
    if (!mail) return;

    const draft = buildEventDraftFromMail(mail);
    upsertEvent(draft);
    const saved = saveAttachmentToResources(mail, mail.attachments[0]);
    expect(saved).not.toBeNull();
    if (!saved) return;
    expect(getState().events.find((e) => e.id === draft.id)?.linkedResourceId).toBe(saved.id);
    expect(getState().resources.find((r) => r.id === saved.id)?.linkedEventIds).toContain(draft.id);

    const beforeEventDelete = captureWorkspaceSnapshot(getState());
    const removedEvent = deleteEvent(draft.id);
    expect(removedEvent?.id).toBe(draft.id);
    expect(getState().resources.find((r) => r.id === saved.id)?.linkedEventIds ?? []).not.toContain(draft.id);

    if (removedEvent) expect(restoreWorkspaceSnapshot(beforeEventDelete)).toBe(true);
    expect(getState().resources.find((r) => r.id === saved.id)?.linkedEventIds).toContain(draft.id);

    const removedRes = deleteResource(saved.id);
    expect(removedRes?.id).toBe(saved.id);
    expect(getState().events.find((e) => e.id === draft.id)?.linkedResourceId).toBeUndefined();

    if (removedRes) restoreResource(removedRes, 0, [draft.id]);
    expect(getState().events.find((e) => e.id === draft.id)?.linkedResourceId).toBe(saved.id);
  });

  it("keeps saved mail attachment deduplicated after renaming and syncs upsertEventsBatch links", () => {
    const mail = getState().messages.find((m) => m.id === "mail-cs201-officehours");
    expect(mail).toBeDefined();
    if (!mail) return;

    const saved = saveAttachmentToResources(mail, mail.attachments[0]);
    expect(saved).not.toBeNull();
    if (!saved) return;
    updateResource(saved.id, { title: "Renamed Midterm Sheet" });
    const countAfterFirst = getState().resources.length;
    const savedAgain = saveAttachmentToResources(mail, mail.attachments[0]);
    expect(savedAgain?.id).toBe(saved.id);
    expect(getState().resources).toHaveLength(countAfterFirst);

    upsertEventsBatch([
      {
        id: "evt-batch-linked",
        title: "Batch Study Block",
        date: "2026-06-01",
        category: "course",
        color: "blue",
        status: "confirmed",
        linkedResourceId: saved.id,
      },
    ]);
    expect(getState().resources.find((r) => r.id === saved.id)?.linkedEventIds).toContain("evt-batch-linked");

    // Duplicate event IDs inside one batch must not leave stale linkedEventIds on the intermediate resource.
    const resOther = getState().resources.find((r) => r.id !== saved.id);
    expect(resOther).toBeDefined();
    if (!resOther) return;
    upsertEventsBatch([
      { id: "evt-dup-batch", title: "First", date: "2026-06-02", category: "course", color: "blue", status: "confirmed", linkedResourceId: resOther.id },
      { id: "evt-dup-batch", title: "Second", date: "2026-06-02", category: "course", color: "blue", status: "confirmed", linkedResourceId: saved.id },
    ]);
    expect(getState().resources.find((r) => r.id === resOther.id)?.linkedEventIds ?? []).not.toContain("evt-dup-batch");
    expect(getState().resources.find((r) => r.id === saved.id)?.linkedEventIds).toContain("evt-dup-batch");
  });

  it("preserves linkedResourceId and sourceMailId across .ics export/re-import round-trips", () => {
    const mail = getState().messages.find((m) => m.id === "mail-cs201-officehours");
    expect(mail).toBeDefined();
    if (!mail) return;
    const saved = saveAttachmentToResources(mail, mail.attachments[0]);
    expect(saved).not.toBeNull();
    if (!saved) return;
    const draft = buildEventDraftFromMail(mail);
    upsertEvent(draft);

    const exported = exportEventsToIcs([draft]);
    const parsed = parseIcsToEvents(exported);
    expect(parsed[0].linkedResourceId).toBeUndefined();
    expect(parsed[0].sourceMailId).toBeUndefined();

    const merged = mergeImportedIcsEvents(getState().events, parsed);
    expect(merged[0].linkedResourceId).toBe(saved.id);
    expect(merged[0].sourceMailId).toBe(mail.id);

    const dupMerged = mergeImportedIcsEvents(getState().events, [parsed[0], { ...parsed[0], title: "Updated Title" }]);
    expect(dupMerged[1].title).toBe("Updated Title");
    expect(dupMerged[1].linkedResourceId).toBe(saved.id);
    expect(dupMerged[1].sourceMailId).toBe(mail.id);
  });

  it("syncs valid cross-tab storage events and ignores wrong keys, invalid payloads, or other storageAreas", () => {
    const listeners = new Set<(event: StorageEvent) => void>();
    const fakeLocalStorage = {
      getItem: () => null,
      setItem: () => {},
      removeItem: () => {},
      clear: () => {},
      key: () => null,
      length: 0,
    } as Storage;
    const fakeSessionStorage = { ...fakeLocalStorage } as Storage;
    const fakeWindow = {
      localStorage: fakeLocalStorage,
      addEventListener: (type: string, cb: EventListenerOrEventListenerObject) => {
        if (type === "storage" && typeof cb === "function") listeners.add(cb as (e: StorageEvent) => void);
      },
      removeEventListener: (type: string, cb: EventListenerOrEventListenerObject) => {
        if (type === "storage" && typeof cb === "function") listeners.delete(cb as (e: StorageEvent) => void);
      },
    };
    vi.stubGlobal("window", fakeWindow);

    const notify = vi.fn();
    const unsub = subscribe(notify);
    const dispatch = (evt: Partial<StorageEvent>) => {
      for (const fn of listeners) fn(evt as StorageEvent);
    };

    const nextState = structuredClone(getState());
    nextState.calendarPrefs = { weekStartsOn: 0, showWeekends: false };

    dispatch({ key: "other-key", newValue: JSON.stringify(nextState), storageArea: fakeLocalStorage });
    dispatch({ key: WORKSPACE_STORAGE_KEY, newValue: JSON.stringify(nextState), storageArea: fakeSessionStorage });
    dispatch({ key: WORKSPACE_STORAGE_KEY, newValue: "{bad-json", storageArea: fakeLocalStorage });
    dispatch({ key: WORKSPACE_STORAGE_KEY, newValue: JSON.stringify({ version: 99 }), storageArea: fakeLocalStorage });
    expect(notify).not.toHaveBeenCalled();

    dispatch({ key: WORKSPACE_STORAGE_KEY, newValue: JSON.stringify(nextState), storageArea: fakeLocalStorage });
    expect(notify).toHaveBeenCalledTimes(1);
    expect(getState().calendarPrefs).toEqual({ weekStartsOn: 0, showWeekends: false });

    dispatch({ key: WORKSPACE_STORAGE_KEY, newValue: null, storageArea: fakeLocalStorage });
    expect(notify).toHaveBeenCalledTimes(2);
    expect(getState().calendarPrefs).toEqual({ weekStartsOn: 1, showWeekends: true });

    unsub();
    expect(listeners.size).toBe(0);
  });
});
