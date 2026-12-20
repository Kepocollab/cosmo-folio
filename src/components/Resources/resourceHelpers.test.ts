import { afterEach, describe, expect, it, vi } from "vitest";
import { serializeSheetToCsv } from "../../lib/workspaceBackup";
import type { ResourceItem, ResourceKind } from "../../types";
import {
  MAX_RASTER_IMPORT_BYTES,
  classifySection,
  collectFolders,
  computeSectionCounts,
  filterAndSortResources,
  formatResourceKindLabel,
  isPdfMastheadLine,
  parseCsvText,
  parseDroppedFileText,
  readDroppedFileAsResource,
} from "./resourceHelpers";

function makeResource(overrides: Partial<ResourceItem> & { id: string }): ResourceItem {
  return {
    title: "Untitled", kind: "note", folder: "General", tags: [], isFavorite: false,
    updatedAt: "2026-12-10T10:00:00.000Z", createdAt: "2026-12-01T10:00:00.000Z",
    excerpt: "Short excerpt", content: "Body content", ...overrides,
  };
}

function parseOrThrow(name: string, mime: string, text: string, folder?: string) {
  const result = parseDroppedFileText(name, mime, text, folder);
  if (!result) throw new Error(`Expected resource for ${name}`);
  return result;
}

describe("resourceHelpers", () => {
  describe("classifySection and formatResourceKindLabel", () => {
    it("maps every ResourceKind to its section id", () => {
      const expected: Record<ResourceKind, string> = {
        note: "notes",
        pdf: "docs",
        slides: "slides",
        spreadsheet: "spreadsheets",
        image: "images",
      };
      for (const [kind, section] of Object.entries(expected) as Array<[ResourceKind, string]>) {
        expect(classifySection(makeResource({ id: `r-${kind}`, kind }))).toBe(section);
      }
    });

    it("formats display labels for every ResourceKind", () => {
      expect(formatResourceKindLabel("note")).toBe("Note");
      expect(formatResourceKindLabel("pdf")).toBe("PDF");
      expect(formatResourceKindLabel("slides")).toBe("Slides");
      expect(formatResourceKindLabel("spreadsheet")).toBe("Spreadsheet");
      expect(formatResourceKindLabel("image")).toBe("Image");
    });
  });

  describe("collectFolders", () => {
    it("trims, deduplicates, omits blanks, and sorts case-insensitively", () => {
      const items = [
        makeResource({ id: "1", folder: "  physics " }),
        makeResource({ id: "2", folder: "Campus" }),
        makeResource({ id: "3", folder: "   " }),
        makeResource({ id: "4", folder: "" }),
        makeResource({ id: "5", folder: "physics" }),
        makeResource({ id: "6", folder: "algorithms" }),
      ];
      expect(collectFolders(items)).toEqual(["algorithms", "Campus", "physics"]);
    });

    it("returns an empty array for an empty resource list", () => {
      expect(collectFolders([])).toEqual([]);
    });
  });

  describe("computeSectionCounts", () => {
    const fixtures = [
      makeResource({ id: "1", title: "Lab Notes", kind: "note", folder: "Physics", tags: ["optics"], isFavorite: true }),
      makeResource({ id: "2", title: "Course Syllabus", kind: "pdf", folder: "Physics", excerpt: "Grading rubric" }),
      makeResource({ id: "3", title: "Demo Deck", kind: "slides", folder: "Club", isFavorite: true }),
      makeResource({ id: "4", title: "Budget Sheet", kind: "spreadsheet", folder: "Club", content: "venue fees" }),
      makeResource({ id: "5", title: "Campus Map", kind: "image", folder: "Campus", tags: ["wayfinding"] }),
    ];

    it("counts all sections with no active filters", () => {
      expect(computeSectionCounts(fixtures, "all", "", false)).toEqual({
        all: 5, notes: 1, docs: 1, slides: 1, spreadsheets: 1, images: 1,
      });
    });

    it("respects folderFilter, searchQuery, and favoritesOnly", () => {
      expect(computeSectionCounts(fixtures, "Physics", "", false)).toEqual({
        all: 2, notes: 1, docs: 1, slides: 0, spreadsheets: 0, images: 0,
      });
      expect(computeSectionCounts(fixtures, "", "  SPREADSHEET ", false)).toEqual({
        all: 1, notes: 0, docs: 0, slides: 0, spreadsheets: 1, images: 0,
      });
      expect(computeSectionCounts(fixtures, "all", "", true)).toEqual({
        all: 2, notes: 1, docs: 0, slides: 1, spreadsheets: 0, images: 0,
      });
    });
  });

  describe("filterAndSortResources", () => {
    const fixtures = [
      makeResource({ id: "a", title: "zeta Guide", kind: "image", folder: "Campus", tags: ["diagram"], updatedAt: "2026-12-18T12:00:00.000Z" }),
      makeResource({ id: "b", title: "Alpha Notes", kind: "note", folder: "Physics", tags: ["exam"], isFavorite: true, updatedAt: "2026-12-12T12:00:00.000Z" }),
      makeResource({ id: "c", title: "beta Slides", kind: "slides", folder: "Campus", excerpt: "Pitch deck overview", isFavorite: true, updatedAt: "2026-12-18T12:00:00.000Z" }),
      makeResource({ id: "d", title: "Delta PDF", kind: "pdf", folder: "Physics", content: "thermodynamics formulas", updatedAt: "invalid-date" }),
      makeResource({ id: "e", title: "Gamma Sheet", kind: "spreadsheet", folder: "Club", isFavorite: true, updatedAt: "2026-12-15T12:00:00.000Z" }),
    ];

    it("filters by section, folder, search query, and favoritesOnly", () => {
      expect(filterAndSortResources(fixtures, "docs", "all", "", "name", false).map((r) => r.id)).toEqual(["d"]);
      expect(filterAndSortResources(fixtures, "all", "Campus", "", "name", false).map((r) => r.id)).toEqual(["c", "a"]);
      expect(filterAndSortResources(fixtures, "all", "", "  thermodynamics ", "recent", false).map((r) => r.id)).toEqual(["d"]);
      expect(filterAndSortResources(fixtures, "all", "", "pitch", "recent", true).map((r) => r.id)).toEqual(["c"]);
      expect(filterAndSortResources(fixtures, "all", "all", "nonexistent", "recent", false)).toEqual([]);
      expect(filterAndSortResources(fixtures, "all", "all", "", "name", true).map((r) => r.id)).toEqual(["b", "c", "e"]);
    });

    it("sorts by recent with alphabetical tie-breaks and invalid dates last", () => {
      const snapshot = fixtures.map((r) => r.id);
      const sorted = filterAndSortResources(fixtures, "all", "all", "", "recent", false);
      expect(sorted.map((r) => r.id)).toEqual(["c", "a", "e", "b", "d"]);
      expect(fixtures.map((r) => r.id)).toEqual(snapshot);
    });

    it("sorts by name case-insensitively", () => {
      const sorted = filterAndSortResources(fixtures, "all", "all", "", "name", false);
      expect(sorted.map((r) => r.id)).toEqual(["b", "c", "d", "e", "a"]);
    });

    it("sorts by kind section order with alphabetical tie-breaks", () => {
      const extraNote = makeResource({ id: "f", title: "aardvark note", kind: "note" });
      const sorted = filterAndSortResources([...fixtures, extraNote], "all", "all", "", "kind", false);
      expect(sorted.map((r) => r.id)).toEqual(["f", "b", "d", "c", "e", "a"]);
    });
  });

  describe("parseDroppedFileText & readDroppedFileAsResource", () => {
    afterEach(() => { vi.unstubAllGlobals(); });

    it("parses markdown notes with cleaned titles, tags, CRLF normalization, and stripped excerpt", () => {
      const md = "# Heading\r\n---\r\n```ts\r\n- **Bold** [guide](https://example.org) `code` note\r\n";
      const result = parseOrThrow("study-guide_v2.md", "", md, "  CS 201 ");
      expect(result.title).toBe("study guide v2");
      expect(result.kind).toBe("note");
      expect(result.folder).toBe("CS 201");
      expect(result.tags).toEqual(["imported", "markdown"]);
      expect(result.mimeType).toBe("text/markdown");
      expect(result.isFavorite).toBe(false);
      expect(result.content).not.toContain("\r");
      expect(result.excerpt).toBe("Bold guide code note");
    });

    it("parses plain text files, truncating long excerpts and falling back to default folder", () => {
      const longLine = "A".repeat(160);
      const result = parseOrThrow("notes.txt", "text/plain", longLine, "   ");
      expect(result.kind).toBe("note");
      expect(result.folder).toBe("Imported");
      expect(result.tags).toEqual(["imported"]);
      expect(result.mimeType).toBe("text/plain");
      expect(result.excerpt.length).toBeLessThanOrEqual(140);
      expect(result.excerpt.endsWith("…")).toBe(true);

      const empty = parseOrThrow("blank.txt", "", "   ");
      expect(empty.content).toBe("# blank");
      expect(empty.excerpt).toBe("blank");
    });

    it("parses quote-aware CSV files including commas, escaped quotes, BOM, ragged rows, and multiline round-trips", () => {
      const csv = [
        '\uFEFFName, Location, Notes, ',
        '"Rivera, Alex", "Hall ""B"", North", Active',
        '"Chen, Maya", Lab 3',
      ].join("\r\n");
      const result = parseOrThrow("club-roster.csv", "", csv, "Club");
      expect(result.kind).toBe("spreadsheet");
      expect(result.tags).toEqual(["imported", "csv"]);
      expect(result.mimeType).toBe("text/csv");
      expect(result.excerpt).toBe("2 rows · Name, Location, Notes");
      expect(result.sheet).toEqual({
        columns: ["Name", "Location", "Notes", "Column 4"],
        rows: [
          ["Rivera, Alex", 'Hall "B", North', "Active", ""],
          ["Chen, Maya", "Lab 3", "", ""],
        ],
      });

      const multilineSheet = {
        columns: ["Item", "Notes", "Qty"],
        rows: [
          ["Oats, Rolled", 'Labeled "GF"', "4"],
          ["Rice", "Line 1\nLine 2\n\nLine 4", ""],
        ],
      };
      expect(parseCsvText(serializeSheetToCsv(multilineSheet))).toEqual(multilineSheet);
    });

    it("handles empty CSV files and singular row labels", () => {
      const emptyCsv = parseOrThrow("empty.csv", "text/csv", "  \n  ");
      expect(emptyCsv.sheet).toEqual({ columns: ["Column 1"], rows: [] });
      expect(emptyCsv.excerpt).toBe("0 rows · Column 1");

      const singleRow = parseOrThrow("one.csv", "", "Item,Count\nBooks,3");
      expect(singleRow.excerpt).toBe("1 row · Item, Count");
    });

    it("parses valid SVGs and rejects malformed SVG data URIs or unsupported/oversized raster images", async () => {
      const rawSvg = '<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"></svg>';
      const expectedSanitized = '<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"/>';
      const encoded = parseOrThrow("flow-chart.svg", "", `  ${rawSvg}  `);
      expect(encoded.kind).toBe("image");
      expect(encoded.title).toBe("flow chart");
      expect(encoded.tags).toEqual(["imported", "svg"]);
      expect(encoded.mimeType).toBe("image/svg+xml");
      expect(encoded.excerpt).toBe("Imported SVG diagram.");
      expect(encoded.imageDataUrl).toBe(`data:image/svg+xml;utf8,${encodeURIComponent(expectedSanitized)}`);

      const dirtySvg = '<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"><script>alert(2)</script><rect width="10" height="10"/></svg>';
      const cleaned = parseOrThrow("dirty.svg", "image/svg+xml", dirtySvg);
      expect(cleaned.content).not.toMatch(/script|onload/i);
      expect(cleaned.imageDataUrl).not.toMatch(/script|onload/i);

      const alreadyDataUri = `data:image/svg+xml;utf8,${encodeURIComponent(expectedSanitized)}`;
      expect(parseOrThrow("icon.svg", "image/svg+xml", alreadyDataUri).imageDataUrl).toBe(alreadyDataUri);
      expect(parseDroppedFileText("bad.svg", "image/svg+xml", "data:image/svg+xml,<svg/>")).toBeNull();
      expect(parseDroppedFileText("bad2.svg", "image/svg+xml", "data:text/html;base64,abc")).toBeNull();
      expect(parseDroppedFileText("empty.svg", "image/svg+xml", "   ")).toBeNull();

      const avif = new File(["avif"], "photo.avif", { type: "image/avif" });
      const bmp = new File(["bmp"], "scan.bmp", { type: "image/bmp" });
      const tooBigPng = new File([new Uint8Array(MAX_RASTER_IMPORT_BYTES + 1)], "huge.png", { type: "image/png" });
      expect(await readDroppedFileAsResource(avif, "Inbox")).toBeNull();
      expect(await readDroppedFileAsResource(bmp, "Inbox")).toBeNull();
      expect(await readDroppedFileAsResource(tooBigPng, "Inbox")).toBeNull();

      let nextResult = "data:application/octet-stream;base64,AA==";
      class StubFileReader {
        result: string | null = null;
        onload: (() => void) | null = null;
        onerror: (() => void) | null = null;
        readAsDataURL(): void { this.result = nextResult; this.onload?.(); }
      }
      vi.stubGlobal("FileReader", StubFileReader);
      const png = new File(["png"], "diagram.png", { type: "image/png" });
      expect(await readDroppedFileAsResource(png, "Inbox")).toBeNull();
      nextResult = "data:image/png;base64,iVBOR";
      const okPng = await readDroppedFileAsResource(png, "Inbox");
      expect(okPng?.imageDataUrl).toBe("data:image/png;base64,iVBOR");
    });
  });

  describe("isPdfMastheadLine", () => {
    it("accepts real uppercase academic headers and rejects digits, rules, markdown syntax, and prose", () => {
      expect(isPdfMastheadLine("CS 201 MIDTERM SCOPE")).toBe(true);
      expect(isPdfMastheadLine("OAKRIDGE MUTUAL AID — VOLUNTEER HANDBOOK")).toBe(true);
      expect(isPdfMastheadLine("2026-05-12")).toBe(false);
      expect(isPdfMastheadLine("123456")).toBe(false);
      expect(isPdfMastheadLine("------")).toBe(false);
      expect(isPdfMastheadLine("# HEADING")).toBe(false);
      expect(isPdfMastheadLine("Short")).toBe(false);
      expect(isPdfMastheadLine("Midterm Guide")).toBe(false);
    });
  });
});
