import type { SpreadsheetData } from "../types";

const FORMULA_TRIGGER_RE = /^[=+\-@\t\r]/;
const NEGATIVE_NUMBER_RE = /^-\d+(\.\d+)?$/;
const CURRENCY_AND_SPACE_RE = /[$€£¥,\s]/g;
const STRICT_NUMBER_RE = /^-?(?:\d+\.?\d*|\.\d+)$/;

/** Neutralize spreadsheet formula-injection payloads per OWASP CSV guidance. */
export function neutralizeCsvFormula(cell: string): string {
  if (!cell) return cell;
  if (FORMULA_TRIGGER_RE.test(cell) && !NEGATIVE_NUMBER_RE.test(cell)) {
    return `'${cell}`;
  }
  const trimmedStart = cell.trimStart();
  if (trimmedStart !== cell && FORMULA_TRIGGER_RE.test(trimmedStart) && !NEGATIVE_NUMBER_RE.test(trimmedStart)) {
    return `'${cell}`;
  }
  return cell;
}

/** Parse currency, percent, comma-separated, or signed numeric cells; return null otherwise. */
export function parseNumericCell(raw: string): number | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const withoutPercent = trimmed.endsWith("%") ? trimmed.slice(0, -1).trim() : trimmed;
  const cleaned = withoutPercent.replace(CURRENCY_AND_SPACE_RE, "");
  if (!cleaned || !STRICT_NUMBER_RE.test(cleaned)) return null;
  const num = Number(cleaned);
  return Number.isFinite(num) ? num : null;
}

function detectDelimiter(text: string): "," | ";" | "\t" {
  let inQuotes = false;
  let commas = 0;
  let semis = 0;
  let tabs = 0;
  let sawContent = false;
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    if (ch === '"') {
      if (inQuotes && text[i + 1] === '"') {
        i += 1;
        continue;
      }
      inQuotes = !inQuotes;
      sawContent = true;
      continue;
    }
    if (inQuotes) continue;
    if (ch === "\n" || ch === "\r") {
      if (sawContent) break;
      continue;
    }
    if (ch.trim().length > 0) sawContent = true;
    if (ch === ",") commas += 1;
    else if (ch === ";") semis += 1;
    else if (ch === "\t") tabs += 1;
  }
  if (tabs > commas && tabs >= semis) return "\t";
  if (semis > commas && semis > tabs) return ";";
  return ",";
}

/** Parse RFC 4180 CSV/TSV text with auto-detected delimiter (`,`, `;`, `\t`), preserving quoted whitespace. */
export function parseCsvText(text: string): SpreadsheetData | null {
  const stripped = text.replace(/^\uFEFF/, "");
  if (!stripped.trim()) return null;
  const delimiter = detectDelimiter(stripped);
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;
  let fieldWasQuoted = false;
  let sawNonSpaceInField = false;

  const pushField = () => {
    row.push(fieldWasQuoted ? field : field.trim());
    field = "";
    fieldWasQuoted = false;
    sawNonSpaceInField = false;
  };

  const pushRow = () => {
    pushField();
    const isBlank = row.length === 1 && row[0] === "";
    if (!isBlank) rows.push(row);
    row = [];
  };

  for (let i = 0; i < stripped.length; i += 1) {
    const ch = stripped[i];
    if (inQuotes) {
      if (ch === '"') {
        if (stripped[i + 1] === '"') {
          field += '"';
          i += 1;
        } else {
          inQuotes = false;
          while (i + 1 < stripped.length && (stripped[i + 1] === " " || stripped[i + 1] === "\t")) {
            i += 1;
          }
        }
      } else if (ch === "\r") {
        field += "\n";
        if (stripped[i + 1] === "\n") i += 1;
      } else {
        field += ch;
      }
      continue;
    }

    if (ch === '"' && !sawNonSpaceInField) {
      field = "";
      inQuotes = true;
      fieldWasQuoted = true;
      sawNonSpaceInField = true;
      continue;
    }
    if (ch === delimiter) {
      pushField();
      continue;
    }
    if (ch === "\r" || ch === "\n") {
      pushRow();
      if (ch === "\r" && stripped[i + 1] === "\n") i += 1;
      continue;
    }
    if (ch !== " " && ch !== "\t") sawNonSpaceInField = true;
    field += ch;
  }

  if (inQuotes || field.length > 0 || fieldWasQuoted || row.length > 0) {
    pushRow();
  }

  if (rows.length === 0) return null;
  const headerRaw = rows[0];
  const bodyRaw = rows.slice(1);
  const colCount = Math.max(headerRaw.length, ...bodyRaw.map((r) => r.length), 1);
  const columns = Array.from({ length: colCount }, (_v, idx) => {
    const val = (headerRaw[idx] ?? "").trim();
    return val || `Column ${idx + 1}`;
  });
  const dataRows = bodyRaw.map((r) => Array.from({ length: colCount }, (_v, idx) => r[idx] ?? ""));
  return { columns, rows: dataRows };
}
