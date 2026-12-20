import { describe, expect, it } from "vitest";
import { exportEventsToIcs, parseIcsWithReport } from "./ics";

describe("icsImport report, RRULE, TZID, cancelled IDs, and UID hashing", () => {
  it("emits X-WR-TIMEZONE, STATUS:CONFIRMED + X-FOLIO-DONE, and X-FOLIO-COLOR", () => {
    const ics = exportEventsToIcs([
      {
        id: "evt-meta",
        title: "Exam Prep",
        date: "2026-05-15",
        startTime: "10:00",
        endTime: "11:00",
        category: "exam",
        color: "amber",
        status: "done",
      },
    ]);
    const localTz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (localTz) expect(ics).toContain(`X-WR-TIMEZONE:${localTz}`);
    expect(ics).toContain("STATUS:CONFIRMED");
    expect(ics).not.toContain("STATUS:COMPLETED");
    expect(ics).toContain("X-FOLIO-DONE:TRUE");
    expect(ics).toContain("X-FOLIO-COLOR:amber");

    const report = parseIcsWithReport(ics);
    expect(report.events).toHaveLength(1);
    expect(report.events[0].status).toBe("done");
    expect(report.events[0].color).toBe("amber");
  });

  it("expands DAILY, WEEKLY+BYDAY, and MONTHLY RRULEs with bounded caps", () => {
    const ics = [
      "BEGIN:VCALENDAR", "VERSION:2.0",
      "BEGIN:VEVENT", "UID:daily-cap", "DTSTART;VALUE=DATE:20260501", "SUMMARY:Standup", "RRULE:FREQ=DAILY;COUNT=100", "END:VEVENT",
      "BEGIN:VEVENT", "UID:weekly-days", "DTSTART:20260504T090000", "DTEND:20260504T100000", "SUMMARY:CS 201", "RRULE:FREQ=WEEKLY;BYDAY=MO,WE,FR;COUNT=4", "END:VEVENT",
      "BEGIN:VEVENT", "UID:monthly-31", "DTSTART;VALUE=DATE:20260131", "SUMMARY:Budget", "RRULE:FREQ=MONTHLY;UNTIL=20260630", "END:VEVENT",
      "END:VCALENDAR",
    ].join("\r\n");

    const report = parseIcsWithReport(ics);
    const daily = report.events.filter((e) => e.id.startsWith("daily-cap"));
    const weekly = report.events.filter((e) => e.id.startsWith("weekly-days"));
    const monthly = report.events.filter((e) => e.id.startsWith("monthly-31"));

    expect(daily).toHaveLength(52);
    expect(weekly.map((e) => e.date)).toEqual(["2026-05-04", "2026-05-06", "2026-05-08", "2026-05-11"]);
    expect(monthly.map((e) => e.date)).toEqual(["2026-01-31", "2026-03-31", "2026-05-31"]);
    expect(report.recurringExpandedCount).toBe(51 + 3 + 2);
  });

  it("collects CANCELLED UIDs, counts skipped events, and warns on unknown TZID", () => {
    const ics = [
      "BEGIN:VCALENDAR", "VERSION:2.0",
      "BEGIN:VEVENT", "UID:gone-1@cosmofolio.local", "DTSTART;VALUE=DATE:20260510", "STATUS:CANCELLED", "END:VEVENT",
      "BEGIN:VEVENT", "UID:broken-evt", "SUMMARY:Missing Start", "END:VEVENT",
      "BEGIN:VEVENT", "UID:unknown-tz", 'DTSTART;TZID="Mars/Phobos":20260510T120000', "SUMMARY:Mars Sync", "END:VEVENT",
      "END:VCALENDAR",
    ].join("\r\n");

    const report = parseIcsWithReport(ics);
    expect(report.cancelledIds).toEqual(["gone-1"]);
    expect(report.skippedCount).toBe(1);
    expect(report.timezoneWarnings).toBe(1);
    expect(report.events).toHaveLength(1);
    expect(report.events[0]).toMatchObject({ id: "unknown-tz", date: "2026-05-10", startTime: "12:00" });
  });

  it("converts valid IANA TZID timestamps to local wall time", () => {
    const utcRef = new Date(Date.UTC(2026, 5, 1, 16, 0, 0));
    const expectedDate = `${utcRef.getFullYear()}-${String(utcRef.getMonth() + 1).padStart(2, "0")}-${String(utcRef.getDate()).padStart(2, "0")}`;
    const expectedTime = `${String(utcRef.getHours()).padStart(2, "0")}:${String(utcRef.getMinutes()).padStart(2, "0")}`;
    const ics = [
      "BEGIN:VCALENDAR", "VERSION:2.0",
      "BEGIN:VEVENT", "UID:tz-utc", "DTSTART;TZID=UTC:20260601T160000", "SUMMARY:UTC Call", "END:VEVENT",
      "END:VCALENDAR",
    ].join("\r\n");

    const report = parseIcsWithReport(ics);
    expect(report.timezoneWarnings).toBe(0);
    expect(report.events[0]).toMatchObject({ date: expectedDate, startTime: expectedTime });
  });

  it("merges duplicate CATEGORIES lines, validates X-FOLIO-COLOR, and hashes long UIDs without collisions", () => {
    const prefix = "a".repeat(80);
    const uidA = `${prefix}-alpha-1`;
    const uidB = `${prefix}-beta-2`;
    const ics = [
      "BEGIN:VCALENDAR", "VERSION:2.0",
      "BEGIN:VEVENT", `UID:${uidA}`, "DTSTART;VALUE=DATE:20260512", "CATEGORIES:CUSTOM_TAG", "CATEGORIES:EXAM", "X-FOLIO-COLOR:notacolor", "SUMMARY:A", "END:VEVENT",
      "BEGIN:VEVENT", `UID:${uidB}`, "DTSTART;VALUE=DATE:20260513", "CATEGORIES:CLUB", "X-FOLIO-COLOR:green", "SUMMARY:B", "END:VEVENT",
      "END:VCALENDAR",
    ].join("\r\n");

    const report = parseIcsWithReport(ics);
    expect(report.events).toHaveLength(2);
    expect(report.events[0].id).not.toBe(report.events[1].id);
    expect(report.events[0].category).toBe("exam");
    expect(report.events[0].color).toBe("red");
    expect(report.events[1].category).toBe("club");
    expect(report.events[1].color).toBe("green");
  });

  it("parses RFC 5545 DURATION including overnight and invalid spans", () => {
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
    const parsed = parseIcsWithReport(durIcs).events;
    expect(parsed[0]).toMatchObject({ id: "dur-timed", startTime: "09:30", endTime: "11:00" });
    expect(parsed[1]).toMatchObject({ id: "dur-night", date: "2026-05-12", startTime: "23:30", endDate: "2026-05-13", endTime: "00:30" });
    expect(parsed[2]).toMatchObject({ id: "dur-allday", date: "2026-06-01", endDate: "2026-06-03" });
    expect([parsed[3].endTime, parsed[4].endTime, parsed[5].endTime]).toEqual([undefined, undefined, undefined]);
  });

  it("converts RRULE UNTIL UTC Z timestamps into local dates before capping recurrence", () => {
    const untilUtc = new Date(Date.UTC(2026, 4, 3, 1, 0, 0));
    const expectedEnd = `${untilUtc.getFullYear()}-${String(untilUtc.getMonth() + 1).padStart(2, "0")}-${String(untilUtc.getDate()).padStart(2, "0")}`;
    const ics = [
      "BEGIN:VCALENDAR", "VERSION:2.0",
      "BEGIN:VEVENT", "UID:until-z", "DTSTART;VALUE=DATE:20260501", "SUMMARY:Check", "RRULE:FREQ=DAILY;UNTIL=20260503T010000Z", "END:VEVENT",
      "END:VCALENDAR",
    ].join("\r\n");
    const dates = parseIcsWithReport(ics).events.map((e) => e.date);
    expect(dates[dates.length - 1]).toBe(expectedEnd);
  });
});
