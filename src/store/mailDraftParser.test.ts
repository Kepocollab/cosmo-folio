import { describe, expect, it } from "vitest";
import type { CalendarEvent, MailAttachment, MailMessage, ResourceItem } from "../types";
import { inferCategoryForMail, parseMailEventDraft, pickPreferredResourceForMail } from "./mailDraftParser";
import { saveMailAttachmentIntoState, syncResourceEventLinks } from "./workspaceLinks";

function makeMail(overrides: Partial<MailMessage> & { id: string }): MailMessage {
  return {
    accountId: "acc-campus",
    fromName: "Prof. Test",
    fromEmail: "prof@oakridge.edu",
    toEmail: "alex@oakridge.edu",
    subject: "Course Update",
    dateIso: "2026-05-10T09:00:00.000Z",
    preview: "Preview line",
    body: "Details soon.",
    isUnread: true,
    isStarred: false,
    isArchived: false,
    labels: [],
    attachments: [],
    thread: [],
    ...overrides,
  };
}

function makeRes(overrides: Partial<ResourceItem> & { id: string; title: string; kind: ResourceItem["kind"] }): ResourceItem {
  return {
    folder: "CS 201 Algorithms",
    tags: [],
    isFavorite: false,
    createdAt: "2026-05-01T10:00:00.000Z",
    updatedAt: "2026-05-01T10:00:00.000Z",
    excerpt: "Excerpt",
    content: "Body",
    ...overrides,
  };
}

describe("mailDraftParser & workspaceLinks", () => {
  it("parses natural-language 'from X to Y', 'tomorrow', and stops location before trailing clauses", () => {
    const mail = makeMail({
      id: "m-nl",
      subject: "CS 201 Midterm Review Session",
      body: "Extra review tomorrow from 13:00 to 14:30 in North Hall 318 for anyone working on heaps.",
      labels: ["CS 201 Algorithms"],
    });
    const draft = parseMailEventDraft(mail, [], "evt-1");
    expect(draft).toMatchObject({
      id: "evt-1",
      date: "2026-05-11",
      startTime: "13:00",
      endTime: "14:30",
      location: "North Hall 318",
      category: "exam",
      color: "red",
      status: "provisional",
      sourceMailId: "m-nl",
    });
  });

  it("parses 'to' range with meridiem and explicit year, and skips invalid hours", () => {
    const mail = makeMail({
      id: "m-mer",
      subject: "Project Proposal Deadline",
      body: "Final check May 18, 2026 from 2:00pm to 3:30pm at Science Hall 102.",
    });
    expect(parseMailEventDraft(mail, [], "evt-2")).toMatchObject({
      date: "2026-05-18",
      startTime: "14:00",
      endTime: "15:30",
      location: "Science Hall 102",
      category: "deadline",
    });

    const badTime = makeMail({
      id: "m-bad",
      subject: "Strange Code",
      body: "Meet May 18, 2026 from 25:00 to 27:00.",
    });
    const parsedBad = parseMailEventDraft(badTime, [], "evt-3");
    expect(parsedBad.startTime).toBeUndefined();
    expect(parsedBad.endTime).toBeUndefined();
  });

  it("infers categories from labels/subject and prioritizes PDF when linking saved resources", () => {
    expect(inferCategoryForMail(makeMail({ id: "a", accountId: "acc-community", subject: "Shift" }))).toBe("community");
    expect(inferCategoryForMail(makeMail({ id: "b", subject: "Robotics Club Sprint" }))).toBe("club");
    expect(inferCategoryForMail(makeMail({ id: "c", subject: "CS 201 Lecture Notes" }))).toBe("course");
    expect(inferCategoryForMail(makeMail({ id: "d", subject: "Coffee catch-up" }))).toBe("personal");

    const img = makeRes({ id: "r-img", title: "Map", kind: "image", sourceMailId: "m-1" });
    const pdf = makeRes({ id: "r-pdf", title: "Midterm Guide", kind: "pdf", sourceMailId: "m-1" });
    const other = makeRes({ id: "r-other", title: "Other", kind: "pdf", sourceMailId: "m-2" });
    expect(pickPreferredResourceForMail([img, other, pdf], "m-1")?.id).toBe("r-pdf");
  });

  it("links attachments and events bidirectionally in both orders without overwriting manual links", () => {
    const mail = makeMail({ id: "m-link", subject: "CS 201 Midterm", labels: ["CS 201 Algorithms"] });
    const att: MailAttachment = {
      id: "att-1",
      filename: "CS201-Midterm-Guide.pdf",
      mimeType: "application/pdf",
      sizeLabel: "310 KB",
      resourceKind: "pdf",
      previewText: "CS 201 MIDTERM SCOPE\n\nHeaps and graphs.",
    };
    const evUnlinked: CalendarEvent = {
      id: "evt-unlinked", title: "Office Hours", date: "2026-05-11",
      category: "course", color: "blue", status: "confirmed", sourceMailId: "m-link",
    };
    const evManual: CalendarEvent = {
      id: "evt-manual", title: "Study Block", date: "2026-05-11",
      category: "personal", color: "ink", status: "confirmed", sourceMailId: "m-link", linkedResourceId: "res-manual",
    };

    const first = saveMailAttachmentIntoState([], [evUnlinked, evManual], mail, att, () => "res-new");
    expect(first.changed).toBe(true);
    expect(first.item.linkedEventIds).toEqual(["evt-unlinked", "evt-manual"]);
    expect(first.events.find((e) => e.id === "evt-unlinked")?.linkedResourceId).toBe("res-new");
    expect(first.events.find((e) => e.id === "evt-manual")?.linkedResourceId).toBe("res-manual");

    const second = saveMailAttachmentIntoState(first.resources, first.events, mail, att, () => "res-dup");
    expect(second.changed).toBe(false);
    expect(second.item.id).toBe("res-new");

    const laterEvent: CalendarEvent = {
      id: "evt-later", title: "Midterm Review", date: "2026-05-12",
      category: "exam", color: "red", status: "confirmed", sourceMailId: "m-link",
    };
    const merged = saveMailAttachmentIntoState(first.resources, [...first.events, laterEvent], mail, att, () => "res-dup");
    expect(merged.changed).toBe(true);
    expect(merged.item.linkedEventIds).toEqual(["evt-unlinked", "evt-manual", "evt-later"]);
    expect(merged.events.find((e) => e.id === "evt-later")?.linkedResourceId).toBe("res-new");
  });

  it("drops unsafe imageDataUrl when saving an attachment and syncs event resource changes", () => {
    const mail = makeMail({ id: "m-sec" });
    const badAtt: MailAttachment = {
      id: "att-bad", filename: "bad.png", mimeType: "image/png", sizeLabel: "2 KB",
      resourceKind: "image", previewText: "Bad", imageDataUrl: "javascript:alert(1)",
    };
    const saved = saveMailAttachmentIntoState([], [], mail, badAtt, () => "res-sec");
    expect(saved.item.imageDataUrl).toBeUndefined();

    const r1 = makeRes({ id: "r1", title: "One", kind: "note", linkedEventIds: ["e1", "e2"] });
    const r2 = makeRes({ id: "r2", title: "Two", kind: "note" });
    const swapped = syncResourceEventLinks([r1, r2], "e1", "r1", "r2");
    expect(swapped.find((r) => r.id === "r1")?.linkedEventIds).toEqual(["e2"]);
    expect(swapped.find((r) => r.id === "r2")?.linkedEventIds).toEqual(["e1"]);
    const cleared = syncResourceEventLinks(swapped, "e1", "r2", undefined);
    expect(cleared.find((r) => r.id === "r2")?.linkedEventIds).toBeUndefined();
  });

  it("handles capitalized Location:, word-boundary guards, trailing 'at', year rollover, and invalid/inverted times", () => {
    const locMail = makeMail({
      id: "m-loc",
      dateIso: "2026-12-20T09:00:00.000Z",
      subject: "CS 301 Orientation",
      body: "Location: North Hall 318\nOrientation runs Jan 10 from 10:00am to 11:30am.",
    });
    expect(parseMailEventDraft(locMail, [], "evt-loc")).toMatchObject({
      date: "2027-01-10",
      startTime: "10:00",
      endTime: "11:30",
      location: "North Hall 318",
    });

    const falseLocMail = makeMail({
      id: "m-noloc",
      dateIso: "2026-12-20T09:00:00.000Z",
      subject: "Weekly Note",
      body: "Please check again Friday for updates. Format May 18 notes before sending.",
    });
    expect(parseMailEventDraft(falseLocMail, [], "evt-noloc").location).toBeUndefined();

    const stopAtMail = makeMail({
      id: "m-stopat",
      subject: "Review",
      body: "Meet in Science Hall 204 at 3pm for review.",
    });
    expect(parseMailEventDraft(stopAtMail, [], "evt-stopat").location).toBe("Science Hall 204");

    const invalidMeridiem = makeMail({
      id: "m-badmer",
      subject: "Bad Clock",
      body: "Meet tomorrow from 13:00pm to 14:00pm.",
    });
    const parsedBadMer = parseMailEventDraft(invalidMeridiem, [], "evt-badmer");
    expect(parsedBadMer.startTime).toBeUndefined();
    expect(parsedBadMer.endTime).toBeUndefined();

    const invertedRange = makeMail({
      id: "m-inv",
      subject: "Inverted",
      body: "Meet tomorrow from 14:00 to 13:00.",
    });
    const parsedInv = parseMailEventDraft(invertedRange, [], "evt-inv");
    expect(parsedInv.startTime).toBe("14:00");
    expect(parsedInv.endTime).toBeUndefined();

    const amToNoon = makeMail({
      id: "m-noon",
      subject: "Study Block",
      body: "Review session tomorrow from 10:00 am - 12:00 in Science Hall 204.",
    });
    const parsedNoon = parseMailEventDraft(amToNoon, [], "evt-noon");
    expect(parsedNoon.startTime).toBe("10:00");
    expect(parsedNoon.endTime).toBe("12:00");

    const midnightRange = makeMail({
      id: "m-mid",
      subject: "Server Window",
      body: "Maintenance tomorrow 12:00 am - 12:30 in Room 204.",
    });
    expect(parseMailEventDraft(midnightRange, [], "evt-mid")).toMatchObject({
      startTime: "00:00",
      endTime: "00:30",
      location: "Room 204",
    });

    const roomOnly = makeMail({
      id: "m-room",
      subject: "Quiz Review",
      body: "Room 101B for anyone reviewing graphs.",
    });
    expect(parseMailEventDraft(roomOnly, [], "evt-room").location).toBe("Room 101B");
  });

  it("persists sourceAttachmentId across renames and backfills legacy saved resources", () => {
    const mail = makeMail({ id: "m-ren", subject: "CS 201 Midterm" });
    const att: MailAttachment = {
      id: "att-ren-1",
      filename: "CS201-Midterm-Guide.pdf",
      mimeType: "application/pdf",
      sizeLabel: "310 KB",
      resourceKind: "pdf",
      previewText: "Scope",
    };

    const first = saveMailAttachmentIntoState([], [], mail, att, () => "res-ren");
    expect(first.item.sourceAttachmentId).toBe("att-ren-1");

    const renamed = first.resources.map((r) =>
      r.id === "res-ren" ? { ...r, title: "My Renamed Cheat Sheet" } : r,
    );
    const dedupAfterRename = saveMailAttachmentIntoState(renamed, [], mail, att, () => "res-dup");
    expect(dedupAfterRename.changed).toBe(false);
    expect(dedupAfterRename.item.id).toBe("res-ren");
    expect(dedupAfterRename.resources).toHaveLength(1);

    const legacy = makeRes({
      id: "res-legacy",
      title: "CS201 Midterm Guide",
      kind: "pdf",
      sourceMailId: "m-ren",
    });
    const backfilled = saveMailAttachmentIntoState([legacy], [], mail, att, () => "res-dup");
    expect(backfilled.changed).toBe(true);
    expect(backfilled.item.id).toBe("res-legacy");
    expect(backfilled.item.sourceAttachmentId).toBe("att-ren-1");
  });
});
