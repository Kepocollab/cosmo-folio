import { describe, expect, it } from "vitest";
import { SEED_CALENDAR_PREFS, SEED_EVENTS } from "../data/seedCalendar";
import { SEED_MAIL_ACCOUNTS, SEED_MESSAGES } from "../data/seedMail";
import { SEED_RESOURCES } from "../data/seedResources";
import type { WorkspaceState } from "../types";
import { safeImageDataUrl, themeAwareSvgUrl } from "./themedSvg";
import {
  parseWorkspaceBackup,
  resolveImageExtension,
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

  it("deeply rejects invalid nested calendarPrefs, resource kinds, and unsafe image URLs", () => {
    const badPrefs = { ...makeState(), calendarPrefs: [] };
    expect(parseWorkspaceBackup(JSON.stringify(badPrefs))).toBeNull();
    const badKind = makeState();
    (badKind.resources[0] as unknown as { kind: string }).kind = "exe";
    expect(parseWorkspaceBackup(JSON.stringify(badKind))).toBeNull();
    const badUrl = makeState();
    badUrl.resources[0].imageDataUrl = "javascript:alert(1)";
    expect(parseWorkspaceBackup(JSON.stringify(badUrl))).toBeNull();
    const badLinkedIds = makeState();
    (badLinkedIds.resources[0] as unknown as { linkedEventIds: string }).linkedEventIds = "evt-1";
    expect(parseWorkspaceBackup(JSON.stringify(badLinkedIds))).toBeNull();
    const badSourceMail = makeState();
    (badSourceMail.resources[0] as unknown as { sourceMailId: number }).sourceMailId = 42;
    expect(parseWorkspaceBackup(JSON.stringify(badSourceMail))).toBeNull();
    const badEventLink = makeState();
    (badEventLink.events[0] as unknown as { linkedResourceId: boolean }).linkedResourceId = true;
    expect(parseWorkspaceBackup(JSON.stringify(badEventLink))).toBeNull();
    const badEventTime = makeState();
    (badEventTime.events[0] as unknown as { startTime: number }).startTime = 900;
    expect(parseWorkspaceBackup(JSON.stringify(badEventTime))).toBeNull();
    const badEventDate = makeState();
    badEventDate.events[0].date = "2026-02-30";
    expect(parseWorkspaceBackup(JSON.stringify(badEventDate))).toBeNull();
    const badSlideBullet = makeState();
    const slideRes = badSlideBullet.resources.find((r) => r.kind === "slides" && r.slides?.length);
    if (slideRes?.slides?.[0]) (slideRes.slides[0].bullets as unknown[]).push(123);
    expect(parseWorkspaceBackup(JSON.stringify(badSlideBullet))).toBeNull();
    const badSheetRow = makeState();
    const sheetRes = badSheetRow.resources.find((r) => r.kind === "spreadsheet" && r.sheet);
    if (sheetRes?.sheet) (sheetRes.sheet.rows as unknown[]).push("not-a-row");
    expect(parseWorkspaceBackup(JSON.stringify(badSheetRow))).toBeNull();
    const badSuggested = makeState();
    (badSuggested.messages[0] as unknown as { suggestedEvent: Record<string, unknown> }).suggestedEvent = { title: 42, date: "2026-05-01", category: "exam" };
    expect(parseWorkspaceBackup(JSON.stringify(badSuggested))).toBeNull();
    const badAttKind = makeState();
    (badAttKind.messages[0].attachments[0] as unknown as { resourceKind: string }).resourceKind = "exe";
    expect(parseWorkspaceBackup(JSON.stringify(badAttKind))).toBeNull();
    const badThread = makeState();
    (badThread.messages[0].thread[0] as unknown as { fromEmail?: unknown }).fromEmail = undefined;
    expect(parseWorkspaceBackup(JSON.stringify(badThread))).toBeNull();
  });

  it("infers image download extensions from MIME type or data URL", () => {
    expect(resolveImageExtension("data:image/jpeg;base64,abc")).toBe("jpg");
    expect(resolveImageExtension("data:image/webp;base64,abc")).toBe("webp");
    expect(resolveImageExtension("data:image/gif;base64,abc")).toBe("gif");
    expect(resolveImageExtension("data:image/png;base64,abc")).toBe("png");
    expect(resolveImageExtension("data:image/png;base64,abc", "image/jpeg")).toBe("jpg");
  });

  it("validates image data URLs and themes built-in SVGs for Dark mode", () => {
    expect(safeImageDataUrl("javascript:alert(1)")).toBeUndefined();
    expect(safeImageDataUrl("https://evil.example/a.png")).toBeUndefined();
    const svg = `data:image/svg+xml;utf8,${encodeURIComponent('<svg font-family="system-ui,-apple-system,sans-serif"><rect fill="#F5F5F7"/><text fill="#1D1D1F">Hi</text></svg>')}`;
    expect(themeAwareSvgUrl(svg, false)).toBe(svg);
    const dark = decodeURIComponent((themeAwareSvgUrl(svg, true) ?? "").replace("data:image/svg+xml;utf8,", ""));
    expect(dark).toContain("#000000");
    expect(dark).toContain("#f5f5f7");
  });
});
