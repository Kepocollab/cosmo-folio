import { describe, expect, it } from "vitest";
import type { CalendarEvent } from "../types";
import { exportEventsToIcs, parseIcsToEvents } from "./ics";

describe("ics export and parse", () => {
  it("roundtrips an all-day single-day event", () => {
    const input: CalendarEvent = {
      id: "evt-all-day", title: "Project Milestone Due", date: "2026-05-14", location: "Campus Portal",
      category: "deadline", color: "amber", status: "confirmed", notes: "Upload final writeup before midnight.",
    };
    const ics = exportEventsToIcs([input]);
    expect(ics).toContain("DTSTART;VALUE=DATE:20260514");
    expect(ics).toContain("DTEND;VALUE=DATE:20260515");
    const parsed = parseIcsToEvents(ics);
    expect(parsed).toHaveLength(1);
    expect(parsed[0]).toEqual({ ...input });
  });

  it("roundtrips a multi-day all-day event preserving inclusive endDate", () => {
    const input: CalendarEvent = {
      id: "evt-multi-day", title: "Campus Civic Sprint", date: "2026-06-08", endDate: "2026-06-10",
      location: "Innovation Studio", category: "club", color: "violet", status: "provisional",
    };
    const ics = exportEventsToIcs([input]);
    expect(ics).toContain("DTSTART;VALUE=DATE:20260608");
    expect(ics).toContain("DTEND;VALUE=DATE:20260611");
    expect(ics).toContain("STATUS:TENTATIVE");
    const parsed = parseIcsToEvents(ics);
    expect(parsed).toHaveLength(1);
    expect(parsed[0]).toMatchObject({
      id: "evt-multi-day", title: "Campus Civic Sprint", date: "2026-06-08", endDate: "2026-06-10",
      location: "Innovation Studio", category: "club", color: "violet", status: "provisional",
    });
  });

  it("roundtrips timed events and defaults missing endTime to +1 hour", () => {
    const explicit: CalendarEvent = {
      id: "evt-timed", title: "CS 201 Lecture", date: "2026-05-15", startTime: "09:30", endTime: "11:00",
      location: "Science Hall 204", category: "course", color: "blue", status: "confirmed",
    };
    const lateNoEnd: CalendarEvent = {
      id: "evt-late", title: "Night Lab Check", date: "2026-05-15", startTime: "23:15",
      category: "personal", color: "ink", status: "confirmed",
    };
    const parsed = parseIcsToEvents(exportEventsToIcs([explicit, lateNoEnd]));
    expect(parsed).toHaveLength(2);
    expect(parsed[0]).toMatchObject({ id: "evt-timed", date: "2026-05-15", startTime: "09:30", endTime: "11:00", category: "course", color: "blue" });
    expect(parsed[1]).toMatchObject({ id: "evt-late", date: "2026-05-15", startTime: "23:15", endTime: "00:15", endDate: "2026-05-16", category: "personal", color: "ink" });
  });

  it("roundtrips multi-day timed events", () => {
    const input: CalendarEvent = {
      id: "evt-overnight", title: "Observatory Watch", date: "2026-07-01", endDate: "2026-07-02",
      startTime: "21:00", endTime: "02:30", category: "community", color: "green", status: "confirmed",
    };
    const parsed = parseIcsToEvents(exportEventsToIcs([input]));
    expect(parsed).toHaveLength(1);
    expect(parsed[0]).toMatchObject({ date: "2026-07-01", endDate: "2026-07-02", startTime: "21:00", endTime: "02:30", category: "community", color: "green" });
  });

  it("escapes and unescapes semicolons, commas, backslashes, and newlines", () => {
    const input: CalendarEvent = {
      id: "evt-escape",
      title: "Exam; Review, Part \\1",
      date: "2026-05-20",
      startTime: "14:00",
      endTime: "15:00",
      location: "North Hall, Room 318; Desk \\B",
      notes: "Line 1: BFS, DFS\nLine 2: check path C:\\notes\nLine 3; bring pen",
      category: "exam",
      color: "red",
      status: "confirmed",
    };

    const ics = exportEventsToIcs([input]);
    expect(ics).toContain("SUMMARY:Exam\\; Review\\, Part \\\\1");
    expect(ics).toContain("\\nLine 2: check path C:\\\\notes");

    const parsed = parseIcsToEvents(ics);
    expect(parsed).toHaveLength(1);
    expect(parsed[0].title).toBe(input.title);
    expect(parsed[0].location).toBe(input.location);
    expect(parsed[0].notes).toBe(input.notes);
  });

  it("unfolds RFC 5545 folded lines using spaces or tabs", () => {
    const longNotes =
      "Bring the annotated worksheet, lab notebook, student badge, spare markers, and team checklist before the door opens at nine.";
    const exported = exportEventsToIcs([
      {
        id: "evt-fold",
        title: "Long Description Workshop Session Across Multiple Rooms",
        date: "2026-05-22",
        notes: longNotes,
        category: "community",
        color: "green",
        status: "confirmed",
      },
    ]);
    expect(exported).toContain("\r\n ");
    expect(parseIcsToEvents(exported)[0].notes).toBe(longNotes);

    const tabFolded = [
      "BEGIN:VCALENDAR",
      "VERSION:2.0",
      "BEGIN:VEVENT",
      "UID:tab-folded@cosmofolio.local",
      "DTSTART;VALUE=DATE:20260525",
      "SUMMARY:Weekly Study",
      "\t Group Session",
      "LOCATION:Main Library",
      "\t Room 3B",
      "CATEGORIES:COURSE",
      "END:VEVENT",
      "END:VCALENDAR",
    ].join("\r\n");

    const parsed = parseIcsToEvents(tabFolded);
    expect(parsed).toHaveLength(1);
    expect(parsed[0].id).toBe("tab-folded");
    expect(parsed[0].title).toBe("Weekly Study Group Session");
    expect(parsed[0].location).toBe("Main Library Room 3B");
  });

  it("parses UTC Z timestamps into valid local date and time fields", () => {
    const utcExpected = new Date(Date.UTC(2026, 4, 18, 14, 30, 0));
    const expectedDate = [
      String(utcExpected.getFullYear()),
      String(utcExpected.getMonth() + 1).padStart(2, "0"),
      String(utcExpected.getDate()).padStart(2, "0"),
    ].join("-");
    const expectedTime = [
      String(utcExpected.getHours()).padStart(2, "0"),
      String(utcExpected.getMinutes()).padStart(2, "0"),
    ].join(":");

    const ics = [
      "BEGIN:VCALENDAR",
      "VERSION:2.0",
      "BEGIN:VEVENT",
      "UID:utc!bad#id@cosmofolio.local",
      "DTSTART:20260518T143000Z",
      "CATEGORIES:UNKNOWN_TAG",
      "END:VEVENT",
      "END:VCALENDAR",
    ].join("\r\n");

    const parsed = parseIcsToEvents(ics);
    expect(parsed).toHaveLength(1);
    expect(parsed[0]).toMatchObject({
      id: "utc-bad-id",
      title: "Untitled event",
      date: expectedDate,
      startTime: expectedTime,
      category: "personal",
      color: "ink",
      status: "confirmed",
    });
  });

  it("returns empty array on malformed or empty input without throwing", () => {
    expect(parseIcsToEvents("")).toEqual([]);
    expect(parseIcsToEvents("   \r\n  ")).toEqual([]);
    expect(parseIcsToEvents("not an ics file at all")).toEqual([]);
    expect(parseIcsToEvents("BEGIN:VCALENDAR\r\nVERSION:2.0\r\nEND:VCALENDAR")).toEqual([]);
    expect(parseIcsToEvents("BEGIN:VEVENT\r\nSUMMARY:Unclosed\r\nDTSTART:20260501")).toEqual([]);
  });

  it("ignores invalid dates during both export and parse", () => {
    const valid: CalendarEvent = {
      id: "evt-ok",
      title: "Valid Event",
      date: "2026-05-12",
      category: "course",
      color: "blue",
      status: "confirmed",
    };
    const badExport: CalendarEvent = {
      ...valid,
      id: "evt-bad-date",
      date: "2026-02-30",
    };

    const exported = exportEventsToIcs([badExport, valid]);
    expect(exported).not.toContain("evt-bad-date");
    expect(exported).toContain("evt-ok");

    const mixedIcs = [
      "BEGIN:VCALENDAR", "VERSION:2.0",
      "BEGIN:VEVENT", "UID:bad-feb", "DTSTART;VALUE=DATE:20260230", "SUMMARY:Invalid Feb", "END:VEVENT",
      "BEGIN:VEVENT", "UID:bad-hour", "DTSTART:20260512T259000", "SUMMARY:Invalid Time", "END:VEVENT",
      "BEGIN:VEVENT", "UID:bad-sec", "DTSTART:20260512T120060Z", "SUMMARY:Invalid Sec", "END:VEVENT",
      "BEGIN:VEVENT", "UID:missing-dt", "DTSTART:", "SUMMARY:No Date", "END:VEVENT",
      "BEGIN:VEVENT", "UID:good-one", "DTSTART;VALUE=DATE:20260512", "SUMMARY:Good Event", "END:VEVENT",
      "END:VCALENDAR",
    ].join("\r\n");

    const parsed = parseIcsToEvents(mixedIcs);
    expect(parsed).toHaveLength(1);
    expect(parsed[0].id).toBe("good-one");
    expect(parsed[0].title).toBe("Good Event");
  });

  it("ignores nested VALARM subcomponents without overwriting parent SUMMARY or DESCRIPTION", () => {
    const alarmIcs = [
      "BEGIN:VCALENDAR", "VERSION:2.0", "BEGIN:VEVENT",
      "UID:with-alarm", "DTSTART;VALUE=DATE:20260610", "SUMMARY:Midterm Review", "DESCRIPTION:Bring notes",
      "BEGIN:VALARM", "ACTION:DISPLAY", "TRIGGER:-PT15M", "SUMMARY:Alarm Override", "DESCRIPTION:Popup", "END:VALARM",
      "END:VEVENT", "END:VCALENDAR",
    ].join("\r\n");

    const parsed = parseIcsToEvents(alarmIcs);
    expect(parsed).toHaveLength(1);
    expect(parsed[0].title).toBe("Midterm Review");
    expect(parsed[0].notes).toBe("Bring notes");
  });

  it("parses quoted RFC 5545 parameter values containing colons and semicolons", () => {
    const quotedIcs = [
      "BEGIN:VCALENDAR", "VERSION:2.0", "BEGIN:VEVENT",
      "UID:quoted-params",
      'DTSTART;TZID="UTC+01:00":20260420T090000',
      'SUMMARY;ALTREP="http://example.org:8080/x;v=1":Brief',
      "END:VEVENT", "END:VCALENDAR",
    ].join("\r\n");

    const parsed = parseIcsToEvents(quotedIcs);
    expect(parsed).toHaveLength(1);
    expect(parsed[0]).toMatchObject({ id: "quoted-params", title: "Brief", date: "2026-04-20", startTime: "09:00" });
  });

  it("rejects UTC Z timestamps that roll over invalid calendar dates", () => {
    const rolloverIcs = [
      "BEGIN:VCALENDAR", "VERSION:2.0",
      "BEGIN:VEVENT", "UID:bad-utc-feb", "DTSTART:20260230T120000Z", "SUMMARY:Bad Feb UTC", "END:VEVENT",
      "BEGIN:VEVENT", "UID:bad-utc-apr", "DTSTART:20260431T090000Z", "SUMMARY:Bad Apr UTC", "END:VEVENT",
      "BEGIN:VEVENT", "UID:ok-utc", "DTSTART:20260512T120000Z", "SUMMARY:Valid UTC", "END:VEVENT",
      "END:VCALENDAR",
    ].join("\r\n");

    const parsed = parseIcsToEvents(rolloverIcs);
    expect(parsed).toHaveLength(1);
    expect(parsed[0].id).toBe("ok-utc");
  });

  it("includes X-WR-CALNAME on export, skips CANCELLED events, and drops inverted DTEND spans", () => {
    const exported = exportEventsToIcs([{ id: "e1", title: "Demo", date: "2026-05-12", category: "course", color: "blue", status: "confirmed" }]);
    expect(exported).toContain("X-WR-CALNAME:Folio");

    const edgeIcs = [
      "BEGIN:VCALENDAR", "VERSION:2.0",
      "BEGIN:VEVENT", "UID:cancelled-evt", "DTSTART;VALUE=DATE:20260512", "SUMMARY:Canceled", "STATUS:CANCELLED", "END:VEVENT",
      "BEGIN:VEVENT", "UID:inverted-evt", "DTSTART:20260512T140000", "DTEND:20260512T130000", "SUMMARY:Backwards", "END:VEVENT",
      "END:VCALENDAR",
    ].join("\r\n");

    const parsed = parseIcsToEvents(edgeIcs);
    expect(parsed).toHaveLength(1);
    expect(parsed[0].id).toBe("inverted-evt");
    expect(parsed[0].startTime).toBe("14:00");
    expect(parsed[0].endTime).toBeUndefined();
  });

  it("rolls overnight timed events and sanitizes inverted endDate or zero-length spans", () => {
    const exported = exportEventsToIcs([
      { id: "overnight", title: "Late Shift", date: "2026-05-12", startTime: "23:30", endTime: "00:30", category: "community", color: "green", status: "confirmed" },
      { id: "bad-enddate", title: "Bad End", date: "2026-05-12", endDate: "2026-05-10", startTime: "10:00", endTime: "11:00", category: "course", color: "blue", status: "confirmed" },
      { id: "zero-len", title: "Zero", date: "2026-05-12", startTime: "14:00", endTime: "14:00", category: "course", color: "blue", status: "confirmed" },
      { id: "bad-allday", title: "All Day", date: "2026-05-12", endDate: "2026-05-09", category: "personal", color: "ink", status: "confirmed" },
    ]);
    expect(exported).toContain("DTSTART:20260512T233000\r\nDTEND:20260513T003000");
    expect(exported).toContain("DTSTART:20260512T100000\r\nDTEND:20260512T110000");
    expect(exported).toContain("DTSTART:20260512T140000\r\nDTEND:20260512T150000");
    expect(exported).toContain("DTSTART;VALUE=DATE:20260512\r\nDTEND;VALUE=DATE:20260513");
  });

  it("parses RFC 5545 DURATION and preserves STATUS:COMPLETED round-trip", () => {
    const doneIcs = exportEventsToIcs([{ id: "d1", title: "Done", date: "2026-05-12", category: "course", color: "blue", status: "done" }]);
    expect(doneIcs).toContain("STATUS:COMPLETED");
    expect(parseIcsToEvents(doneIcs)[0].status).toBe("done");
    const durIcs = [
      "BEGIN:VCALENDAR", "VERSION:2.0",
      "BEGIN:VEVENT", "UID:dur-timed", "DTSTART:20260512T093000", "DURATION:PT1H30M", "SUMMARY:Lab", "END:VEVENT",
      "BEGIN:VEVENT", "UID:dur-night", "DTSTART:20260512T233000", "DURATION:PT1H", "SUMMARY:Watch", "END:VEVENT",
      "BEGIN:VEVENT", "UID:dur-allday", "DTSTART;VALUE=DATE:20260601", "DURATION:P3D", "SUMMARY:Retreat", "END:VEVENT",
      "BEGIN:VEVENT", "UID:dur-bad", "DTSTART:20260512T100000", "DURATION:-PT1H", "SUMMARY:Neg", "END:VEVENT",
      "BEGIN:VEVENT", "UID:dur-empty", "DTSTART:20260512T100000", "DURATION:PT", "SUMMARY:Empty", "END:VEVENT",
      "BEGIN:VEVENT", "UID:dur-huge", "DTSTART:20260512T100000", "DURATION:P999999999W", "SUMMARY:Huge", "END:VEVENT",
      "END:VCALENDAR",
    ].join("\r\n");
    const parsed = parseIcsToEvents(durIcs);
    expect(parsed[0]).toMatchObject({ id: "dur-timed", startTime: "09:30", endTime: "11:00" });
    expect(parsed[1]).toMatchObject({ id: "dur-night", date: "2026-05-12", startTime: "23:30", endDate: "2026-05-13", endTime: "00:30" });
    expect(parsed[2]).toMatchObject({ id: "dur-allday", date: "2026-06-01", endDate: "2026-06-03" });
    expect([parsed[3].endTime, parsed[4].endTime, parsed[5].endTime]).toEqual([undefined, undefined, undefined]);
  });
});
