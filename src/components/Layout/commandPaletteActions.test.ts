import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SEED_EVENTS } from "../../data/seedCalendar";
import { SEED_MESSAGES } from "../../data/seedMail";
import { SEED_RESOURCES } from "../../data/seedResources";
import type { CalendarEvent } from "../../types";
import { buildPaletteResults } from "./commandPaletteActions";

const CS201_MONDAY_EVENT: CalendarEvent = {
  id: "evt-cs201-mon",
  title: "CS 201: Priority Queues & Heaps",
  date: "2026-12-21",
  startTime: "09:30",
  endTime: "11:00",
  location: "Science Hall 204",
  category: "course",
  color: "blue",
  status: "confirmed",
};

describe("commandPaletteActions", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 11, 16, 12, 0, 0));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("keeps CS 201 event ranked above quick-add for '09:30 CS 201' and 'Mon 09:30 CS 201'", () => {
    const timeQuery = buildPaletteResults("09:30 CS 201", [], [CS201_MONDAY_EVENT], []);
    expect(timeQuery[0]).toMatchObject({ kind: "event", itemId: "evt-cs201-mon" });
    const timeQuick = timeQuery.find((r) => r.kind === "quick-event");
    if (timeQuick) expect(timeQuick.score).toBeLessThan(1);

    const dayTimeQuery = buildPaletteResults("Mon 09:30 CS 201", [], [CS201_MONDAY_EVENT], []);
    expect(dayTimeQuery[0]).toMatchObject({ kind: "event", itemId: "evt-cs201-mon" });
    const dayTimeQuick = dayTimeQuery.find((r) => r.kind === "quick-event");
    expect(dayTimeQuick?.score ?? 0).toBeLessThan(100);
  });

  it("suppresses dangling single-word quick-add for 'Saturday Pantry'", () => {
    const results = buildPaletteResults("Saturday Pantry", SEED_RESOURCES, SEED_EVENTS, SEED_MESSAGES);
    expect(results.some((r) => r.kind === "quick-event")).toBe(false);
    expect(results.some((r) => r.kind === "resource" && r.itemId === "res-aid-checklist")).toBe(true);
  });

  it("prioritizes explicit creation command 'add Lab Fri 2pm' at rank 100", () => {
    const results = buildPaletteResults("add Lab Fri 2pm", SEED_RESOURCES, SEED_EVENTS, SEED_MESSAGES);
    expect(results[0].kind).toBe("quick-event");
    expect(results[0].score).toBe(100);
    if (results[0].kind === "quick-event") {
      expect(results[0].event).toMatchObject({
        date: "2026-12-18",
        startTime: "14:00",
        endTime: "15:00",
      });
      expect(results[0].event.title.toLowerCase()).toContain("lab");
      expect(results[0].event.endDate).toBeUndefined();
    }
  });

  it("sets next-day endDate for overnight quick-event ranges", () => {
    const results = buildPaletteResults("add Night Watch Fri 22:00-02:00", [], [], []);
    expect(results[0].kind).toBe("quick-event");
    expect(results[0].score).toBe(100);
    if (results[0].kind === "quick-event") {
      expect(results[0].event).toMatchObject({
        date: "2026-12-18",
        endDate: "2026-12-19",
        startTime: "22:00",
        endTime: "02:00",
      });
    }
  });
});
