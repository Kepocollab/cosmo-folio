import { describe, expect, it } from "vitest";
import { SEED_CALENDAR_PREFS, SEED_EVENTS } from "../data/seedCalendar";
import { SEED_MAIL_ACCOUNTS, SEED_MESSAGES } from "../data/seedMail";
import { SEED_RESOURCES } from "../data/seedResources";
import type { WorkspaceState } from "../types";
import {
  parseWorkspaceBackup,
  serializeSheetToCsv,
  serializeWorkspaceBackup,
  slugifyFilename,
} from "./workspaceBackup";

function makeState(): WorkspaceState {
  return {
    version: 1,
    resources: structuredClone(SEED_RESOURCES),
    events: structuredClone(SEED_EVENTS),
    mailAccounts: structuredClone(SEED_MAIL_ACCOUNTS),
    messages: structuredClone(SEED_MESSAGES),
    calendarPrefs: structuredClone(SEED_CALENDAR_PREFS),
  };
}

describe("workspaceBackup", () => {
  it("round-trips a wrapped workspace backup JSON payload", () => {
    const original = makeState();
    const json = serializeWorkspaceBackup(original);
    const restored = parseWorkspaceBackup(json);
    expect(restored).not.toBeNull();
    expect(restored?.resources.length).toBe(original.resources.length);
    expect(restored?.events.length).toBe(original.events.length);
    expect(restored?.messages.length).toBe(original.messages.length);
    expect(restored?.calendarPrefs).toEqual(original.calendarPrefs);
  });

  it("accepts bare WorkspaceState objects", () => {
    const original = makeState();
    const restored = parseWorkspaceBackup(JSON.stringify(original));
    expect(restored?.version).toBe(1);
    expect(restored?.mailAccounts.length).toBe(original.mailAccounts.length);
  });

  it("rejects malformed JSON, wrong schema version, and missing arrays", () => {
    expect(parseWorkspaceBackup("{not valid json")).toBeNull();
    expect(parseWorkspaceBackup(JSON.stringify({ app: "Folio", state: { version: 2 } }))).toBeNull();
    expect(
      parseWorkspaceBackup(
        JSON.stringify({ version: 1, resources: "bad", events: [], mailAccounts: [], messages: [], calendarPrefs: {} }),
      ),
    ).toBeNull();
  });

  it("escapes commas, quotes, and newlines per RFC 4180 in CSV export", () => {
    const csv = serializeSheetToCsv({
      columns: ["Item", "Notes", "Qty"],
      rows: [
        ["Oats, Rolled", 'Labeled "GF"', "4"],
        ["Rice", "Line 1\nLine 2"],
      ],
    });
    expect(csv).toBe('Item,Notes,Qty\r\n"Oats, Rolled","Labeled ""GF""",4\r\nRice,"Line 1\nLine 2",');
  });

  it("slugifies filenames safely with fallback", () => {
    expect(slugifyFilename("CS 201: Graphs & Heaps!")).toBe("cs-201-graphs-heaps");
    expect(slugifyFilename("   ")).toBe("folio-export");
  });
});
