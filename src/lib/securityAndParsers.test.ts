import { describe, expect, it } from "vitest";
import type { CalendarEvent } from "../types";
import { neutralizeCsvFormula, parseCsvText, parseNumericCell } from "./csvHelpers";
import { parseEmlToMailMessage } from "./emlParser";
import { inspectPdfBuffer } from "./pdfBlobStore";
import { computeConflictIdsByDate, findEventConflicts } from "./scheduleConflicts";
import { sanitizeSvgForDownload } from "./themedSvg";

describe("themedSvg allowlist hardening", () => {
  it("strips animate, set, use, foreignObject, style, and entity-encoded javascript URLs", () => {
    const attack = [
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10">',
      "<style>.evil{background:url(https://evil.example/x)}</style>",
      '<foreignObject width="10" height="10"><div onclick="alert(1)">x</div></foreignObject>',
      '<animate attributeName="href" values="&#x6a;avascript:alert(1)"/>',
      '<set attributeName="onmouseover" to="alert(1)"/>',
      '<use href="https://evil.example/sprite.svg#a"/>',
      '<defs><linearGradient id="grad1"><stop offset="0%" stop-color="#0066cc"/></linearGradient></defs>',
      '<rect width="10" height="10" fill="url(#grad1)" stroke="url(&#x6a;avascript:alert(1))"/>',
      '<circle r="4" fill="url(&amp;#x6a;avascript:alert(2))"/>',
      '<text x="1" y="5">Safe &amp; Clean</text>',
      "</svg>",
    ].join("");

    const out = sanitizeSvgForDownload(attack);
    expect(out).not.toMatch(/<style|<foreignObject|<animate|<set|<use|onclick|onmouseover/i);
    expect(out).not.toMatch(/javascript:/i);
    expect(out).not.toContain("evil.example");
    expect(out).toContain('fill="url(#grad1)"');
    expect(out).toContain("Safe &amp; Clean");
    expect(out).not.toContain("stroke=");
    expect(out).toContain('<circle r="4"/>');
  });
});

describe("csvHelpers", () => {
  it("neutralizes OWASP formula prefixes while keeping pure negative numbers", () => {
    expect(neutralizeCsvFormula("=cmd|' /C calc'!A0")).toBe("'=cmd|' /C calc'!A0");
    expect(neutralizeCsvFormula("+1+2")).toBe("'+1+2");
    expect(neutralizeCsvFormula("-1+2")).toBe("'-1+2");
    expect(neutralizeCsvFormula("@SUM(A1)")).toBe("'@SUM(A1)");
    expect(neutralizeCsvFormula("\t=1")).toBe("'\t=1");
    expect(neutralizeCsvFormula("\r=1")).toBe("'\r=1");
    expect(neutralizeCsvFormula("  =SUM(A1)")).toBe("'  =SUM(A1)");
    expect(neutralizeCsvFormula(" +1+2")).toBe("' +1+2");
    expect(neutralizeCsvFormula("  -12.5")).toBe("  -12.5");
    expect(neutralizeCsvFormula("-12.5")).toBe("-12.5");
    expect(neutralizeCsvFormula("-8")).toBe("-8");
    expect(neutralizeCsvFormula("Plain text")).toBe("Plain text");
  });

  it("auto-detects delimiters, preserves quoted whitespace, handles multiline cells, and returns null when empty", () => {
    expect(parseCsvText("")).toBeNull();
    expect(parseCsvText("   \r\n  ")).toBeNull();

    expect(parseCsvText('Name;Score;Note\n"  Ada  ";"95%";"Line 1\n""Line 2"""')).toEqual({
      columns: ["Name", "Score", "Note"],
      rows: [["  Ada  ", "95%", 'Line 1\n"Line 2"']],
    });

    expect(parseCsvText("Course\tRoom\nCS 201\tHall 204")).toEqual({
      columns: ["Course", "Room"],
      rows: [["CS 201", "Hall 204"]],
    });
  });

  it("parses currency, percent, comma-separated, and signed numeric cells", () => {
    expect(parseNumericCell("$1,234.50")).toBe(1234.5);
    expect(parseNumericCell("92.5%")).toBe(92.5);
    expect(parseNumericCell("14")).toBe(14);
    expect(parseNumericCell("-3.2")).toBe(-3.2);
    expect(parseNumericCell("-$42.00")).toBe(-42);
    expect(parseNumericCell("2026-05-12")).toBeNull();
    expect(parseNumericCell("N/A")).toBeNull();
  });
});

describe("emlParser", () => {
  let seq = 0;
  const createId = (prefix: string) => `${prefix}-${++seq}`;

  it("parses multipart RFC 5322 emails with encoded-words, QP body, CSV and sanitized SVG attachments", () => {
    const rawSvg = '<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script><rect width="5" height="5"/></svg>';
    const eml = [
      "From: Prof. =?UTF-8?Q?Jos=C3=A9?= <jose@campus.edu>",
      "To: Alex Chen <alex@campus.edu>",
      "Subject: =?UTF-8?B?Q1MgMjAxIFJldmlldw==?=",
      "Date: Mon, 21 Dec 2026 09:00:00 GMT",
      'Content-Type: multipart/mixed; boundary="b1"',
      "",
      "--b1",
      'Content-Type: text/plain; charset="utf-8"',
      "Content-Transfer-Encoding: quoted-printable",
      "",
      "Caf=C3=A9 review session tomorrow at 14:00=2E",
      "--b1",
      'Content-Type: text/csv; name="scores.csv"',
      'Content-Disposition: attachment; filename="scores.csv"',
      "",
      "Name,Score\nAda,98",
      "--b1",
      'Content-Type: image/svg+xml; name="map.svg"',
      'Content-Disposition: attachment; filename="map.svg"',
      "",
      rawSvg,
      "--b1--",
      "Ignored epilogue",
    ].join("\r\n");

    const msg = parseEmlToMailMessage(eml, "acc-1", createId);
    expect(msg).not.toBeNull();
    expect(msg?.fromName).toBe("Prof. José");
    expect(msg?.subject).toBe("CS 201 Review");
    expect(msg?.body).toBe("Café review session tomorrow at 14:00.");
    expect(msg?.attachments).toHaveLength(2);
    expect(msg?.attachments[0].sheet).toEqual({ columns: ["Name", "Score"], rows: [["Ada", "98"]] });
    expect(msg?.attachments[1].imageDataUrl).toBeDefined();
    expect(decodeURIComponent(msg?.attachments[1].imageDataUrl ?? "")).not.toMatch(/<script/i);
  });

  it("parses pasted raw email text with inline headers and no blank line", () => {
    const pasted = "Subject: Quick Sync\nFrom: Maya <maya@campus.edu>\nMeet Friday 15:00 in Quad Cafe.";
    const msg = parseEmlToMailMessage(pasted, "acc-1", createId);
    expect(msg?.subject).toBe("Quick Sync");
    expect(msg?.fromName).toBe("Maya");
    expect(msg?.body).toBe("Meet Friday 15:00 in Quad Cafe.");
    expect(parseEmlToMailMessage("   ", "acc-1", createId)).toBeNull();
  });

  it("appends honest non-persistence note for binary PDF attachments", () => {
    const eml = [
      "From: Prof <prof@campus.edu>", "Subject: PDF Attached", 'Content-Type: multipart/mixed; boundary="b"', "",
      "--b", 'Content-Type: text/plain; charset="utf-8"', "", "See attached.",
      "--b", 'Content-Type: application/pdf; name="notes.pdf"', 'Content-Disposition: attachment; filename="notes.pdf"',
      "Content-Transfer-Encoding: base64", "", btoa("%PDF-1.4 dummy"), "--b--",
    ].join("\r\n");
    const msg = parseEmlToMailMessage(eml, "acc-1", createId);
    expect(msg?.attachments[0].previewText).toContain("Binary PDF content is not persisted via .eml import");
  });
});

describe("pdfBlobStore inspectPdfBuffer & scheduleConflicts", () => {
  it("counts /Type /Page excluding /Pages and extracts readable ASCII snippet", () => {
    const fakePdf = "%PDF-1.4\n1 0 obj << /Type /Pages /Count 2 >>\n2 0 obj << /Type /Page >>\n3 0 obj << /Type /Page >>\nBT (CS 201 Midterm Study Guide) Tj ET";
    const bytes = new TextEncoder().encode(fakePdf).buffer;
    const info = inspectPdfBuffer(bytes);
    expect(info.pageCount).toBe(2);
    expect(info.snippet).toContain("CS 201 Midterm Study Guide");
  });

  it("detects overlapping same-day and overnight events while ignoring all-day and adjacent slots", () => {
    const events: CalendarEvent[] = [
      { id: "a", title: "Lecture", date: "2026-05-12", startTime: "09:00", endTime: "10:00", category: "course", color: "blue", status: "confirmed" },
      { id: "b", title: "Adjacent", date: "2026-05-12", startTime: "10:00", endTime: "11:00", category: "course", color: "blue", status: "confirmed" },
      { id: "c", title: "Overlap", date: "2026-05-12", startTime: "09:30", endTime: "10:30", category: "club", color: "amber", status: "confirmed" },
      { id: "d", title: "All Day", date: "2026-05-12", category: "personal", color: "ink", status: "confirmed" },
      { id: "e", title: "Night Watch", date: "2026-05-12", startTime: "22:00", endTime: "01:00", category: "community", color: "green", status: "confirmed" },
    ];

    expect(findEventConflicts({ date: "2026-05-12", startTime: "09:15", endTime: "09:45" }, events, "a").map((e) => e.id)).toEqual(["c"]);
    expect(findEventConflicts({ date: "2026-05-12", startTime: "23:00", endTime: "23:30" }, events).map((e) => e.id)).toEqual(["e"]);
    expect(findEventConflicts({ date: "2026-05-12" }, events)).toEqual([]);

    const byDate = computeConflictIdsByDate(events);
    expect(Array.from(byDate.get("2026-05-12") ?? []).sort()).toEqual(["a", "b", "c"]);

    const spillover: CalendarEvent[] = [
      { id: "ov", title: "Late Shift", date: "2026-05-12", endDate: "2026-05-13", startTime: "22:00", endTime: "01:00", category: "community", color: "green", status: "confirmed" },
      { id: "am", title: "Early Sync", date: "2026-05-13", startTime: "00:30", endTime: "02:00", category: "personal", color: "ink", status: "confirmed" },
    ];
    expect(findEventConflicts({ date: "2026-05-13", startTime: "00:30", endTime: "01:30" }, spillover, "am").map((e) => e.id)).toEqual(["ov"]);
    expect(findEventConflicts({ date: "2026-05-13", startTime: "01:00", endTime: "02:00" }, spillover, "am")).toEqual([]);
    expect(Array.from(computeConflictIdsByDate(spillover).get("2026-05-13") ?? []).sort()).toEqual(["am", "ov"]);

    const nextDayList: CalendarEvent[] = [
      { id: "n1", title: "Late", date: "2026-05-12", startTime: "23:00", endTime: "23:30", category: "personal", color: "ink", status: "confirmed" },
      { id: "n2", title: "Day2 Overlap", date: "2026-05-13", startTime: "01:00", endTime: "02:30", category: "course", color: "blue", status: "confirmed" },
      { id: "n3", title: "Day2 Adjacent", date: "2026-05-13", startTime: "02:00", endTime: "03:00", category: "course", color: "blue", status: "confirmed" },
    ];
    expect(findEventConflicts({ date: "2026-05-12", endDate: "2026-05-13", startTime: "22:00", endTime: "02:00" }, nextDayList).map((e) => e.id)).toEqual(["n1", "n2"]);
    expect(findEventConflicts({ date: "2026-05-12", startTime: "22:00", endTime: "02:00" }, nextDayList).map((e) => e.id)).toEqual(["n1"]);
  });
});
