import type { SpreadsheetData } from "../types";

function stripInlineMarkdown(text: string): string {
  return text
    .replace(/!\[([^\]]*)\]\([^)]+\)/g, "$1")
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/\*\*([^*]+)\*\*/g, "$1")
    .replace(/__([^_]+)__/g, "$1")
    .replace(/\*([^*]+)\*/g, "$1")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/\s{2,}/g, " ")
    .trim();
}

const trimExcerpt = (text: string): string =>
  text.length > 140 ? `${text.slice(0, 137).trimEnd()}…` : text;

export function computeExcerpt(content: string, fallback = ""): string {
  let heading = "";
  for (const rawLine of content.replace(/\r\n?/g, "\n").split("\n")) {
    const t = rawLine.trim();
    if (!t || /^[-*_]{3,}$/.test(t) || t.startsWith("```")) continue;
    if (t.startsWith("#")) {
      if (!heading) {
        heading = stripInlineMarkdown(t.replace(/^#+\s*/, "")).replace(/[`#*]+/g, "").trim();
      }
      continue;
    }
    const clean = stripInlineMarkdown(t.replace(/^(?:[-*+]|\d+\.|>)\s+/, ""))
      .replace(/[`*]+/g, "")
      .trim();
    if (clean) return trimExcerpt(clean);
  }
  return heading ? trimExcerpt(heading) : fallback;
}

export function computeSpreadsheetExcerpt(
  sheet: SpreadsheetData | undefined,
  fallback = "",
): string {
  if (!sheet || (sheet.columns.length === 0 && sheet.rows.length === 0)) return fallback;
  const colPreview = sheet.columns.slice(0, 3).join(", ");
  const rowLabel = sheet.rows.length === 1 ? "1 row" : `${sheet.rows.length} rows`;
  return colPreview ? `${rowLabel} · ${colPreview}` : rowLabel;
}
