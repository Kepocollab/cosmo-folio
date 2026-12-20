import { parseNumericCell } from "../../lib/csvHelpers";

export type SheetSortDir = "asc" | "desc";
export interface SheetSortState { col: number; dir: SheetSortDir; }
export interface NumericColumnStat { isNumeric: boolean; sum: number; currencySymbol?: string; isPercent?: boolean; }
export interface SheetDisplayRow { originalIndex: number; row: string[]; isTotal: boolean; }

const TOTAL_ROW_RE = /^total\b/i;
const CURRENCY_PREFIX_RE = /^([$€£¥])/;
export const SUM_FORMATTER = new Intl.NumberFormat(undefined, { maximumFractionDigits: 2 });

export const isTotalRow = (row: string[]): boolean => TOTAL_ROW_RE.test((row[0] ?? "").trim());
export const hasTrailingTotalRow = (rows: string[][]): boolean => rows.length > 0 && isTotalRow(rows[rows.length - 1]);

export function formatColumnSum(stat: NumericColumnStat): string {
  const formatted = SUM_FORMATTER.format(stat.sum);
  if (stat.isPercent) return `${formatted}%`;
  return stat.currencySymbol ? `${stat.currencySymbol}${formatted}` : formatted;
}

export function computeNumericColumnStats(columns: string[], rows: string[][]): NumericColumnStat[] {
  return columns.map((_colName, colIdx) => {
    let sum = 0;
    let numericCount = 0;
    let hasText = false;
    let currency: string | null = null;
    let currencyConsistent = true;
    let percentCount = 0;
    rows.forEach((row) => {
      if (isTotalRow(row)) return;
      const cell = (row[colIdx] ?? "").trim();
      if (!cell) return;
      const num = parseNumericCell(cell);
      if (num === null) { hasText = true; return; }
      sum += num;
      numericCount += 1;
      if (cell.endsWith("%")) percentCount += 1;
      const curMatch = CURRENCY_PREFIX_RE.exec(cell);
      if (curMatch) {
        if (currency === null) currency = curMatch[1];
        else if (currency !== curMatch[1]) currencyConsistent = false;
      } else if (currency !== null) currencyConsistent = false;
    });
    const isNumeric = numericCount > 0 && !hasText;
    return {
      isNumeric,
      sum,
      currencySymbol: isNumeric && currency && currencyConsistent && percentCount === 0 ? currency : undefined,
      isPercent: isNumeric && percentCount === numericCount,
    };
  });
}

export function cycleSortState(current: SheetSortState | null, colIdx: number): SheetSortState | null {
  if (!current || current.col !== colIdx) return { col: colIdx, dir: "asc" };
  return current.dir === "asc" ? { col: colIdx, dir: "desc" } : null;
}

export function getSortedDisplayRows(rows: string[][], sort: SheetSortState | null, stats: NumericColumnStat[]): SheetDisplayRow[] {
  const mapped: SheetDisplayRow[] = rows.map((row, originalIndex) => ({ originalIndex, row, isTotal: isTotalRow(row) }));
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
    const aNum = parseNumericCell(aRaw);
    const bNum = parseNumericCell(bRaw);
    const cmp = (isNumericCol || (aNum !== null && bNum !== null)) && aNum !== null && bNum !== null
      ? aNum - bNum
      : aRaw.localeCompare(bRaw, undefined, { numeric: true, sensitivity: "base" });
    return cmp !== 0 ? cmp * factor : a.originalIndex - b.originalIndex;
  });
  return [...regular, ...totals];
}

export function updateSheetCell(rows: string[][], colCount: number, originalRowIdx: number, colIdx: number, nextValue: string): string[][] {
  return rows.map((row, r) => {
    if (r !== originalRowIdx) return row;
    const padded = Array.from({ length: colCount }, (_v, c) => row[c] ?? "");
    padded[colIdx] = nextValue;
    return padded;
  });
}

export function getNextGridCell(
  displayRows: SheetDisplayRow[], displayIdx: number, colIdx: number, colCount: number, key: "Tab" | "Enter", shiftKey: boolean,
): { row: number; col: number } | undefined {
  if (key === "Tab") {
    const flat = displayIdx * colCount + colIdx + (shiftKey ? -1 : 1);
    if (flat < 0 || flat >= displayRows.length * colCount) return undefined;
    return { row: displayRows[Math.floor(flat / colCount)].originalIndex, col: flat % colCount };
  }
  const nextRow = displayRows[displayIdx + 1];
  return nextRow ? { row: nextRow.originalIndex, col: colIdx } : undefined;
}
