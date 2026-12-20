import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { offsetDateIso } from "../data/seedCalendar";
import type { CalendarEvent, MailAttachment, MailMessage } from "../types";
import {
  WORKSPACE_STORAGE_KEY, addResource, archiveMail, buildEventDraftFromMail,
  deleteEvent, deleteMail, deleteResource, getState, markAllRead, moveEventDate,
  moveTimedEvent, resetDemoData, restoreEvent, restoreMail, restoreResource,
  saveAttachmentToResources, sendNewMail, sendReply, subscribe, toggleEventDone,
  toggleMailRead, toggleMailStar, toggleResourceFavorite, unarchiveMail,
  updateCalendarPrefs, updateResource, upsertEvent, upsertEventsBatch,
} from "./workspaceStore";

describe("workspaceStore", () => {
  beforeEach(() => { resetDemoData(); });
  afterEach(() => { vi.unstubAllGlobals(); });

  it("loads valid seed counts and linked IDs", () => {
    const state = getState();
    expect(WORKSPACE_STORAGE_KEY).toBe("cosmo-folio.workspace.v1");
    expect([state.resources.length, state.events.length, state.mailAccounts.length, state.messages.length]).toEqual([14, 18, 3, 12]);
    expect(state.calendarPrefs).toEqual({ weekStartsOn: 1, showWeekends: true });
    const resIds = new Set(state.resources.map((r) => r.id));
    const evtIds = new Set(state.events.map((e) => e.id));
    const accIds = new Set(state.mailAccounts.map((a) => a.id));
    const mailIds = new Set(state.messages.map((m) => m.id));
    expect([resIds.size, evtIds.size, accIds.size, mailIds.size]).toEqual([14, 18, 3, 12]);
    for (const ev of state.events) {
      if (ev.linkedResourceId) expect(resIds.has(ev.linkedResourceId)).toBe(true);
      if (ev.sourceMailId) expect(mailIds.has(ev.sourceMailId)).toBe(true);
    }
    for (const res of state.resources) {
      if (res.sourceMailId) expect(mailIds.has(res.sourceMailId)).toBe(true);
      for (const linkedId of res.linkedEventIds ?? []) expect(evtIds.has(linkedId)).toBe(true);
    }
    for (const msg of state.messages) expect(accIds.has(msg.accountId)).toBe(true);
  });

  it("notifies subscribers on updates and stops after unsubscribe", () => {
    const listener = vi.fn();
    const unsubscribe = subscribe(listener);

    toggleResourceFavorite("res-cs201-graphs");
    expect(listener).toHaveBeenCalledTimes(1);

    unsubscribe();
    toggleResourceFavorite("res-cs201-graphs");
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it("supports resource CRUD and restore without duplicates", () => {
    const created = addResource({
      title: "Linear Algebra Cheat Sheet", kind: "note", folder: "MATH 210 Linear Algebra",
      tags: ["exam"], isFavorite: false, excerpt: "Key matrix identities.", content: "# Matrix Identities",
    });
    expect(getState().resources[0].id).toBe(created.id);
    expect(getState().resources).toHaveLength(15);

    const updated = updateResource(created.id, { title: "Updated Cheat Sheet", tags: ["exam", "final"] });
    expect(updated?.title).toBe("Updated Cheat Sheet");
    expect(updated?.tags).toEqual(["exam", "final"]);
    expect(updateResource("missing-resource", { title: "Nope" })).toBeNull();

    toggleResourceFavorite(created.id);
    expect(getState().resources.find((r) => r.id === created.id)?.isFavorite).toBe(true);

    const removed = deleteResource(created.id);
    expect(removed?.id).toBe(created.id);
    expect(getState().resources).toHaveLength(14);
    expect(deleteResource("missing-resource")).toBeNull();

    restoreResource(created, 2);
    expect(getState().resources[2].id).toBe(created.id);
    expect(getState().resources).toHaveLength(15);
    restoreResource(created, 0);
    expect(getState().resources).toHaveLength(15);
  });

  it("supports calendar CRUD, shifting multi-day events, timed moves, done toggle, and prefs", () => {
    const added: CalendarEvent = {
      id: "evt-new", title: "Study Jam", date: "2026-05-10", endDate: "2026-05-12",
      category: "club", color: "violet", status: "confirmed",
    };

    upsertEvent(added);
    expect(getState().events).toHaveLength(19);

    upsertEvent({ ...added, title: "Study Jam Revised" });
    expect(getState().events).toHaveLength(19);
    expect(getState().events.find((e) => e.id === added.id)?.title).toBe("Study Jam Revised");

    expect(upsertEventsBatch([])).toBe(0);
    const batchCount = upsertEventsBatch([
      { ...added, title: "Study Jam Batch" },
      { id: "evt-batch-2", title: "Lab Prep", date: "2026-05-14", category: "course", color: "blue", status: "confirmed" },
    ]);
    expect(batchCount).toBe(2);
    expect(getState().events).toHaveLength(20);

    moveEventDate(added.id, "2026-05-15");
    expect(getState().events.find((e) => e.id === added.id)).toMatchObject({ date: "2026-05-15", endDate: "2026-05-17" });

    moveTimedEvent(added.id, "2026-05-16", "13:00", "14:30");
    const moved = getState().events.find((e) => e.id === added.id);
    expect(moved).toMatchObject({ date: "2026-05-16", startTime: "13:00", endTime: "14:30" });
    expect(moved?.endDate).toBeUndefined();

    toggleEventDone(added.id);
    expect(getState().events.find((e) => e.id === added.id)?.status).toBe("done");
    toggleEventDone(added.id);
    expect(getState().events.find((e) => e.id === added.id)?.status).toBe("confirmed");

    updateCalendarPrefs({ weekStartsOn: 0, showWeekends: false });
    expect(getState().calendarPrefs).toEqual({ weekStartsOn: 0, showWeekends: false });

    const deleted = deleteEvent(added.id);
    expect(deleted?.id).toBe(added.id);
    expect(deleteEvent("missing-event")).toBeNull();
    restoreEvent(added, 1);
    expect(getState().events[1].id).toBe(added.id);
  });

  it("supports mail triage, replies, sending new mail, delete/restore, and markAllRead", () => {
    const mailId = "mail-cs201-officehours";
    expect(getState().messages.find((m) => m.id === mailId)?.isUnread).toBe(true);

    toggleMailRead(mailId);
    expect(getState().messages.find((m) => m.id === mailId)?.isUnread).toBe(false);
    toggleMailRead(mailId, true);
    expect(getState().messages.find((m) => m.id === mailId)?.isUnread).toBe(true);

    toggleMailStar(mailId);
    expect(getState().messages.find((m) => m.id === mailId)?.isStarred).toBe(false);

    archiveMail(mailId);
    expect(getState().messages.find((m) => m.id === mailId)).toMatchObject({ isArchived: true, isUnread: false });
    unarchiveMail(mailId);
    expect(getState().messages.find((m) => m.id === mailId)?.isArchived).toBe(false);

    expect(sendReply(mailId, "   ")).toBeNull();
    expect(sendReply("missing-mail", "Hello")).toBeNull();
    const reply = sendReply(mailId, "  See you at 11:00!  ");
    expect(reply?.body).toBe("See you at 11:00!");
    expect(reply?.isSelf).toBe(true);
    const updatedMail = getState().messages.find((m) => m.id === mailId);
    expect(updatedMail?.isUnread).toBe(false);
    expect(updatedMail?.thread.at(-1)?.id).toBe(reply?.id);

    const longBody = "A".repeat(160);
    const sent = sendNewMail({ accountId: "acc-campus", toEmail: "peer@oakridge.edu", subject: "   ", body: longBody });
    expect(sent.subject).toBe("(No subject)");
    expect(sent.preview).toHaveLength(120);
    expect(sent.labels).toEqual(["Sent"]);
    expect(getState().messages[0].id).toBe(sent.id);

    markAllRead("acc-community");
    expect(getState().messages.filter((m) => m.accountId === "acc-community" && m.isUnread)).toHaveLength(0);
    expect(getState().messages.some((m) => m.accountId === "acc-campus" && m.isUnread)).toBe(true);

    markAllRead();
    expect(getState().messages.filter((m) => !m.isArchived && m.isUnread)).toHaveLength(0);

    const removed = deleteMail(sent.id);
    expect(removed?.id).toBe(sent.id);
    expect(deleteMail("missing-mail")).toBeNull();
    restoreMail(sent, 0);
    expect(getState().messages[0].id).toBe(sent.id);
  });

  it("saves attachments to resources with deduplication and builds event drafts from mail", () => {
    const mail = getState().messages.find((m) => m.id === "mail-aid-inventory");
    expect(mail).toBeDefined();
    if (!mail) return;
    const attachment: MailAttachment = mail.attachments[0];

    const first = saveAttachmentToResources(mail, attachment);
    const second = saveAttachmentToResources(mail, attachment);
    expect(second.id).toBe(first.id);
    expect(first.folder).toBe("Mutual Aid");
    expect(first.sourceMailId).toBe(mail.id);
    expect(first.title).toBe("Pantry Order Weekly");
    expect(getState().resources).toHaveLength(15);

    const mailWithSuggestion = getState().messages.find((m) => m.id === "mail-robotics-demo");
    expect(mailWithSuggestion).toBeDefined();
    if (mailWithSuggestion) {
      const draft = buildEventDraftFromMail(mailWithSuggestion);
      expect(draft).toMatchObject({
        title: "Rover Demo Night", startTime: "18:00", endTime: "19:30", location: "Engineering Atrium",
        category: "club", color: "violet", status: "confirmed", sourceMailId: mailWithSuggestion.id,
      });
    }

    const fallbackMail: MailMessage = {
      id: "mail-fallback", accountId: "acc-community", fromName: "Jamie Lee",
      fromEmail: "jamie@oakridge-aid.org", toEmail: "volunteers@oakridge-aid.org",
      subject: "Tool Library Orientation", dateIso: new Date().toISOString(),
      preview: "Quick walkthrough.", body: "Meet on 2026-06-18 from 2:00pm-3:30pm at Courtyard Annex.",
      isUnread: true, isStarred: false, isArchived: false, labels: [], attachments: [], thread: [],
    };
    expect(buildEventDraftFromMail(fallbackMail)).toMatchObject({
      title: "Tool Library Orientation", date: "2026-06-18", startTime: "14:00", endTime: "15:30",
      location: "Courtyard Annex", category: "community", color: "green", status: "provisional", sourceMailId: "mail-fallback",
    });

    const plainMail: MailMessage = { ...fallbackMail, id: "mail-plain", accountId: "acc-personal", body: "Let us catch up soon." };
    expect(buildEventDraftFromMail(plainMail)).toMatchObject({
      date: offsetDateIso(1), category: "personal", color: "ink", status: "provisional",
    });
  });

  it("links mail attachments and events bidirectionally in both orders and updates links on edit", () => {
    const mail = getState().messages.find((m) => m.id === "mail-cs201-officehours");
    expect(mail).toBeDefined();
    if (!mail) return;
    const saved = saveAttachmentToResources(mail, mail.attachments[0]);
    const draft = buildEventDraftFromMail(mail);
    expect(draft.linkedResourceId).toBe(saved.id);
    upsertEvent(draft);
    expect(getState().resources.find((r) => r.id === saved.id)?.linkedEventIds).toContain(draft.id);

    upsertEvent({ ...draft, linkedResourceId: "res-cs201-graphs" });
    expect(getState().resources.find((r) => r.id === saved.id)?.linkedEventIds ?? []).not.toContain(draft.id);
    expect(getState().resources.find((r) => r.id === "res-cs201-graphs")?.linkedEventIds).toContain(draft.id);
  });

  it("restores clean seed state on resetDemoData", () => {
    addResource({ title: "Temp", kind: "note", folder: "Mutual Aid", tags: [], isFavorite: false, excerpt: "Temp", content: "Temp" });
    deleteEvent("evt-cs201-lecture");
    deleteMail("mail-library-notice");
    updateCalendarPrefs({ weekStartsOn: 0, showWeekends: false });

    resetDemoData();
    const state = getState();
    expect(state.resources).toHaveLength(14);
    expect(state.events).toHaveLength(18);
    expect(state.messages).toHaveLength(12);
    expect(state.calendarPrefs).toEqual({ weekStartsOn: 1, showWeekends: true });
    expect(state.events.some((e) => e.id === "evt-cs201-lecture")).toBe(true);
    expect(state.messages.some((m) => m.id === "mail-library-notice")).toBe(true);
  });

  it("recomputes note/pdf excerpt on content edits and ignores unknown IDs without committing", () => {
    const note = addResource({
      title: "Blank", kind: "note", folder: "General", tags: [], isFavorite: false,
      excerpt: "Blank note.", content: "# Blank\n\n",
    });
    const edited = updateResource(note.id, { content: "# Study Plan\n\n- **Focus** on `BFS` and *heaps*." });
    expect(edited?.excerpt).toBe("Focus on BFS and heaps.");
    expect(updateResource(note.id, { content: "## Heading Only" })?.excerpt).toBe("Heading Only");
    const pdf = getState().resources.find((r) => r.kind === "pdf");
    if (pdf) expect(updateResource(pdf.id, { content: "NEW PDF SUMMARY\nDetails" })?.excerpt).toBe("NEW PDF SUMMARY");

    const listener = vi.fn();
    const unsub = subscribe(listener);
    expect(updateResource("missing", { title: "X" })).toBeNull();
    toggleResourceFavorite("missing"); toggleMailRead("missing"); toggleMailStar("missing");
    archiveMail("missing"); unarchiveMail("missing"); toggleEventDone("missing");
    moveEventDate("missing", "2026-06-01"); moveTimedEvent("missing", "2026-06-01", "09:00", "10:00");
    expect(listener).not.toHaveBeenCalled();
    unsub();
  });

  it("dispatches folio:storage-error on QuotaExceededError and resets on cross-tab localStorage.clear()", () => {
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
    updateCalendarPrefs({ weekStartsOn: 0, showWeekends: false });
    expect(dispatched.some((e) => e.type === "folio:storage-error")).toBe(true);
    for (const fn of storageListeners) fn({ key: null, newValue: null, storageArea: fakeSession } as StorageEvent);
    expect(getState().calendarPrefs.weekStartsOn).toBe(0);
    for (const fn of storageListeners) fn({ key: null, newValue: null, storageArea: fakeLocal } as StorageEvent);
    expect(getState().calendarPrefs).toEqual({ weekStartsOn: 1, showWeekends: true });
    unsub();
  });
});
