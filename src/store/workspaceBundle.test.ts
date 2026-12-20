import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { diffIsoDays, formatIsoCompact, formatShortDate, formatTimeClean, formatWeekdayShort, isValidIsoDate, nextBusinessDayIso, offsetDateIso, shiftIsoDate } from "../lib/isoDate";
import { computeSpreadsheetExcerpt } from "../lib/textExcerpt";
import type { CalendarEvent, MailMessage } from "../types";
import { getEventResourceIds, linkResourceAndEvent, mergeImportedIcsEvents, unlinkResourceAndEvent, withEventResourceIds } from "./workspaceLinks";
import {
  WORKSPACE_STORAGE_KEY, addResource, archiveMail, deleteResource, getState, importFolderPack,
  importMailMessage, linkResourceToEvent, markAllRead, moveEventDate, moveTimedEvent, planMailBundle,
  resetDemoData, restoreResource, restoreWorkspaceSnapshot, saveAttachmentToResources, sendNewMail, sendReply,
  startBlankWorkspace, subscribe, toggleEventDone, toggleMailRead, toggleMailStar, toggleResourceFavorite,
  unarchiveMail, unlinkResourceFromEvent, updateCalendarPrefs, updateResource, updateUserProfile, upsertEvent,
} from "./workspaceStore";

describe("workspaceStore N-to-N links, bundle undo & new actions", () => {
  beforeEach(() => { resetDemoData(); });
  afterEach(() => { vi.unstubAllGlobals(); });

  it("supports symmetric N-to-N linkedResourceIds with zero half-links and clean deletion promotion", () => {
    const r1 = getState().resources[0];
    const r2 = getState().resources[1];
    const ev: CalendarEvent = { id: "evt-nn", title: "Lab Review", date: "2026-06-01", category: "course", color: "blue", status: "confirmed" };
    upsertEvent(ev);

    expect(linkResourceToEvent("missing", ev.id)).toBe(false);
    expect(linkResourceToEvent(r1.id, "missing")).toBe(false);
    expect(linkResourceToEvent(r1.id, ev.id)).toBe(true);
    expect(linkResourceToEvent(r2.id, ev.id)).toBe(true);
    expect(linkResourceToEvent(r2.id, ev.id)).toBe(false);

    const linkedEv = getState().events.find((e) => e.id === ev.id);
    expect(linkedEv?.linkedResourceId).toBe(r1.id);
    expect(linkedEv?.linkedResourceIds).toEqual([r1.id, r2.id]);
    expect(getState().resources.find((r) => r.id === r1.id)?.linkedEventIds).toContain(ev.id);
    expect(getState().resources.find((r) => r.id === r2.id)?.linkedEventIds).toContain(ev.id);

    deleteResource(r1.id);
    const afterDel = getState().events.find((e) => e.id === ev.id);
    expect(afterDel?.linkedResourceId).toBe(r2.id);
    expect(afterDel?.linkedResourceIds).toEqual([r2.id]);

    expect(unlinkResourceFromEvent(r2.id, ev.id)).toBe(true);
    expect(getState().events.find((e) => e.id === ev.id)?.linkedResourceIds).toBeUndefined();
    expect(getState().events.find((e) => e.id === ev.id)?.linkedResourceId).toBeUndefined();

    const pure = withEventResourceIds(ev, ["a", "a", "b"]);
    expect(getEventResourceIds(pure)).toEqual(["a", "b"]);
    const half = linkResourceAndEvent(getState().resources, getState().events, r2.id, "no-evt");
    expect(half.changed).toBe(false);
    const un = unlinkResourceAndEvent(getState().resources, getState().events, r2.id, "no-evt");
    expect(un.changed).toBe(false);
  });

  it("preserves linkedResourceIds, sourceMailId, status done, and custom color on .ics merge", () => {
    const existing: CalendarEvent[] = [{
      id: "evt-1", title: "Lab", date: "2026-06-02", category: "course", color: "violet",
      status: "done", linkedResourceId: "r1", linkedResourceIds: ["r1", "r2"], sourceMailId: "m-1",
    }];
    const imported: CalendarEvent[] = [{
      id: "evt-1", title: "Lab Updated", date: "2026-06-03", category: "course", color: "blue", status: "confirmed",
    }];
    const [merged] = mergeImportedIcsEvents(existing, imported);
    expect(merged).toMatchObject({
      title: "Lab Updated", date: "2026-06-03", color: "violet", status: "done",
      linkedResourceId: "r1", linkedResourceIds: ["r1", "r2"], sourceMailId: "m-1",
    });
  });

  it("shifts multi-day events relative to fromIso without teleporting", () => {
    upsertEvent({ id: "evt-multi", title: "Retreat", date: "2026-05-10", endDate: "2026-05-13", category: "club", color: "violet", status: "confirmed" });
    moveEventDate("evt-multi", "2026-05-15", "2026-05-11");
    expect(getState().events.find((e) => e.id === "evt-multi")).toMatchObject({ date: "2026-05-14", endDate: "2026-05-17" });
    moveEventDate("evt-multi", "not-a-date", "2026-05-14");
    expect(getState().events.find((e) => e.id === "evt-multi")).toMatchObject({ date: "2026-05-14", endDate: "2026-05-17" });
  });

  it("bundles attachments and multiple events atomically with planMailBundle and restores snapshot", () => {
    const mail = getState().messages.find((m) => m.id === "mail-cs201-officehours");
    expect(mail).toBeDefined();
    if (!mail) return;
    const beforeCount = getState().events.length;
    const beforeResCount = getState().resources.length;
    const bundle = planMailBundle(mail, [
      { title: "Extra Office Hours", date: "2026-06-10", startTime: "13:00", endTime: "14:00", category: "course" },
      { title: "CS 201 Midterm Exam", date: "2026-06-20", startTime: "09:00", endTime: "11:00", category: "exam" },
    ]);
    expect(bundle).not.toBeNull();
    if (!bundle) return;
    expect(bundle.savedResources).toHaveLength(1);
    expect(bundle.createdEvents).toHaveLength(2);
    expect(getState().events).toHaveLength(beforeCount + 2);
    expect(getState().resources).toHaveLength(beforeResCount + 1);
    const savedId = bundle.savedResources[0].id;
    for (const ev of bundle.createdEvents) {
      expect(getState().events.find((e) => e.id === ev.id)?.linkedResourceIds).toContain(savedId);
      expect(getState().resources.find((r) => r.id === savedId)?.linkedEventIds).toContain(ev.id);
    }
    expect(restoreWorkspaceSnapshot(bundle.snapshot)).toBe(true);
    expect(getState().events).toHaveLength(beforeCount);
    expect(getState().resources).toHaveLength(beforeResCount);
  });

  it("supports userProfile, mail attachments, importMailMessage, blank workspace, and spreadsheet excerpts", () => {
    expect(updateUserProfile({ name: "Maya Patel", email: "maya@studio.org" })).toBe(true);
    const sent = sendNewMail({
      accountId: "acc-campus", toEmail: "a@b.org", subject: "Hi", body: "Attached.",
      attachments: [{ id: "att-x", filename: "notes.md", mimeType: "text/markdown", sizeLabel: "1 KB", resourceKind: "note", previewText: "Hello" }],
    });
    expect(sent).not.toBeNull();
    if (!sent) return;
    expect(sent).toMatchObject({ fromName: "Maya Patel", fromEmail: "maya@studio.org", labels: ["Sent"] });
    expect(sent.attachments).toHaveLength(1);
    const reply = sendReply(sent.id, "Follow-up");
    expect(reply).toMatchObject({ fromName: "Maya Patel", fromEmail: "maya@studio.org" });

    const imported: MailMessage = { ...sent, id: "mail-imp-1", subject: "Imported Notice", labels: [] };
    expect(importMailMessage(imported)).toBe(true);
    expect(getState().messages[0].id).toBe("mail-imp-1");

    const sheetRes = getState().resources.find((r) => r.kind === "spreadsheet");
    if (sheetRes) {
      const updated = updateResource(sheetRes.id, { sheet: { columns: ["A", "B", "C", "D"], rows: [["1", "2", "3", "4"]] } });
      expect(updated?.excerpt).toBe("1 row · A, B, C");
    }
    expect(computeSpreadsheetExcerpt(undefined, "Fallback")).toBe("Fallback");

    expect(startBlankWorkspace()).toBe(true);
    expect([getState().resources.length, getState().events.length, getState().messages.length]).toEqual([0, 0, 0]);
    expect(getState().userProfile).toEqual({ name: "Maya Patel", email: "maya@studio.org" });
  });

  it("provides accurate pure isoDate utilities", () => {
    expect(isValidIsoDate("2026-02-28")).toBe(true);
    expect(isValidIsoDate("2026-02-30")).toBe(false);
    expect(formatIsoCompact("2026-05-09")).toBe("20260509");
    expect(shiftIsoDate("2026-12-31", 1)).toBe("2027-01-01");
    expect(diffIsoDays("2026-05-10", "2026-05-15")).toBe(5);
    expect(offsetDateIso(2, "2026-05-10")).toBe("2026-05-12");
    expect(nextBusinessDayIso(1, "2026-12-18")).toBe("2026-12-21");
    expect(formatShortDate("2027-01-04")).toBe("Mon, Jan 4");
    expect(formatWeekdayShort("2027-01-04")).toBe("Mon");
    expect(formatTimeClean("9:05")).toBe("09:05");
    expect(formatTimeClean("2026-05-10T14:30:00")).toBe("14:30");
  });

  it("fails closed with folio:storage-error on QuotaExceededError and resets on cross-tab localStorage.clear()", () => {
    const storageListeners = new Set<(e: StorageEvent) => void>();
    const dispatched: Event[] = [];
    const fakeLocal = {
      getItem: () => null, removeItem: () => {}, clear: () => {}, key: () => null, length: 0,
      setItem: () => { throw new DOMException("Quota exceeded", "QuotaExceededError"); },
    } as Storage;
    const fakeSession = { ...fakeLocal } as Storage;
    vi.stubGlobal("window", {
      localStorage: fakeLocal,
      dispatchEvent: (ev: Event) => { dispatched.push(ev); return true; },
      addEventListener: (t: string, cb: EventListenerOrEventListenerObject) => { if (t === "storage" && typeof cb === "function") storageListeners.add(cb as (e: StorageEvent) => void); },
      removeEventListener: (t: string, cb: EventListenerOrEventListenerObject) => { if (t === "storage" && typeof cb === "function") storageListeners.delete(cb as (e: StorageEvent) => void); },
    });
    const notify = vi.fn();
    const unsub = subscribe(notify);
    expect(updateCalendarPrefs({ weekStartsOn: 0, showWeekends: false })).toBe(false);
    expect(addResource({ title: "X", kind: "note", folder: "General", tags: [], isFavorite: false, excerpt: "X", content: "X" })).toBeNull();
    expect(upsertEvent({ id: "evt-q", title: "Q", date: "2026-06-01", category: "personal", color: "ink", status: "confirmed" })).toBeNull();
    expect(sendNewMail({ accountId: "acc-campus", toEmail: "a@b.org", subject: "S", body: "B" })).toBeNull();
    const mailWithAtt = getState().messages.find((m) => m.id === "mail-cs201-officehours");
    if (mailWithAtt) expect(saveAttachmentToResources(mailWithAtt, mailWithAtt.attachments[0])).toBeNull();
    expect(toggleResourceFavorite("res-cs201-graphs")).toBe(false);
    expect(moveEventDate("evt-cs201-lecture", "2026-06-02")).toBe(false);
    expect(moveTimedEvent("evt-cs201-lecture", "2026-06-02", "10:00", "11:00")).toBe(false);
    expect(toggleEventDone("evt-cs201-lecture")).toBe(false);
    expect(markAllRead()).toBe(false);
    expect(toggleMailRead("mail-cs201-officehours")).toBe(false);
    expect(toggleMailStar("mail-cs201-officehours")).toBe(false);
    expect(archiveMail("mail-cs201-officehours")).toBe(false);
    expect(unarchiveMail("mail-advisor-check")).toBe(false);
    expect(startBlankWorkspace()).toBe(false);
    expect(resetDemoData()).toBe(false);
    const beforeLen = [getState().resources.length, getState().events.length, getState().messages.length];
    const snapshot = structuredClone(getState());
    snapshot.calendarPrefs = { weekStartsOn: 0, showWeekends: false };
    expect(restoreResource({ ...getState().resources[0], id: "res-quota-tmp" }, 0)).toBe(false);
    expect(restoreWorkspaceSnapshot(snapshot)).toBe(false);
    expect([getState().resources.length, getState().events.length, getState().messages.length]).toEqual(beforeLen);
    expect(dispatched.some((e) => e.type === "folio:storage-error")).toBe(true);
    expect(notify).not.toHaveBeenCalled();
    expect(getState().calendarPrefs).toEqual({ weekStartsOn: 1, showWeekends: true });

    const next = structuredClone(getState());
    next.calendarPrefs = { weekStartsOn: 0, showWeekends: false };
    for (const fn of storageListeners) fn({ key: WORKSPACE_STORAGE_KEY, newValue: JSON.stringify(next), storageArea: fakeLocal } as StorageEvent);
    expect(getState().calendarPrefs.weekStartsOn).toBe(0);
    for (const fn of storageListeners) fn({ key: null, newValue: null, storageArea: fakeSession } as StorageEvent);
    expect(getState().calendarPrefs.weekStartsOn).toBe(0);
    for (const fn of storageListeners) fn({ key: null, newValue: null, storageArea: fakeLocal } as StorageEvent);
    expect(getState().calendarPrefs).toEqual({ weekStartsOn: 1, showWeekends: true });
    unsub();
  });

  it("merges folder packs non-destructively by ID while keeping unrelated data and existing links", () => {
    const before = getState();
    const resCount = before.resources.length;
    const evtCount = before.events.length;
    expect(importFolderPack({ folder: "Empty", resources: [], events: [] })).toBe(false);
    const updatedRes = { ...before.resources[0], title: "Updated Graphs Pack", linkedEventIds: [] };
    const newRes = { ...before.resources[0], id: "res-pack-new", title: "Pack Bonus Note", linkedEventIds: undefined };
    const existingEv = before.events.find((e) => (e.linkedResourceIds?.length ?? 0) > 0);
    expect(existingEv).toBeDefined();
    if (!existingEv) return;
    const localResId = existingEv.linkedResourceIds?.[0];
    const unbundledEv = before.events.find((e) => e.id !== existingEv.id);
    expect(unbundledEv).toBeDefined();
    if (!unbundledEv) return;
    const prevUnbundledIds = [...(unbundledEv.linkedResourceIds ?? [])];
    const backSyncRes = { ...before.resources[0], id: "res-pack-backsync", title: "Back-synced Pack Note", linkedEventIds: [unbundledEv.id] };
    const updatedEv: CalendarEvent = {
      ...existingEv, title: "Updated Event Pack", linkedResourceId: undefined, linkedResourceIds: [],
    };
    const newEvt: CalendarEvent = {
      id: "evt-pack-new", title: "Pack Review", date: "2026-06-15",
      category: "course", color: "blue", status: "confirmed", linkedResourceId: "res-pack-new",
    };
    expect(importFolderPack({ folder: "CS 201 Algorithms", resources: [updatedRes, newRes, backSyncRes], events: [updatedEv, newEvt] })).toBe(true);
    const after = getState();
    expect(after.resources).toHaveLength(resCount + 2);
    expect(after.events).toHaveLength(evtCount + 1);
    expect(after.messages).toHaveLength(before.messages.length);
    const mergedExisting = after.resources.find((r) => r.id === before.resources[0].id);
    expect(mergedExisting?.title).toBe("Updated Graphs Pack");
    expect(mergedExisting?.linkedEventIds).toEqual(before.resources[0].linkedEventIds);
    const mergedEv = after.events.find((e) => e.id === existingEv.id);
    expect(mergedEv?.title).toBe("Updated Event Pack");
    expect(mergedEv?.linkedResourceIds).toEqual(existingEv.linkedResourceIds);
    if (localResId) expect(after.resources.find((r) => r.id === localResId)?.linkedEventIds).toContain(existingEv.id);
    expect(after.resources.find((r) => r.id === "res-pack-new")?.linkedEventIds).toContain("evt-pack-new");
    expect(after.resources.find((r) => r.id === "res-pack-backsync")?.linkedEventIds).toContain(unbundledEv.id);
    expect(after.events.find((e) => e.id === unbundledEv.id)?.linkedResourceIds).toContain("res-pack-backsync");
    expect(unbundledEv.linkedResourceIds ?? []).toEqual(prevUnbundledIds);
  });
});
