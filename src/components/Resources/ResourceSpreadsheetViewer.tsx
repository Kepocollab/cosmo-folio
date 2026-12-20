import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowUpDown, Check, ChevronLeft, ChevronRight, ChevronUp, Download, Pencil, Plus, Trash2 } from "lucide-react";
import { downloadBlobFile, serializeSheetToCsv, slugifyFilename } from "../../lib/workspaceBackup";
import type { SpreadsheetData, ToastAction } from "../../types";
import {
  computeNumericColumnStats, cycleSortState, formatColumnSum, getNextGridCell,
  getSortedDisplayRows, hasTrailingTotalRow, updateSheetCell, type SheetSortState,
} from "./spreadsheetHelpers";

export interface ResourceSpreadsheetViewerProps {
  title?: string;
  sheet: SpreadsheetData;
  onChange: (nextSheet: SpreadsheetData) => boolean | void;
  onNotify?: (msg: string, tone?: "neutral" | "accent" | "danger", action?: ToastAction) => void;
}

interface EditingCell { row: number; col: number; value: string; }
interface EditingHeader { col: number; value: string; }

const PAGE_THRESHOLD = 200;
const PAGE_SIZE = 100;

export function ResourceSpreadsheetViewer({ title, sheet, onChange, onNotify }: ResourceSpreadsheetViewerProps) {
  const [editing, setEditing] = useState<EditingCell | null>(null);
  const [editingHeader, setEditingHeader] = useState<EditingHeader | null>(null);
  const [sort, setSort] = useState<SheetSortState | null>(null);
  const [page, setPage] = useState(0);
  const [exported, setExported] = useState(false);

  const inputRef = useRef<HTMLInputElement | null>(null);
  const headerInputRef = useRef<HTMLInputElement | null>(null);
  const cancelCommitRef = useRef(false);
  const cancelHeaderRef = useRef(false);
  const exportTimerRef = useRef<number | null>(null);

  const columns = useMemo(() => (sheet.columns.length > 0 ? sheet.columns : ["Item", "Value", "Notes"]), [sheet.columns]);
  const rows = sheet.rows;
  const effectiveSort = sort && sort.col < columns.length ? sort : null;

  useEffect(() => { if (editing) { inputRef.current?.focus(); inputRef.current?.select(); } }, [editing?.row, editing?.col]);
  useEffect(() => { if (editingHeader) { headerInputRef.current?.focus(); headerInputRef.current?.select(); } }, [editingHeader?.col]);
  useEffect(() => () => { if (exportTimerRef.current !== null) window.clearTimeout(exportTimerRef.current); }, []);

  const numericColumnStats = useMemo(() => computeNumericColumnStats(columns, rows), [columns, rows]);
  const displayRows = useMemo(() => getSortedDisplayRows(rows, effectiveSort, numericColumnStats), [rows, effectiveSort, numericColumnStats]);
  const isPaginated = displayRows.length > PAGE_THRESHOLD;
  const pageCount = isPaginated ? Math.ceil(displayRows.length / PAGE_SIZE) : 1;
  const safePage = Math.min(page, Math.max(0, pageCount - 1));
  const pageStart = isPaginated ? safePage * PAGE_SIZE : 0;
  const pageRows = isPaginated ? displayRows.slice(pageStart, pageStart + PAGE_SIZE) : displayRows;
  const showFooterSum = numericColumnStats.some((s) => s.isNumeric) && rows.length > 0 && !hasTrailingTotalRow(rows);

  const commitEdit = (origRow: number, colIdx: number, nextValue: string, nextCell?: { row: number; col: number }) => {
    if (cancelCommitRef.current) { cancelCommitRef.current = false; setEditing(null); return; }
    const current = rows[origRow]?.[colIdx] ?? "";
    const nextRows = nextValue === current ? rows : updateSheetCell(rows, columns.length, origRow, colIdx, nextValue);
    if (nextValue !== current && onChange({ columns, rows: nextRows }) === false) { setEditing(null); return; }
    setEditing(nextCell && nextRows[nextCell.row] ? { row: nextCell.row, col: nextCell.col, value: nextRows[nextCell.row]?.[nextCell.col] ?? "" } : null);
  };

  const commitHeader = (colIdx: number, raw: string) => {
    if (cancelHeaderRef.current) { cancelHeaderRef.current = false; setEditingHeader(null); return; }
    const trimmed = raw.trim();
    if (trimmed && trimmed !== columns[colIdx]) {
      if (onChange({ columns: columns.map((c, idx) => (idx === colIdx ? trimmed : c)), rows }) === false) { setEditingHeader(null); return; }
    }
    setEditingHeader(null);
  };

  const handleAddRow = () => {
    const nextRows = [...rows, Array.from({ length: columns.length }, () => "")];
    if (onChange({ columns, rows: nextRows }) === false) return;
    if (nextRows.length > PAGE_THRESHOLD) setPage(Math.floor((nextRows.length - 1) / PAGE_SIZE));
    setEditing({ row: nextRows.length - 1, col: 0, value: "" });
  };

  const handleAddColumn = () => {
    const nextCols = [...columns, `Column ${columns.length + 1}`];
    if (onChange({ columns: nextCols, rows: rows.map((r) => [...Array.from({ length: columns.length }, (_v, i) => r[i] ?? ""), ""]) }) === false) return;
    setEditingHeader({ col: nextCols.length - 1, value: nextCols[nextCols.length - 1] });
  };

  const handleDeleteColumn = (colIdx: number) => {
    if (columns.length <= 1) return;
    const prevSheet: SpreadsheetData = { columns: [...columns], rows: rows.map((r) => [...r]) };
    const colName = columns[colIdx] || `Column ${colIdx + 1}`;
    if (onChange({ columns: columns.filter((_c, idx) => idx !== colIdx), rows: rows.map((r) => r.filter((_v, idx) => idx !== colIdx)) }) === false) return;
    setEditing(null); setEditingHeader(null);
    if (effectiveSort?.col === colIdx) setSort(null);
    onNotify?.(`Deleted column "${colName}"`, "neutral", { label: "Undo", onClick: () => { onChange(prevSheet); } });
  };

  const handleDeleteRow = (origRow: number) => {
    const prevSheet: SpreadsheetData = { columns: [...columns], rows: rows.map((r) => [...r]) };
    if (onChange({ columns, rows: rows.filter((_r, idx) => idx !== origRow) }) === false) return;
    setEditing(null);
    onNotify?.("Deleted row", "neutral", { label: "Undo", onClick: () => { onChange(prevSheet); } });
  };

  const handleExportCsv = () => {
    downloadBlobFile(`${slugifyFilename(title ?? "folio-sheet", "sheet")}.csv`, serializeSheetToCsv({ columns, rows }), "text/csv;charset=utf-8");
    setExported(true);
    if (exportTimerRef.current !== null) window.clearTimeout(exportTimerRef.current);
    exportTimerRef.current = window.setTimeout(() => { exportTimerRef.current = null; setExported(false); }, 1600);
  };

  const toolbarBtnCls = "js-btn-ghost js-press inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg px-2.5 text-[13px] font-medium focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring-edge)]";

  return (
    <div className="mx-auto w-full max-w-5xl overflow-hidden rounded-2xl border border-[var(--line)] bg-[var(--surface)] shadow-[var(--shadow-card)]">
      <div className="overflow-x-auto overscroll-contain">
        <table className="w-full min-w-[560px] border-collapse text-left text-[13.5px]">
          <thead>
            <tr className="border-b border-[var(--line)] bg-[var(--surface-alt)]">
              <th scope="col" className="w-12 border-r border-[var(--line)] px-2 py-2.5 text-center text-[11.5px] font-medium tabular-nums text-[var(--muted)]">#</th>
              {columns.map((col, colIdx) => {
                const isNum = numericColumnStats[colIdx]?.isNumeric ?? false;
                const isSorted = effectiveSort?.col === colIdx;
                const isRenaming = editingHeader?.col === colIdx;
                const ariaSort = isSorted ? (effectiveSort.dir === "asc" ? "ascending" : "descending") : "none";
                return (
                  <th key={colIdx} scope="col" aria-sort={ariaSort} className="group/th relative border-r border-[var(--line)] p-0 last:border-r-0">
                    {isRenaming ? (
                      <input
                        ref={headerInputRef}
                        type="text"
                        value={editingHeader.value}
                        aria-label={`Rename column ${col}`}
                        onChange={(e) => setEditingHeader({ col: colIdx, value: e.target.value })}
                        onBlur={() => commitHeader(colIdx, editingHeader.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") { e.preventDefault(); headerInputRef.current?.blur(); }
                          else if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); cancelHeaderRef.current = true; headerInputRef.current?.blur(); }
                        }}
                        className="h-10 w-full border-0 bg-[var(--surface)] px-3 text-[12px] font-semibold text-[var(--fg)] outline-none ring-2 ring-inset ring-[var(--focus-ring-edge)]"
                      />
                    ) : (
                      <div className="flex min-h-[38px] items-center">
                        <button
                          type="button"
                          onClick={() => setSort((prev) => cycleSortState(prev, colIdx))}
                          onDoubleClick={() => setEditingHeader({ col: colIdx, value: col })}
                          className={`js-press flex min-w-0 flex-1 cursor-pointer items-center gap-1.5 px-3 py-2 text-[12px] font-semibold tracking-[-0.005em] transition-colors hover:bg-[var(--surface-hover)]/65 focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--focus-ring-edge)] ${
                            isNum ? "justify-end text-right" : "justify-start text-left"
                          } ${isSorted ? "text-[var(--fg)]" : "text-[var(--muted)] hover:text-[var(--fg)]"}`}
                        >
                          <span className="truncate">{col}</span>
                          {isSorted ? (
                            <ChevronUp aria-hidden="true" data-open={effectiveSort.dir === "desc" ? "true" : "false"} className="js-chevron h-3.5 w-3.5 shrink-0 text-[var(--fg)]" strokeWidth={2} />
                          ) : (
                            <ArrowUpDown aria-hidden="true" className="h-3 w-3 shrink-0 opacity-40 transition-opacity group-hover/th:opacity-80" strokeWidth={1.8} />
                          )}
                        </button>
                        <div className="js-touch-visible flex shrink-0 items-center pr-1 opacity-0 transition-opacity group-hover/th:opacity-100 group-focus-within/th:opacity-100">
                          <button type="button" onClick={() => setEditingHeader({ col: colIdx, value: col })} aria-label={`Rename ${col}`} title={`Rename ${col}`} className="flex h-6 w-6 cursor-pointer items-center justify-center rounded text-[var(--muted)] hover:bg-[var(--surface-hover)] hover:text-[var(--fg)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring-edge)]">
                            <Pencil className="h-3 w-3" strokeWidth={1.8} />
                          </button>
                          {columns.length > 1 && (
                            <button type="button" onClick={() => handleDeleteColumn(colIdx)} aria-label={`Delete column ${col}`} title={`Delete column ${col}`} className="flex h-6 w-6 cursor-pointer items-center justify-center rounded text-[var(--muted)] hover:bg-[var(--danger-tint)] hover:text-[var(--danger)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring-edge)]">
                              <Trash2 className="h-3 w-3" strokeWidth={1.8} />
                            </button>
                          )}
                        </div>
                      </div>
                    )}
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--line)]">
            {pageRows.length === 0 ? (
              <tr><td colSpan={columns.length + 1} className="px-4 py-8 text-center text-[13.5px] text-[var(--muted)]">No rows yet.</td></tr>
            ) : (
              pageRows.map((entry, localIdx) => {
                const displayIdx = pageStart + localIdx;
                const { originalIndex, row } = entry;
                const isRowEditing = editing?.row === originalIndex;
                return (
                  <tr key={originalIndex} className="group/row transition-colors duration-150 hover:bg-[var(--surface-alt)]/55">
                    <td className="group/cell relative w-12 border-r border-[var(--line)] bg-[var(--surface-alt)]/40 px-2 py-2 text-center text-[12px] tabular-nums text-[var(--muted)]">
                      <span className={`transition-opacity group-hover/cell:opacity-0 group-focus-within/cell:opacity-0 [@media(hover:none)]:opacity-0 ${isRowEditing ? "opacity-0" : ""}`}>
                        {displayIdx + 1}
                      </span>
                      <button
                        type="button"
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => handleDeleteRow(originalIndex)}
                        aria-label={`Delete row ${displayIdx + 1}`}
                        title={`Delete row ${displayIdx + 1}`}
                        className={`js-press js-touch-visible pointer-events-none absolute inset-0 m-auto flex h-7 w-7 cursor-pointer items-center justify-center rounded-md text-[var(--muted)] opacity-0 transition-opacity hover:bg-[var(--danger-tint)] hover:text-[var(--danger)] group-hover/cell:pointer-events-auto group-hover/cell:opacity-100 group-focus-within/cell:pointer-events-auto group-focus-within/cell:opacity-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring-edge)] ${isRowEditing ? "pointer-events-auto opacity-100" : ""}`}
                      >
                        <Trash2 className="h-3.5 w-3.5" strokeWidth={1.8} />
                      </button>
                    </td>
                    {columns.map((colName, colIdx) => {
                      const value = row[colIdx] ?? "";
                      const isEditing = isRowEditing && editing.col === colIdx;
                      const isNum = numericColumnStats[colIdx]?.isNumeric ?? false;
                      return (
                        <td key={`${originalIndex}-${colIdx}`} className={`border-r border-[var(--line)] p-0 align-middle last:border-r-0 focus-within:ring-2 focus-within:ring-inset focus-within:ring-[var(--focus-ring-edge)] ${isEditing ? "ring-2 ring-inset ring-[var(--focus-ring-edge)]" : ""}`}>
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
          {showFooterSum && (
            <tfoot>
              <tr className="border-t border-[var(--line-strong)] bg-[var(--surface-alt)]">
                <td className="border-r border-[var(--line)] px-2 py-2.5 text-center text-[11.5px] font-semibold text-[var(--muted)]">&Sigma;</td>
                {columns.map((_col, colIdx) => {
                  const stat = numericColumnStats[colIdx];
                  const isLabel = colIdx === 0 && !stat.isNumeric;
                  return (
                    <td key={`sum-${colIdx}`} className={`border-r border-[var(--line)] px-3.5 py-2.5 last:border-r-0 ${isLabel ? "text-[12.5px] font-semibold text-[var(--fg)]" : `text-[13px] tabular-nums ${stat.isNumeric ? "text-right font-semibold text-[var(--fg)]" : "text-left text-[var(--muted)]"}`}`}>
                      {isLabel ? "Sum" : stat.isNumeric ? formatColumnSum(stat) : "—"}
                    </td>
                  );
                })}
              </tr>
            </tfoot>
          )}
        </table>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--line)] bg-[var(--surface)] px-3.5 py-2.5">
        <div className="flex flex-wrap items-center gap-1">
          <button type="button" onClick={handleAddRow} className={toolbarBtnCls}><Plus className="h-3.5 w-3.5" strokeWidth={2} /><span>Add row</span></button>
          <button type="button" onClick={handleAddColumn} className={`${toolbarBtnCls} text-[var(--muted)] hover:text-[var(--fg)]`}><Plus className="h-3.5 w-3.5" strokeWidth={2} /><span>Column</span></button>
          <button type="button" onClick={handleExportCsv} className={`${toolbarBtnCls} ${exported ? "text-[var(--ok)]" : "text-[var(--muted)] hover:text-[var(--fg)]"}`}>
            {exported ? (<><Check className="js-copy-pop h-3.5 w-3.5 text-[var(--ok)]" strokeWidth={2.2} /><span>Exported</span></>) : (<><Download className="h-3.5 w-3.5" strokeWidth={1.85} /><span>Export CSV</span></>)}
          </button>
        </div>
        <div className="flex items-center gap-2 text-[12px] tabular-nums text-[var(--muted)]">
          {isPaginated && (
            <div className="flex items-center gap-1">
              <button type="button" disabled={safePage === 0} onClick={() => setPage((p) => Math.max(0, p - 1))} aria-label="Previous page" className="js-btn-ghost flex h-7 w-7 cursor-pointer items-center justify-center rounded-md disabled:cursor-not-allowed disabled:opacity-40"><ChevronLeft className="h-3.5 w-3.5" /></button>
              <span>{pageStart + 1}–{Math.min(pageStart + PAGE_SIZE, displayRows.length)} of {displayRows.length}</span>
              <button type="button" disabled={safePage >= pageCount - 1} onClick={() => setPage((p) => Math.min(pageCount - 1, p + 1))} aria-label="Next page" className="js-btn-ghost flex h-7 w-7 cursor-pointer items-center justify-center rounded-md disabled:cursor-not-allowed disabled:opacity-40"><ChevronRight className="h-3.5 w-3.5" /></button>
            </div>
          )}
          {!isPaginated && <span>{rows.length} {rows.length === 1 ? "row" : "rows"}</span>}
        </div>
      </div>
    </div>
  );
}
