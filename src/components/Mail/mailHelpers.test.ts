import { afterEach, describe, expect, it, vi } from "vitest";
import { SEED_CS201_MIDTERM_DATE, SEED_EVENTS, formatSeedDate, nextBusinessDayIso, nextWeekdayIso, offsetDateIso } from "../../data/seedCalendar";
import { SEED_MESSAGES } from "../../data/seedMail";
import { SEED_RESOURCES } from "../../data/seedResources";
import type { MailMessage, ResourceItem } from "../../types";
import {
  filterMailMessages, findSavedResourceForAttachment, formatMailShortDate,
  getSenderAvatarTone, getSenderInitials, isMailEventLikely, resolveMailSuggestedEvent,
} from "./mailHelpers";

function makeMail(overrides: Partial<MailMessage> & { id: string }): MailMessage {
  return {
    accountId: "campus", fromName: "Alex Rivera", fromEmail: "alex.rivera@campus.edu",
    toEmail: "student@campus.edu", subject: "General update", dateIso: "2026-12-18T10:00:00.000Z",
    preview: "Quick preview", body: "Nothing scheduled here.", isUnread: false, isStarred: false,
    isArchived: false, labels: [], attachments: [], thread: [], ...overrides,
  };
}

describe("mailHelpers", () => {
  afterEach(() => { vi.useRealTimers(); });

  describe("filterMailMessages", () => {
    const messages = [
      makeMail({ id: "m1", accountId: "campus", subject: "Lab Report Feedback", dateIso: "2026-12-19T09:00:00.000Z", isUnread: true, isStarred: true, labels: ["courses"] }),
      makeMail({
        id: "m2", accountId: "community", fromName: "Maya Chen", fromEmail: "maya@community.org",
        subject: "Food Drive Logistics", body: "Bring reusable crates to the courtyard.",
        dateIso: "2026-12-18T12:00:00.000Z", isUnread: true, isStarred: false,
        attachments: [{ id: "att1", filename: "volunteer-roster.csv", mimeType: "text/csv", sizeLabel: "4 KB", resourceKind: "spreadsheet", previewText: "Name,Shift" }],
      }),
      makeMail({ id: "m3", accountId: "campus", subject: "Archived Receipt", dateIso: "2026-12-17T08:00:00.000Z", isArchived: true, isStarred: true }),
      makeMail({ id: "m4", accountId: "personal", subject: "Old Ticket", dateIso: "not-a-date", isUnread: false, isStarred: false }),
    ];

    it("separates inbox and archived buckets", () => {
      expect(filterMailMessages(messages, { accountId: null, filter: "all", showArchived: false, query: "" }).map((m) => m.id)).toEqual(["m1", "m2", "m4"]);
      expect(filterMailMessages(messages, { accountId: null, filter: "all", showArchived: true, query: "" }).map((m) => m.id)).toEqual(["m3"]);
    });

    it("filters by accountId and all/unread/starred status", () => {
      expect(filterMailMessages(messages, { accountId: "campus", filter: "all", showArchived: false, query: "" }).map((m) => m.id)).toEqual(["m1"]);
      expect(filterMailMessages(messages, { accountId: null, filter: "unread", showArchived: false, query: "" }).map((m) => m.id)).toEqual(["m1", "m2"]);
      expect(filterMailMessages(messages, { accountId: null, filter: "starred", showArchived: false, query: "" }).map((m) => m.id)).toEqual(["m1"]);
      expect(filterMailMessages(messages, { accountId: "campus", filter: "starred", showArchived: true, query: "" }).map((m) => m.id)).toEqual(["m3"]);
      const sentMsg = makeMail({ id: "m5", accountId: "campus", labels: ["Sent"] });
      expect(filterMailMessages([...messages, sentMsg], { accountId: null, filter: "sent", showArchived: false, query: "" }).map((m) => m.id)).toEqual(["m5"]);
    });

    it("matches search queries case-insensitively across headers, body, labels, and attachment names", () => {
      expect(filterMailMessages(messages, { accountId: null, filter: "all", showArchived: false, query: "  COURSES " }).map((m) => m.id)).toEqual(["m1"]);
      expect(filterMailMessages(messages, { accountId: null, filter: "all", showArchived: false, query: "courtyard" }).map((m) => m.id)).toEqual(["m2"]);
      expect(filterMailMessages(messages, { accountId: null, filter: "all", showArchived: false, query: "volunteer-roster.csv" }).map((m) => m.id)).toEqual(["m2"]);
      expect(filterMailMessages(messages, { accountId: null, filter: "all", showArchived: false, query: "no-match" })).toEqual([]);
    });

    it("sorts newest first with invalid timestamps last without mutating input", () => {
      const unordered = [messages[3], messages[1], messages[0]];
      const snapshot = unordered.map((m) => m.id);
      const result = filterMailMessages(unordered, { accountId: null, filter: "all", showArchived: false, query: "" });
      expect(result.map((m) => m.id)).toEqual(["m1", "m2", "m4"]);
      expect(unordered.map((m) => m.id)).toEqual(snapshot);
    });
  });

  describe("formatMailShortDate", () => {
    it("formats today as time, past days as short date, and invalid dates as empty string", () => {
      vi.useFakeTimers();
      vi.setSystemTime(new Date(2026, 11, 19, 14, 0, 0));

      const todayIso = new Date(2026, 11, 19, 8, 40, 0).toISOString();
      const earlierIso = new Date(2026, 10, 5, 10, 0, 0).toISOString();
      const lastYearSameDayIso = new Date(2025, 11, 19, 8, 40, 0).toISOString();

      expect(formatMailShortDate(todayIso)).toBe("08:40");
      expect(formatMailShortDate(earlierIso)).toBe("Nov 5");
      expect(formatMailShortDate(lastYearSameDayIso)).toBe("Dec 19");
      expect(formatMailShortDate("invalid-iso")).toBe("");
    });
  });

  describe("getSenderInitials", () => {
    it("derives crisp 1-2 character initials from names and strips honorifics", () => {
      expect(getSenderInitials("Maya Chen", "maya@community.org")).toBe("MC");
      expect(getSenderInitials("Alex Marie Rivera", "alex@campus.edu")).toBe("AR");
      expect(getSenderInitials("Prof. Hannah Brooks", "hbrooks@campus.edu")).toBe("HB");
      expect(getSenderInitials("Dr. Omar Ali", "oali@campus.edu")).toBe("OA");
      expect(getSenderInitials("Registrar", "registrar@campus.edu")).toBe("RE");
      expect(getSenderInitials("Dr.", "office@campus.edu")).toBe("DR");
    });

    it("falls back to email local parts or question mark when name is empty", () => {
      expect(getSenderInitials("", "alex.rivera@campus.edu")).toBe("AR");
      expect(getSenderInitials("   ", "sam_patel@campus.edu")).toBe("SP");
      expect(getSenderInitials("—", "library@campus.edu")).toBe("LI");
      expect(getSenderInitials("", "")).toBe("?");
    });
  });

  describe("getSenderAvatarTone", () => {
    it("maps seeds deterministically, ignoring case and surrounding whitespace", () => {
      const a = getSenderAvatarTone("  Maya@Community.ORG ");
      const b = getSenderAvatarTone("maya@community.org");
      expect(a).toBe(b);
      expect(a.length).toBeGreaterThan(0);
      expect(a).toContain("dark:");

      const tones = new Set(
        ["alpha@campus.edu", "beta@campus.edu", "gamma@campus.edu", "delta@campus.edu", "epsilon@campus.edu", "zeta@campus.edu", "eta@campus.edu", "theta@campus.edu"].map(
          getSenderAvatarTone,
        ),
      );
      expect(tones.size).toBeGreaterThan(1);
    });
  });

  describe("isMailEventLikely", () => {
    it("returns true when suggestedEvent is attached", () => {
      const mail = makeMail({
        id: "ev",
        subject: "FYI",
        body: "Plain note.",
        suggestedEvent: {
          title: "Office Hours",
          date: "2026-12-20",
          category: "course",
        },
      });
      expect(isMailEventLikely(mail)).toBe(true);
    });

    it("detects clock times, meridiem times, ISO dates, and month-day patterns", () => {
      expect(isMailEventLikely(makeMail({ id: "1", subject: "Sync at 14:30", body: "" }))).toBe(true);
      expect(isMailEventLikely(makeMail({ id: "2", subject: "Notice", body: "Meet at 9:05." }))).toBe(true);
      expect(isMailEventLikely(makeMail({ id: "3", subject: "Call", body: "Free at 2pm?" }))).toBe(true);
      expect(isMailEventLikely(makeMail({ id: "4", subject: "Room", body: "Doors open 10 AM." }))).toBe(true);
      expect(isMailEventLikely(makeMail({ id: "5", subject: "Deadline 2026-12-20", body: "" }))).toBe(true);
      expect(isMailEventLikely(makeMail({ id: "6", subject: "Notice", body: "Poster session on Dec 19" }))).toBe(true);
      expect(isMailEventLikely(makeMail({ id: "7", subject: "Notice", body: "Kickoff January 5" }))).toBe(true);
    });

    it("returns false for plain messages and invalid time patterns", () => {
      expect(isMailEventLikely(makeMail({ id: "n1", subject: "Syllabus posted", body: "Review chapter four." }))).toBe(false);
      expect(isMailEventLikely(makeMail({ id: "n2", subject: "Code 25:99", body: "Ref 13pm and 0am." }))).toBe(false);
    });
  });

  describe("findSavedResourceForAttachment", () => {
    it("matches by sourceMailId, normalized title, and resourceKind to avoid collisions", () => {
      const note: ResourceItem = {
        id: "r1", title: "Midterm Notes", kind: "note", folder: "CS 201", tags: [], isFavorite: false,
        createdAt: "2026-05-01T10:00:00Z", updatedAt: "2026-05-01T10:00:00Z", excerpt: "", content: "",
        sourceMailId: "m1",
      };
      const pdfAtt = { id: "a1", filename: "Midterm-Notes.pdf", mimeType: "application/pdf", sizeLabel: "10 KB", resourceKind: "pdf" as const, previewText: "" };
      const noteAtt = { id: "a2", filename: "Midterm_Notes.md", mimeType: "text/markdown", sizeLabel: "2 KB", resourceKind: "note" as const, previewText: "" };
      expect(findSavedResourceForAttachment([note], "m1", pdfAtt)).toBeUndefined();
      expect(findSavedResourceForAttachment([note], "m1", noteAtt)?.id).toBe("r1");

      const renamedWithId: ResourceItem = { ...note, title: "Totally Different Title", sourceAttachmentId: "a2" };
      expect(findSavedResourceForAttachment([renamedWithId], "m1", noteAtt)?.id).toBe("r1");
      expect(findSavedResourceForAttachment([renamedWithId], "m1", pdfAtt)).toBeUndefined();
    });
  });

  describe("resolveMailSuggestedEvent", () => {
    it("derives live NLP suggestions for non-seeded/composed mails and skips plain messages", () => {
      const composed = makeMail({
        id: "m-new",
        accountId: "acc-campus",
        subject: "CS 201 Group Review",
        body: "Meet May 18, 2026 from 15:00 to 16:30 at Main Library 3F for practice.",
      });
      expect(resolveMailSuggestedEvent(composed)).toEqual({
        title: "CS 201 Group Review",
        date: "2026-05-18",
        startTime: "15:00",
        endTime: "16:30",
        location: "Main Library 3F",
        category: "course",
      });
      expect(resolveMailSuggestedEvent(makeMail({ id: "m-plain" }))).toBeNull();

      const flyer = SEED_MESSAGES.find((m) => m.id === "mail-campus-flyer");
      expect(flyer?.suggestedEvent).toBeUndefined();
      const flyerSuggestion = flyer ? resolveMailSuggestedEvent(flyer) : null;
      expect(flyerSuggestion).toMatchObject({
        title: "Bike Repair Clinic",
        startTime: "10:00",
        endTime: "14:00",
        location: "Community Hub West Courtyard",
        category: "community",
      });
    });
  });

  describe("weekday-aware seed dates & parity", () => {
    it("keeps Pantry Shift on Saturday, exams/demo on weekdays, skips Dec 25/Jan 1, and aligns copy", () => {
      expect(nextWeekdayIso(2, 6, new Date(2026, 11, 20))).toBe("2026-12-26");
      expect(nextBusinessDayIso(5, new Date(2026, 11, 20))).toBe("2026-12-28");
      expect(nextBusinessDayIso(14, new Date(2026, 11, 20))).toBe("2027-01-04");
      expect(nextBusinessDayIso(0, new Date(2026, 11, 25))).toBe("2026-12-28");
      expect(nextBusinessDayIso(0, new Date(2027, 0, 1))).toBe("2027-01-04");

      const dayOf = (iso: string) => {
        const [y, m, d] = iso.split("-").map(Number);
        return new Date(y, m - 1, d).getDay();
      };
      const pantry = SEED_EVENTS.find((e) => e.id === "evt-food-drive");
      expect(pantry?.sourceMailId).toBe("mail-aid-briefing");
      expect(pantry ? dayOf(pantry.date) : -1).toBe(6);

      for (const id of ["evt-math210-quiz", "evt-robotics-demo", "evt-cs201-midterm"]) {
        const ev = SEED_EVENTS.find((e) => e.id === id);
        expect(ev).toBeDefined();
        const dow = ev ? dayOf(ev.date) : -1;
        expect(dow).toBeGreaterThanOrEqual(1);
        expect(dow).toBeLessThanOrEqual(5);
      }

      const csMail = SEED_MESSAGES.find((m) => m.id === "mail-cs201-officehours");
      const midtermLabel = formatSeedDate(SEED_CS201_MIDTERM_DATE);
      expect(csMail?.suggestedEvent).toMatchObject({
        title: "Prof. Brooks Extra Office Hours",
        date: offsetDateIso(1),
        startTime: "13:00",
        endTime: "14:00",
        location: "North Hall 318",
      });
      expect(csMail?.body).toContain(midtermLabel);
      expect(csMail?.attachments[0]?.previewText.startsWith("CS 201 MIDTERM SCOPE\n")).toBe(true);
      expect(csMail?.attachments[0]?.previewText).toContain(midtermLabel);

      const pantrySheet = SEED_RESOURCES.find((r) => r.id === "res-pantry-sheet");
      expect(pantrySheet?.sheet?.rows.some((row) => row[0] === "Lentils")).toBe(true);
    });
  });
});
