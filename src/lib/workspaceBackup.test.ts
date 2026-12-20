import { describe, expect, it } from "vitest";
import { SEED_CALENDAR_PREFS, SEED_EVENTS } from "../data/seedCalendar";
import { SEED_MAIL_ACCOUNTS, SEED_MESSAGES } from "../data/seedMail";
import { SEED_RESOURCES } from "../data/seedResources";
import type { WorkspaceState } from "../types";
import { safeImageDataUrl, sanitizeSvgForDownload, themeAwareSvgUrl } from "./themedSvg";
import {
  isValidWorkspaceState,
  parseFolderPack,
  parseWorkspaceBackup,
  resolveImageExtension,
  serializeFolderPack,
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
  it("round-trips Folio backup envelope payloads and rejects bare WorkspaceState", () => {
    const original = makeState();
    (original as WorkspaceState & { userProfile?: { name: string; email: string } }).userProfile = {
      name: "Alex Chen",
      email: "alex@campus.edu",
    };
    const json = serializeWorkspaceBackup(original);
    const restored = parseWorkspaceBackup(json);
    expect(restored).not.toBeNull();
    expect(restored?.resources.length).toBe(original.resources.length);
    expect(restored?.events.length).toBe(original.events.length);
    expect(parseWorkspaceBackup(JSON.stringify(original))).toBeNull();
  });

  it("rejects malformed JSON, oversized payloads, wrong schema version, and duplicate IDs", () => {
    expect(parseWorkspaceBackup("{not valid json")).toBeNull();
    expect(parseWorkspaceBackup("x".repeat(5_000_001))).toBeNull();
    expect(parseWorkspaceBackup(JSON.stringify({ app: "Folio", state: { version: 2 } }))).toBeNull();
    const dupRes = makeState();
    dupRes.resources.push({ ...dupRes.resources[0] });
    expect(isValidWorkspaceState(dupRes)).toBe(false);
    const badCreated = makeState();
    badCreated.resources[0].createdAt = "not-a-timestamp";
    expect(isValidWorkspaceState(badCreated)).toBe(false);
    const badSameDay = makeState();
    badSameDay.events[0].date = "2026-05-12";
    badSameDay.events[0].endDate = undefined;
    badSameDay.events[0].startTime = "14:00";
    badSameDay.events[0].endTime = "13:00";
    expect(isValidWorkspaceState(badSameDay)).toBe(false);
  });

  it("exports UTF-8 BOM and neutralizes CSV formula injection per RFC 4180", () => {
    const csv = serializeSheetToCsv({
      columns: ["Item", "Notes", "Qty"],
      rows: [
        ["Oats, Rolled", 'Labeled "GF"', "4"],
        ["=SUM(A1:A2)", "Line 1\nLine 2", "-12.5"],
      ],
    });
    expect(csv).toBe('\uFEFFItem,Notes,Qty\r\n"Oats, Rolled","Labeled ""GF""",4\r\n\'=SUM(A1:A2),"Line 1\nLine 2",-12.5');
  });

  it("slugifies accented Unicode filenames safely with fallback", () => {
    expect(slugifyFilename("CS 201: Graphs & Heaps!")).toBe("cs-201-graphs-heaps");
    expect(slugifyFilename("Résumé d'été — Café")).toBe("resume-d-ete-cafe");
    expect(slugifyFilename("   ")).toBe("folio-export");
  });

  it("round-trips folder packs and rejects invalid packs", () => {
    const res = SEED_RESOURCES.slice(0, 2);
    const evts = SEED_EVENTS.slice(0, 2);
    const raw = serializeFolderPack("CS 201 Algorithms", res, evts);
    const parsed = parseFolderPack(raw);
    expect(parsed?.folder).toBe("CS 201 Algorithms");
    expect(parsed?.resources).toHaveLength(2);
    expect(parsed?.events).toHaveLength(2);
    expect(parseFolderPack(JSON.stringify({ app: "Folio", kind: "other", version: 1 }))).toBeNull();
    expect(parseFolderPack("x".repeat(5_000_001))).toBeNull();
  });

  it("deeply rejects invalid nested fields and unsafe image URLs", () => {
    expect(parseWorkspaceBackup(JSON.stringify({ ...makeState(), calendarPrefs: [] }))).toBeNull();
    const badKind = makeState();
    (badKind.resources[0] as unknown as { kind: string }).kind = "exe";
    expect(isValidWorkspaceState(badKind)).toBe(false);
    const badUrl = makeState();
    badUrl.resources[0].imageDataUrl = "javascript:alert(1)";
    expect(isValidWorkspaceState(badUrl)).toBe(false);
    const badPdfPages = makeState();
    (badPdfPages.resources[0] as unknown as { pdfPageCount: number }).pdfPageCount = 0;
    expect(isValidWorkspaceState(badPdfPages)).toBe(false);
    const badEventLinks = makeState();
    (badEventLinks.events[0] as unknown as { linkedResourceIds: string }).linkedResourceIds = "r1";
    expect(isValidWorkspaceState(badEventLinks)).toBe(false);
    const badEventDate = makeState();
    badEventDate.events[0].date = "2026-02-30";
    expect(isValidWorkspaceState(badEventDate)).toBe(false);
    const badThread = makeState();
    const targetMsg = badThread.messages.find((m) => m.thread.length > 0) ?? badThread.messages[0];
    if (targetMsg.thread.length === 0) {
      targetMsg.thread.push({ id: "rep-bad", fromName: "A", fromEmail: "a@oakridge.edu", dateIso: targetMsg.dateIso, body: "Hi" });
    }
    (targetMsg.thread[0] as unknown as { fromEmail?: unknown }).fromEmail = undefined;
    expect(isValidWorkspaceState(badThread)).toBe(false);
  });

  it("infers image download extensions and themes built-in SVGs for Dark mode", () => {
    expect(resolveImageExtension("data:image/jpeg;base64,abc")).toBe("jpg");
    expect(resolveImageExtension("data:image/webp;base64,abc")).toBe("webp");
    expect(resolveImageExtension("data:image/gif;base64,abc")).toBe("gif");
    expect(resolveImageExtension("data:image/png;base64,abc")).toBe("png");
    expect(resolveImageExtension("data:image/png;base64,abc", "image/jpeg")).toBe("jpg");
    expect(safeImageDataUrl("javascript:alert(1)")).toBeUndefined();
    expect(safeImageDataUrl("https://evil.example/a.png")).toBeUndefined();
    const svg = `data:image/svg+xml;utf8,${encodeURIComponent('<svg font-family="system-ui,-apple-system,sans-serif"><rect fill="#F5F5F7"/><text fill="#1D1D1F">Hi</text></svg>')}`;
    expect(themeAwareSvgUrl(svg, false)).toBe(svg);
    const dark = decodeURIComponent((themeAwareSvgUrl(svg, true) ?? "").replace("data:image/svg+xml;utf8,", ""));
    expect(dark).toContain("#000000");
    expect(dark).toContain("#f5f5f7");
  });

  it("accepts overnight events when endDate > date and rejects invalid HH:MM times", () => {
    const valid = makeState();
    valid.events[0].date = "2026-05-12";
    valid.events[0].endDate = "2026-05-13";
    valid.events[0].startTime = "22:00";
    valid.events[0].endTime = "02:30";
    expect(isValidWorkspaceState(valid)).toBe(true);

    const badStart = makeState();
    badStart.events[0].startTime = "25:00";
    expect(isValidWorkspaceState(badStart)).toBe(false);

    const shortStart = makeState();
    shortStart.events[0].startTime = "9:00";
    expect(isValidWorkspaceState(shortStart)).toBe(false);

    const reversedDates = makeState();
    reversedDates.events[0].date = "2026-05-12";
    reversedDates.events[0].endDate = "2026-05-10";
    expect(isValidWorkspaceState(reversedDates)).toBe(false);
  });

  it("strips script tags, inline event handlers, and unsafe hrefs in sanitizeSvgForDownload", () => {
    const dirtySvg =
      '<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"><script>alert(2)</script><a xlink:href="javascript:alert(3)" onclick=\'evil()\'><rect width="10" height="10"/></a></svg>';
    const utf8Url = `data:image/svg+xml;utf8,${encodeURIComponent(dirtySvg)}`;
    const b64Url = `data:image/svg+xml;base64,${btoa(dirtySvg)}`;

    for (const cleaned of [sanitizeSvgForDownload(utf8Url), sanitizeSvgForDownload(b64Url), sanitizeSvgForDownload(dirtySvg)]) {
      expect(cleaned).not.toMatch(/<script/i);
      expect(cleaned).not.toMatch(/onload\s*=/i);
      expect(cleaned).not.toMatch(/onclick\s*=/i);
      expect(cleaned).not.toMatch(/javascript:/i);
      expect(cleaned).toContain("<svg");
      expect(cleaned).toContain('<rect width="10" height="10"/>');
    }
    const wrappedB64 = `data:image/svg+xml;base64, ${btoa(dirtySvg).slice(0, 12)}\n${btoa(dirtySvg).slice(12)} `;
    expect(sanitizeSvgForDownload(wrappedB64)).toContain('<rect width="10" height="10"/>');
  });

  it("enforces strict ISO-8601 timestamps, nested unique IDs, sheet bounds, and Folio envelope app tag", () => {
    expect(parseWorkspaceBackup(JSON.stringify({ state: makeState() }))).toBeNull();
    expect(parseWorkspaceBackup(JSON.stringify({ app: "Other", state: makeState() }))).toBeNull();
    for (const badTs of ["1", "foo 2020", "2026-02-30T10:00:00Z", "2026-05-12", "2026-05-12T10:30:00"]) {
      const s = makeState();
      s.resources[0].createdAt = badTs;
      expect(isValidWorkspaceState(s)).toBe(false);
    }
    const validTs = makeState();
    validTs.resources[0].createdAt = "2026-05-12T10:30:00.123Z";
    validTs.resources[0].updatedAt = "2026-05-12T12:30:00+02:00";
    expect(isValidWorkspaceState(validTs)).toBe(true);
    const microTs = makeState();
    microTs.resources[0].createdAt = "2026-05-12T10:30:00.123456Z";
    microTs.resources[0].updatedAt = "2026-05-12T10:30:00.1Z";
    expect(isValidWorkspaceState(microTs)).toBe(true);
    const nanoTs = makeState();
    nanoTs.resources[0].createdAt = "2026-05-12T10:30:00.1234567Z";
    expect(isValidWorkspaceState(nanoTs)).toBe(false);
    const sampleEv = { title: "Check-in", date: "2026-05-12", category: "course" as const };
    const okSuggested = makeState();
    okSuggested.messages[0].suggestedEvents = Array.from({ length: 25 }, () => ({ ...sampleEv }));
    expect(isValidWorkspaceState(okSuggested)).toBe(true);
    const tooManySuggested = makeState();
    tooManySuggested.messages[0].suggestedEvents = Array.from({ length: 26 }, () => ({ ...sampleEv }));
    expect(isValidWorkspaceState(tooManySuggested)).toBe(false);

    const dupThread = makeState();
    const tm = dupThread.messages.find((m) => m.thread.length > 0) ?? dupThread.messages[0];
    tm.thread = [{ ...tm.thread[0] }, { ...tm.thread[0] }];
    expect(isValidWorkspaceState(dupThread)).toBe(false);

    const dupAtt = makeState();
    const am = dupAtt.messages.find((m) => m.attachments.length > 0) ?? dupAtt.messages[0];
    am.attachments = [{ ...am.attachments[0] }, { ...am.attachments[0] }];
    expect(isValidWorkspaceState(dupAtt)).toBe(false);

    const dupSlide = makeState();
    const sr = dupSlide.resources.find((r) => (r.slides?.length ?? 0) > 0);
    expect(Array.isArray(sr?.slides)).toBe(true);
    if (!sr?.slides) return;
    sr.slides = [sr.slides[0], { ...sr.slides[0] }];
    expect(isValidWorkspaceState(dupSlide)).toBe(false);

    const wideSheet = makeState();
    wideSheet.resources[0].sheet = { columns: ["A", "B"], rows: [["1", "2", "3"]] };
    expect(isValidWorkspaceState(wideSheet)).toBe(false);
    const tooManyCols = makeState();
    tooManyCols.resources[0].sheet = { columns: Array.from({ length: 101 }, (_, i) => `C${i}`), rows: [] };
    expect(isValidWorkspaceState(tooManyCols)).toBe(false);
  });
});
