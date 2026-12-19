import { describe, expect, it } from "vitest";
import type { CalendarEvent } from "../../types";
import {
  buildMonthGrid,
  compactEventTitle,
  diffIsoDays,
  indexEventsByDate,
  shiftIsoDate,
} from "./calendarUtils";
import {
  END_HOUR,
  ROW_HEIGHT,
  START_HOUR,
  computeWeekHourBounds,
  layoutWeekDayEvents,
  resolveDayTimedSlices,
  snapQuarterMinutes,
} from "./calendarWeekHelpers";

function makeEvent(overrides: Partial<CalendarEvent> & { id: string; date: string }): CalendarEvent {
  return {
    title: "Study Event",
    category: "course",
    color: "blue",
    status: "confirmed",
    ...overrides,
  };
}

function dayOfWeekFromIso(iso: string): number {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d).getDay();
}

describe("calendarUtils", () => {
  describe("buildMonthGrid fixed 6-row invariant", () => {
    it("always returns 42 cells (showWeekends=true) and 30 cells (showWeekends=false) for all 12 months of 2026 and 2028", () => {
      const years = [2026, 2028];
      const starts: Array<0 | 1> = [0, 1];

      for (const year of years) {
        const febDays = year === 2028 ? 29 : 28;
        for (let monthIndex = 0; monthIndex < 12; monthIndex += 1) {
          const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();
          for (const weekStartsOn of starts) {
            const full = buildMonthGrid(year, monthIndex, weekStartsOn, true);
            expect(full.headers).toHaveLength(7);
            expect(full.headers[0]).toBe(weekStartsOn === 1 ? "Mon" : "Sun");
            expect(full.cells).toHaveLength(42);
            expect(full.cells.filter((c) => c.inCurrentMonth)).toHaveLength(daysInMonth);
            if (monthIndex === 1) {
              const febLastIso = `${year}-02-${String(febDays).padStart(2, "0")}`;
              expect(full.cells.some((c) => c.iso === febLastIso && c.inCurrentMonth)).toBe(true);
            }
            for (let i = 1; i < full.cells.length; i += 1) {
              expect(diffIsoDays(full.cells[i - 1].iso, full.cells[i].iso)).toBe(1);
            }

            const weekdays = buildMonthGrid(year, monthIndex, weekStartsOn, false);
            expect(weekdays.headers).toEqual(["Mon", "Tue", "Wed", "Thu", "Fri"]);
            expect(weekdays.cells).toHaveLength(30);
            for (const cell of weekdays.cells) {
              const dow = dayOfWeekFromIso(cell.iso);
              expect(dow).not.toBe(0);
              expect(dow).not.toBe(6);
            }
            for (let i = 1; i < weekdays.cells.length; i += 1) {
              expect(weekdays.cells[i].iso > weekdays.cells[i - 1].iso).toBe(true);
            }
          }
        }
      }
    });
  });

  describe("shiftIsoDate and diffIsoDays", () => {
    it("shifts dates across month, leap-year, and year boundaries", () => {
      expect(shiftIsoDate("2026-02-28", 1)).toBe("2026-03-01");
      expect(shiftIsoDate("2028-02-28", 1)).toBe("2028-02-29");
      expect(shiftIsoDate("2028-02-29", 1)).toBe("2028-03-01");
      expect(shiftIsoDate("2026-12-31", 1)).toBe("2027-01-01");
      expect(shiftIsoDate("2027-01-01", -1)).toBe("2026-12-31");
      expect(shiftIsoDate("2026-06-15", 0)).toBe("2026-06-15");
      expect(shiftIsoDate("bad-date", 5)).toBe("bad-date");
    });

    it("computes UTC day deltas accurately across leap years and DST dates", () => {
      expect(diffIsoDays("2026-05-10", "2026-05-10")).toBe(0);
      expect(diffIsoDays("2026-02-01", "2026-03-01")).toBe(28);
      expect(diffIsoDays("2028-02-01", "2028-03-01")).toBe(29);
      expect(diffIsoDays("2026-03-01", "2026-02-01")).toBe(-28);
      expect(diffIsoDays("2026-03-07", "2026-03-09")).toBe(2);
      expect(diffIsoDays("2026-10-31", "2026-11-02")).toBe(2);
      expect(diffIsoDays("invalid", "2026-01-01")).toBe(0);
    });
  });

  describe("indexEventsByDate", () => {
    it("indexes single-day and multi-day events and sorts timed before all-day", () => {
      const multi = makeEvent({ id: "m1", title: "Hackathon", date: "2026-12-18", endDate: "2026-12-20", startTime: "09:00" });
      const late = makeEvent({ id: "e2", title: "Dinner", date: "2026-12-19", startTime: "18:30" });
      const allDayB = makeEvent({ id: "a2", title: "Poster Day", date: "2026-12-19" });
      const allDayA = makeEvent({ id: "a1", title: "Check-in", date: "2026-12-19" });
      const backwards = makeEvent({ id: "b1", title: "Reversed", date: "2026-12-20", endDate: "2026-12-18", startTime: "08:00" });

      const index = indexEventsByDate([late, allDayB, multi, allDayA, backwards]);
      expect(index.get("2026-12-18")?.map((e) => e.id)).toEqual(["m1"]);
      expect(index.get("2026-12-19")?.map((e) => e.id)).toEqual(["m1", "e2", "a1", "a2"]);
      expect(index.get("2026-12-20")?.map((e) => e.id)).toEqual(["b1", "m1"]);
    });

    it("caps multi-day expansion at 366 steps past the start date", () => {
      const longEv = makeEvent({ id: "long", title: "Long", date: "2026-01-01", endDate: "2028-01-01" });
      const index = indexEventsByDate([longEv]);
      expect(index.size).toBe(367);
    });
  });

  describe("compactEventTitle", () => {
    it("strips markdown, preserves short titles, removes later connectors, and trims trailing punctuation", () => {
      expect(compactEventTitle("`CS101` **Lab**")).toBe("CS101 Lab");
      expect(compactEventTitle("Intro to Linear Algebra")).toBe("Intro to Linear Algebra");
      expect(compactEventTitle("Of the Campus Debate Finals & Mixer")).toBe("Of Campus Debate Finals");
      expect(compactEventTitle("Workshop for New Students, &")).toBe("Workshop New Students");
      expect(compactEventTitle("   ")).toBe("");
    });
  });
});

describe("calendarWeekHelpers", () => {
  describe("snapQuarterMinutes", () => {
    it("snaps click positions to 15-minute increments and respects bounds", () => {
      expect(snapQuarterMinutes(0, 0)).toBe(START_HOUR * 60);
      expect(snapQuarterMinutes(ROW_HEIGHT * 1.24, 0)).toBe(START_HOUR * 60 + 75);
      expect(snapQuarterMinutes(-200, 0)).toBe(START_HOUR * 60);
      expect(snapQuarterMinutes(ROW_HEIGHT * 20, 0)).toBe(END_HOUR * 60 - 15);
      expect(snapQuarterMinutes(ROW_HEIGHT * 20, 0, START_HOUR, END_HOUR, true)).toBe(END_HOUR * 60);
      expect(snapQuarterMinutes(ROW_HEIGHT * 0.5, 10, 9, 17)).toBe(9 * 60 + 15);
    });
  });

  describe("computeWeekHourBounds and resolveDayTimedSlices", () => {
    it("expands hour bounds around early and late timed events", () => {
      const defaults = computeWeekHourBounds([makeEvent({ id: "d", date: "2026-12-19" })]);
      expect(defaults.startHour).toBe(START_HOUR);
      expect(defaults.endHour).toBe(END_HOUR);
      expect(defaults.hours).toHaveLength(END_HOUR - START_HOUR);

      const expanded = computeWeekHourBounds([
        makeEvent({ id: "early", date: "2026-12-19", startTime: "06:30", endTime: "07:15" }),
        makeEvent({ id: "late", date: "2026-12-19", startTime: "21:00", endTime: "22:30" }),
      ]);
      expect(expanded.startHour).toBe(6);
      expect(expanded.endHour).toBe(23);
    });

    it("slices overnight timed events across start, middle, and end days", () => {
      const overnight = makeEvent({
        id: "on",
        date: "2026-12-18",
        endDate: "2026-12-20",
        startTime: "22:00",
        endTime: "06:00",
      });
      const midnightEnd = makeEvent({
        id: "me",
        date: "2026-12-19",
        endDate: "2026-12-20",
        startTime: "20:00",
        endTime: "00:00",
      });
      expect(resolveDayTimedSlices("2026-12-18", [overnight])[0].slice.endTime).toBe("23:59");
      const mid = resolveDayTimedSlices("2026-12-19", [overnight])[0];
      expect(mid.slice.startTime).toBe("00:00");
      expect(mid.slice.endTime).toBe("23:59");
      expect(mid.isOvernight).toBe(true);
      expect(resolveDayTimedSlices("2026-12-20", [overnight, midnightEnd]).map((s) => s.source.id)).toEqual(["on"]);
    });
  });

  describe("layoutWeekDayEvents", () => {
    it("returns an empty array when given no events", () => {
      expect(layoutWeekDayEvents([])).toEqual([]);
    });

    it("keeps non-overlapping and back-to-back events in single columns", () => {
      const a = makeEvent({ id: "a", date: "2026-12-19", startTime: "09:00", endTime: "10:00" });
      const b = makeEvent({ id: "b", date: "2026-12-19", startTime: "10:00", endTime: "11:00" });
      const layout = layoutWeekDayEvents([b, a]);
      expect(layout).toHaveLength(2);
      expect(layout.map((l) => [l.event.id, l.col, l.cols])).toEqual([
        ["a", 0, 1],
        ["b", 0, 1],
      ]);
      expect(layout[0].top).toBe(ROW_HEIGHT + 2);
      expect(layout[0].height).toBe(ROW_HEIGHT - 4);
    });

    it("assigns side-by-side columns and reuses freed columns within an overlap cluster", () => {
      const longFirst = makeEvent({ id: "long", date: "2026-12-19", startTime: "09:00", endTime: "11:00" });
      const shortSameStart = makeEvent({ id: "short", date: "2026-12-19", startTime: "09:00", endTime: "10:00" });
      const reused = makeEvent({ id: "reused", date: "2026-12-19", startTime: "10:00", endTime: "11:30" });
      const layout = layoutWeekDayEvents([shortSameStart, reused, longFirst]);
      const byId = new Map(layout.map((item) => [item.event.id, item]));
      expect(byId.get("long")).toMatchObject({ col: 0, cols: 2 });
      expect(byId.get("short")).toMatchObject({ col: 1, cols: 2 });
      expect(byId.get("reused")).toMatchObject({ col: 1, cols: 2 });
    });

    it("expands to three columns for mutually overlapping events and enforces minimum height", () => {
      const ev1 = makeEvent({ id: "1", date: "2026-12-19", startTime: "14:00", endTime: "15:00" });
      const ev2 = makeEvent({ id: "2", date: "2026-12-19", startTime: "14:15", endTime: "14:30" });
      const ev3 = makeEvent({ id: "3", date: "2026-12-19", startTime: "14:20", endTime: "15:30" });
      const layout = layoutWeekDayEvents([ev1, ev2, ev3]);
      expect(layout.every((item) => item.cols === 3)).toBe(true);
      expect(new Set(layout.map((item) => item.col))).toEqual(new Set([0, 1, 2]));
      expect(layout.every((item) => item.height >= 26)).toBe(true);
    });
  });
});
