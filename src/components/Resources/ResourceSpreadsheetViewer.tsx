import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowUpDown, Check, ChevronUp, Download, Plus, Trash2 } from "lucide-react";
import { downloadBlobFile, serializeSheetToCsv, slugifyFilename } from "../../lib/workspaceBackup";
import type { SpreadsheetData } from "../../types";
import {
  computeNumericColumnStats,
  cycleSortState,
  getNextGridCell,
  getSortedDisplayRows,
  SUM_FORMATTER,
  updateSheetCell,
  type SheetSortState,
} from "./spreadsheetHelpers";

export interface ResourceSpreadsheetViewerProps {
  title?: string;
  sheet: SpreadsheetData;
  onChange: (nextSheet: SpreadsheetData) => void;
}

interface EditingCell {
  row: number;
  col: number;
  value: string;
}

export function ResourceSpreadsheetViewer({ title, sheet, onChange }: ResourceSpreadsheetViewerProps) {
  const [editing, setEditing] = useState<EditingCell | null>(null);
  const [sort, setSort] = useState<SheetSortState | null>(null);
  const [exported, setExported] = useState(false);

  const inputRef = useRef<HTMLInputElement | null>(null);
  const cancelCommitRef = useRef(false);
  const exportTimerRef = useRef<number | null>(null);

  const columns = useMemo(() => (sheet.columns.length > 0 ? sheet.columns : ["Item", "Value", "Notes"]), [sheet.columns]);
  const rows = sheet.rows;
  const effectiveSort = sort && sort.col < columns.length ? sort : null;

  useEffect(() => {
    if (!editing) return;
    inputRef.current?.focus();
    inputRef.current?.select();
  }, [editing?.row, editing?.col]);

  useEffect(() => () => { if (exportTimerRef.current !== null) window.clearTimeout(exportTimerRef.current); }, []);

  const numericColumnStats = useMemo(() => computeNumericColumnStats(columns, rows), [columns, rows]);
  const displayRows = useMemo(
    () => getSortedDisplayRows(rows, effectiveSort, numericColumnStats),
    [rows, effectiveSort, numericColumnStats],
  );
  const hasAnySum = numericColumnStats.some((stat) => stat.isNumeric);

  const commitEdit = (
    originalRowIdx: number,
    colIdx: number,
    nextValue: string,
    nextCell?: { row: number; col: number },
  ) => {
    if (cancelCommitRef.current) {
      cancelCommitRef.current = false;
      setEditing(null);
      return;
    }
    const current = rows[originalRowIdx]?.[colIdx] ?? "";
    const nextRows =
      nextValue === current ? rows : updateSheetCell(rows, columns.length, originalRowIdx, colIdx, nextValue);
    if (nextValue !== current) onChange({ columns, rows: nextRows });
    if (nextCell && nextRows[nextCell.row]) {
      setEditing({ row: nextCell.row, col: nextCell.col, value: nextRows[nextCell.row]?.[nextCell.col] ?? "" });
    } else {
      setEditing(null);
    }
  };

  const handleAddRow = () => {
    const nextRows = [...rows, Array.from({ length: columns.length }, () => "")];
    onChange({ columns, rows: nextRows });
    setEditing({ row: nextRows.length - 1, col: 0, value: "" });
  };

  const handleDeleteRow = (originalRowIdx: number) => {
    setEditing(null);
    onChange({ columns, rows: rows.filter((_r, idx) => idx !== originalRowIdx) });
  };

  const handleExportCsv = () => {
    downloadBlobFile(
      `${slugifyFilename(title ?? "folio-sheet", "sheet")}.csv`,
      serializeSheetToCsv({ columns, rows }),
      "text/csv;charset=utf-8",
    );
    setExported(true);
    if (exportTimerRef.current !== null) window.clearTimeout(exportTimerRef.current);
    exportTimerRef.current = window.setTimeout(() => {
      exportTimerRef.current = null;
      setExported(false);
    }, 1600);
  };

  return (
    <div className="mx-auto w-full max-w-5xl overflow-hidden rounded-2xl border border-[var(--line)] bg-[var(--surface)] shadow-[var(--shadow-card)]">
      <div className="overflow-x-auto overscroll-contain">
        <table className="w-full min-w-[560px] border-collapse text-left text-[13.5px]">
          <thead>
            <tr className="border-b border-[var(--line)] bg-[var(--surface-alt)]">
              <th scope="col" className="w-11 border-r border-[var(--line)] px-3 py-2.5 text-center text-[11.5px] font-medium tabular-nums text-[var(--muted)]">
                #
              </th>
              {columns.map((col, colIdx) => {
                const isNum = numericColumnStats[colIdx]?.isNumeric ?? false;
                const isSorted = effectiveSort?.col === colIdx;
                const ariaSort = isSorted ? (effectiveSort.dir === "asc" ? "ascending" : "descending") : "none";
                return (
                  <th key={`${col}-${colIdx}`} scope="col" aria-sort={ariaSort} className="group/th border-r border-[var(--line)] p-0 last:border-r-0">
                    <button
                      type="button"
                      onClick={() => setSort((prev) => cycleSortState(prev, colIdx))}
                      className={`js-press flex min-h-[28px] w-full cursor-pointer items-center gap-1.5 px-3.5 py-2.5 text-[12px] font-semibold tracking-[-0.005em] transition-colors hover:bg-[var(--surface-hover)]/65 focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--focus-ring-edge)] ${
                        isNum ? "justify-end text-right" : "justify-start text-left"
                      } ${isSorted ? "text-[var(--fg)]" : "text-[var(--muted)] hover:text-[var(--fg)]"}`}
                    >
                      <span className="truncate">{col}</span>
                      {isSorted ? (
                        <ChevronUp
                          aria-hidden="true"
                          data-open={effectiveSort.dir === "desc" ? "true" : "false"}
                          className="js-chevron h-3.5 w-3.5 shrink-0 text-[var(--fg)]"
                          strokeWidth={2}
                        />
                      ) : (
                        <ArrowUpDown aria-hidden="true" className="h-3 w-3 shrink-0 opacity-45 transition-opacity group-hover/th:opacity-80" strokeWidth={1.8} />
                      )}
                    </button>
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--line)]">
            {displayRows.length === 0 ? (
              <tr>
                <td colSpan={columns.length + 1} className="px-4 py-8 text-center text-[13.5px] text-[var(--muted)]">
                  No rows yet.
                </td>
              </tr>
            ) : (
              displayRows.map((entry, displayIdx) => {
                const { originalIndex, row } = entry;
                const isRowEditing = editing?.row === originalIndex;
                return (
                  <tr key={originalIndex} className="group/row transition-colors duration-150 hover:bg-[var(--surface-alt)]/55">
                    <td className="group/cell relative w-12 border-r border-[var(--line)] bg-[var(--surface-alt)]/40 px-2 py-2 text-center text-[12px] tabular-nums text-[var(--muted)]">
                      <span className={`transition-opacity group-hover/cell:opacity-0 group-focus-within/cell:opacity-0 [@media(hover:none)]:group-focus-within/row:opacity-0 ${isRowEditing ? "opacity-0" : ""}`}>
                        {displayIdx + 1}
                      </span>
                      <button
                        type="button"
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => handleDeleteRow(originalIndex)}
                        aria-label={`Delete row ${displayIdx + 1}`}
                        title={`Delete row ${displayIdx + 1}`}
                        className={`js-press pointer-events-none absolute inset-0 m-auto flex h-7 w-7 cursor-pointer items-center justify-center rounded-md text-[var(--muted)] opacity-0 transition-opacity hover:bg-[var(--danger-tint)] hover:text-[var(--danger)] group-hover/cell:pointer-events-auto group-hover/cell:opacity-100 group-focus-within/cell:pointer-events-auto group-focus-within/cell:opacity-100 [@media(hover:none)]:group-focus-within/row:pointer-events-auto [@media(hover:none)]:group-focus-within/row:opacity-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring-edge)] ${isRowEditing ? "pointer-events-auto opacity-100" : ""}`}
                      >
                        <Trash2 className="h-3.5 w-3.5" strokeWidth={1.8} />
                      </button>
                    </td>
                    {columns.map((colName, colIdx) => {
                      const value = row[colIdx] ?? "";
                      const isEditing = isRowEditing && editing.col === colIdx;
                      const isNum = numericColumnStats[colIdx]?.isNumeric ?? false;
                      return (
                        <td
                          key={`${originalIndex}-${colIdx}`}
                          className={`border-r border-[var(--line)] p-0 align-middle last:border-r-0 focus-within:ring-2 focus-within:ring-inset focus-within:ring-[var(--focus-ring-edge)] ${isEditing ? "ring-2 ring-inset ring-[var(--focus-ring-edge)]" : ""}`}
                        >
                          {isEditing ? (
                            <input
                              ref={inputRef}
                              type="text"
                              value={editing.value}
                              aria-label={`${colName}, row ${displayIdx + 1}`}
                              onChange={(e) => setEditing({ row: originalIndex, col: colIdx, value: e.target.value })}
                              onBlur={() => commitEdit(originalIndex, colIdx, editing.value)}
                              onKeyDown={(e) => {
                                if (e.key === "Tab" || e.key === "Enter") {
                                  e.preventDefault();
                                  const next = getNextGridCell(displayRows, displayIdx, colIdx, columns.length, e.key, e.shiftKey);
                                  commitEdit(originalIndex, colIdx, editing.value, next);
                                } else if (e.key === "Escape") {
                                  e.preventDefault();
                                  e.stopPropagation();
                                  cancelCommitRef.current = true;
                                  inputRef.current?.blur();
                                }
                              }}
                              className={`h-10 w-full border-0 bg-[var(--surface-alt)] px-3.5 text-[13.5px] tabular-nums text-[var(--fg)] outline-none focus:outline-none ${isNum ? "text-right" : "text-left"}`}
                            />
                          ) : (
                            <button
                              type="button"
                              onClick={() => setEditing({ row: originalIndex, col: colIdx, value })}
                              aria-label={`Edit ${colName}, row ${displayIdx + 1}`}
                              className={`flex h-10 w-full cursor-text items-center px-3.5 text-[13.5px] tabular-nums text-[var(--fg)] transition-colors duration-150 focus:outline-none focus-visible:bg-[var(--surface-alt)] ${isNum ? "justify-end text-right" : "justify-start text-left"}`}
                            >
                              <span className="truncate">{value || "\u00A0"}</span>
                            </button>
                          )}
                        </td>
                      );
                    })}
                  </tr>
                );
              })
            )}
          </tbody>
          {hasAnySum && rows.length > 0 && (
            <tfoot>
              <tr className="border-t border-[var(--line-strong)] bg-[var(--surface-alt)]">
                <td className="border-r border-[var(--line)] px-3 py-2.5 text-center text-[11.5px] font-semibold text-[var(--muted)]">
                  &Sigma;
                </td>
                {columns.map((_col, colIdx) => {
                  const stat = numericColumnStats[colIdx];
                  const isLabel = colIdx === 0 && !stat.isNumeric;
                  return (
                    <td
                      key={`sum-${colIdx}`}
                      className={`border-r border-[var(--line)] px-3.5 py-2.5 last:border-r-0 ${
                        isLabel
                          ? "text-[12.5px] font-semibold text-[var(--fg)]"
                          : `text-[13px] tabular-nums ${stat.isNumeric ? "text-right font-semibold text-[var(--fg)]" : "text-left text-[var(--muted)]"}`
                      }`}
                    >
                      {isLabel ? "Sum" : stat.isNumeric ? SUM_FORMATTER.format(stat.sum) : "—"}
                    </td>
                  );
                })}
              </tr>
            </tfoot>
          )}
        </table>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--line)] bg-[var(--surface)] px-3.5 py-2.5">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={handleAddRow}
            className="js-btn-ghost js-press inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg px-2.5 text-[13px] font-medium focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring-edge)]"
          >
            <Plus className="h-3.5 w-3.5" strokeWidth={2} />
            <span>Add row</span>
          </button>
          <button
            type="button"
            onClick={handleExportCsv}
            className={`js-btn-ghost js-press inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg px-2.5 text-[13px] font-medium focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring-edge)] ${exported ? "text-[var(--ok)]" : "text-[var(--muted)] hover:text-[var(--fg)]"}`}
          >
            {exported ? (
              <>
                <Check className="js-copy-pop h-3.5 w-3.5 text-[var(--ok)]" strokeWidth={2.2} />
                <span>Exported</span>
              </>
            ) : (
              <>
                <Download className="h-3.5 w-3.5" strokeWidth={1.85} />
                <span>Export CSV</span>
              </>
            )}
          </button>
        </div>
        <span className="tabular-nums text-[12px] text-[var(--muted)]">
          {rows.length} {rows.length === 1 ? "row" : "rows"}
        </span>
      </div>
    </div>
  );
}
