import { describe, expect, it } from "vitest";
import { SEED_MESSAGES } from "../data/seedMail";
import type { MailMessage } from "../types";
import {
  extractMailSuggestedEvents,
  findInlineDateTimeMatches,
  inferCategoryForMail,
  inferFolderForMail,
  parseMailEventDraft,
  parseQuickEventInput,
} from "./mailDraftParser";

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

describe("mailSentenceParser & dynamic folder/category inference", () => {
  it("extracts BOTH Extra Office Hours and CS 201 Midterm from Prof. Brooks and skips casual self replies", () => {
    const brooks = SEED_MESSAGES.find((m) => m.id === "mail-cs201-officehours");
    expect(brooks).toBeDefined();
    if (!brooks) return;
    const withSelfReply: MailMessage = {
      ...brooks,
      thread: [{ id: "r-self", fromName: "Alex Chen", fromEmail: "alex.chen@oakridge.edu", dateIso: brooks.dateIso, body: "Thanks — I will stop by around 13:15.", isSelf: true }],
    };
    const events = extractMailSuggestedEvents(withSelfReply);
    expect(events).toHaveLength(2);
    expect(events[0]).toMatchObject({ title: "Prof. Brooks Extra Office Hours", startTime: "13:00", endTime: "14:00", location: "North Hall 318", category: "course" });
    expect(events[1]).toMatchObject({ title: "CS 201 Midterm Exam", startTime: "09:00", endTime: "11:00", location: "Grand Lecture Hall A", category: "exam" });
  });

  it("extracts a cleaner title for Bike Repair flyer and avoids duplicating seeded suggestedEvents", () => {
    const flyer = SEED_MESSAGES.find((m) => m.id === "mail-campus-flyer");
    expect(flyer).toBeDefined();
    if (flyer) {
      const events = extractMailSuggestedEvents(flyer);
      expect(events[0]).toMatchObject({ title: "Bike Repair Clinic", startTime: "10:00", endTime: "14:00", location: "Community Hub West Courtyard", category: "community" });
    }
    for (const id of ["mail-robotics-demo", "mail-math210-quiz", "mail-library-notice", "mail-study-group"]) {
      const mail = SEED_MESSAGES.find((m) => m.id === id);
      expect(mail ? extractMailSuggestedEvents(mail) : []).toHaveLength(1);
    }
  });

  it("handles European dates, MM/DD, relative dates, h-separator, single times, overnight rollover, and cancellations", () => {
    const multi = makeMail({
      id: "m-multi",
      dateIso: "2026-12-20T09:00:00.000Z",
      subject: "Schedule",
      body: [
        "Orientation is on 4 Jan from 14h30–16h00 in Science Hall 102.",
        "Lab canceled on 5 Jan from 10:00 to 12:00.",
        "Workshop postponed on 6 Jan at 15:00.",
        "Night Watch runs 05/18 from 22:00–01:00 at Observatory Dome.",
        "Sync at 14:00.",
        "Problem Set 5 due 11:59pm.",
        "Check-in 1–2:30pm in Room 204.",
      ].join("\n"),
    });
    const events = extractMailSuggestedEvents(multi, "2026-12-20");
    expect(events.some((e) => e.date === "2027-01-04" && e.startTime === "14:30" && e.endTime === "16:00" && e.location === "Science Hall 102")).toBe(true);
    expect(events.some((e) => e.date === "2027-01-05")).toBe(false);
    expect(events.some((e) => e.date === "2027-01-06")).toBe(false);
    const overnight = events.find((e) => e.startTime === "22:00");
    expect(overnight).toMatchObject({ date: "2027-05-18", endTime: "01:00", location: "Observatory Dome" });
    if (overnight) {
      const draft = parseMailEventDraft(multi, [], "evt-ov", overnight);
      expect(draft.endDate).toBe("2027-05-19");
    }
    expect(events.some((e) => e.startTime === "14:00" && e.endTime === "15:00")).toBe(true);
    expect(events.some((e) => e.startTime === "23:59" && e.endTime === undefined)).toBe(true);
    expect(events.some((e) => e.startTime === "13:00" && e.endTime === "14:30" && e.location === "Room 204")).toBe(true);
  });

  it("rejects non-location phrases like In December, At Monday, In General, and In Problem Set", () => {
    const mail = makeMail({
      id: "m-loc",
      body: "In December we review. At Monday check notes. In General stay calm. In Problem Set read carefully.",
    });
    for (const ev of extractMailSuggestedEvents(mail)) {
      expect(ev.location).toBeUndefined();
    }
  });

  it("finds non-overlapping inline date/time/location matches and parses natural-language quick input", () => {
    const matches = findInlineDateTimeMatches("Meet Friday from 14:00-15:30 in North Hall 318.");
    expect(matches.map((m) => m.kind)).toEqual(["date", "time", "location"]);
    for (let i = 1; i < matches.length; i += 1) {
      expect(matches[i].start).toBeGreaterThanOrEqual(matches[i - 1].end);
    }

    expect(parseQuickEventInput("Review Fri 14:00-15:30 North Hall", "2026-12-16")).toMatchObject({
      title: "Review",
      date: "2026-12-18",
      startTime: "14:00",
      endTime: "15:30",
      location: "North Hall",
    });
    expect(parseQuickEventInput("just searching graphs", "2026-12-16")).toBeNull();
  });

  it("highlights parenthetical locations without swallowing dates/times and parses European DD/MM/YYYY", () => {
    const atrium = findInlineDateTimeMatches("Rover Demo (18:00–19:30 in Engineering Atrium)");
    expect(atrium.some((m) => m.kind === "time" && m.text.includes("18:00"))).toBe(true);
    expect(atrium.some((m) => m.kind === "location" && m.text.includes("Engineering Atrium"))).toBe(true);

    const midterm = findInlineDateTimeMatches("Midterm (Mon, Jan 4 · 09:00–11:00, Grand Lecture Hall A)");
    expect(midterm.filter((m) => m.kind === "date").map((m) => m.text)).toEqual(["Mon, Jan 4"]);
    expect(midterm.some((m) => m.kind === "time" && m.text.includes("09:00"))).toBe(true);
    expect(midterm.some((m) => m.kind === "location" && m.text === "Grand Lecture Hall A")).toBe(true);

    for (const [sample, expected] of [
      ["Office hours on Mon, Dec 21 at 13:00.", "on Mon, Dec 21"],
      ["Quiz review Wed, Dec 23.", "Wed, Dec 23"],
      ["Midterm on Mon, Jan 4 in Grand Lecture Hall A.", "on Mon, Jan 4"],
    ] as const) {
      const dateSpans = findInlineDateTimeMatches(sample).filter((m) => m.kind === "date").map((m) => m.text);
      expect(dateSpans).toEqual([expected]);
    }

    const eu = extractMailSuggestedEvents(makeMail({ id: "m-eu", body: "Workshop on 18/05/2026 at 10:00." }), "2026-01-10");
    expect(eu[0]).toMatchObject({ date: "2026-05-18", startTime: "10:00" });
    const badEu = extractMailSuggestedEvents(makeMail({ id: "m-bad-eu", body: "Workshop on 31/02/2026." }), "2026-01-10");
    expect(badEu).toHaveLength(0);

    const euInline = findInlineDateTimeMatches("Workshop on 21/01/2027 (grade 9/10) or 31/02/2026.");
    expect(euInline.filter((m) => m.kind === "date").map((m) => m.text)).toEqual(["21/01/2027"]);

    expect(parseQuickEventInput("Exam prep 21/01/2027 14:00-15:00 Room 204", "2026-12-20")).toMatchObject({
      title: "Exam prep", date: "2027-01-21", startTime: "14:00", endTime: "15:00", location: "Room 204",
    });
    expect(parseQuickEventInput("Shallow review Fri 14:00 Hall", "2026-12-16")).toMatchObject({
      title: "Shallow review", date: "2026-12-18", startTime: "14:00", location: "Hall",
    });
    expect(parseQuickEventInput("Meet Fri 14:00 C++ Lab", "2026-12-16")).toMatchObject({
      title: "Meet", date: "2026-12-18", startTime: "14:00", location: "C++ Lab",
    });
  });

  it("infers folders dynamically with General fallback and recognizes generic course codes", () => {
    const folders = ["BIO 104 Cell Biology", "Mutual Aid", "Robotics Club"];
    expect(inferFolderForMail(makeMail({ id: "f1", subject: "BIO 104 Quiz" }), folders)).toBe("BIO 104 Cell Biology");
    expect(inferFolderForMail(makeMail({ id: "f2", subject: "Unrelated Note", labels: [] }), folders)).toBe("General");
    expect(inferFolderForMail(makeMail({ id: "f3", subject: "CS 201 Update", labels: [] }))).toBe("General");

    expect(inferCategoryForMail(makeMail({ id: "c1", subject: "BIO 104 Lab Prep" }))).toBe("course");
    expect(inferCategoryForMail(makeMail({ id: "c2", subject: "PHYS 220 Lecture" }))).toBe("course");
  });
});
