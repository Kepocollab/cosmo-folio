export type SheetSortDir = "asc" | "desc";

export interface SheetSortState {
  col: number;
  dir: SheetSortDir;
}

export interface NumericColumnStat {
  isNumeric: boolean;
  sum: number;
}

export interface SheetDisplayRow {
  originalIndex: number;
  row: string[];
  isTotal: boolean;
}

const PLAIN_NUMBER_RE = /^-?\d+(?:,\d{3})*(?:\.\d+)?$/;
const TOTAL_ROW_RE = /^total\b/i;

export const SUM_FORMATTER = new Intl.NumberFormat(undefined, {
  maximumFractionDigits: 2,
});

export function parsePlainNumber(raw: string): number | null {
  const trimmed = raw.trim();
  if (!trimmed || !PLAIN_NUMBER_RE.test(trimmed)) return null;
  const parsed = Number(trimmed.replace(/,/g, ""));
  return Number.isFinite(parsed) ? parsed : null;
}

export function isTotalRow(row: string[]): boolean {
  return TOTAL_ROW_RE.test((row[0] ?? "").trim());
}

export function computeNumericColumnStats(
  columns: string[],
  rows: string[][],
): NumericColumnStat[] {
  return columns.map((_colName, colIdx) => {
    let sum = 0;
    let numericCount = 0;
    let hasPercentOrText = false;

    rows.forEach((row) => {
      if (isTotalRow(row)) return;
      const cell = (row[colIdx] ?? "").trim();
      if (!cell) return;
      const num = parsePlainNumber(cell);
      if (num !== null) {
        sum += num;
        numericCount += 1;
      } else {
        hasPercentOrText = true;
      }
    });

    const isNumeric = numericCount > 0 && !hasPercentOrText;
    return { isNumeric, sum };
  });
}

export function cycleSortState(
  current: SheetSortState | null,
  colIdx: number,
): SheetSortState | null {
  if (!current || current.col !== colIdx) return { col: colIdx, dir: "asc" };
  if (current.dir === "asc") return { col: colIdx, dir: "desc" };
  return null;
}

export function getSortedDisplayRows(
  rows: string[][],
  sort: SheetSortState | null,
  stats: NumericColumnStat[],
): SheetDisplayRow[] {
  const mapped: SheetDisplayRow[] = rows.map((row, originalIndex) => ({
    originalIndex,
    row,
    isTotal: isTotalRow(row),
  }));
  if (!sort) return mapped;

  const regular = mapped.filter((entry) => !entry.isTotal);
  const totals = mapped.filter((entry) => entry.isTotal);
  const colIdx = sort.col;
  const isNumericCol = stats[colIdx]?.isNumeric ?? false;
  const factor = sort.dir === "desc" ? -1 : 1;

  regular.sort((a, b) => {
    const aRaw = (a.row[colIdx] ?? "").trim();
    const bRaw = (b.row[colIdx] ?? "").trim();
    if (!aRaw && !bRaw) return a.originalIndex - b.originalIndex;
    if (!aRaw) return 1;
    if (!bRaw) return -1;

    const aNum = parsePlainNumber(aRaw);
    const bNum = parsePlainNumber(bRaw);
    let cmp = 0;
    if ((isNumericCol || (aNum !== null && bNum !== null)) && aNum !== null && bNum !== null) {
      cmp = aNum - bNum;
    } else {
      cmp = aRaw.localeCompare(bRaw, undefined, { numeric: true, sensitivity: "base" });
    }
    if (cmp !== 0) return cmp * factor;
    return a.originalIndex - b.originalIndex;
  });

  return [...regular, ...totals];
}

export function updateSheetCell(
  rows: string[][],
  colCount: number,
  originalRowIdx: number,
  colIdx: number,
  nextValue: string,
): string[][] {
  return rows.map((row, r) => {
    if (r !== originalRowIdx) return row;
    const padded = Array.from({ length: colCount }, (_v, c) => row[c] ?? "");
    padded[colIdx] = nextValue;
    return padded;
  });
}

export function getNextGridCell(
  displayRows: SheetDisplayRow[],
  displayIdx: number,
  colIdx: number,
  colCount: number,
  key: "Tab" | "Enter",
  shiftKey: boolean,
): { row: number; col: number } | undefined {
  if (key === "Tab") {
    const totalCells = displayRows.length * colCount;
    const flat = displayIdx * colCount + colIdx + (shiftKey ? -1 : 1);
    if (flat < 0 || flat >= totalCells) return undefined;
    return {
      row: displayRows[Math.floor(flat / colCount)].originalIndex,
      col: flat % colCount,
    };
  }
  const nextRow = displayRows[displayIdx + 1];
  return nextRow ? { row: nextRow.originalIndex, col: colIdx } : undefined;
}
