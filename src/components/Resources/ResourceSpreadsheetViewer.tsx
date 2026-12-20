import { useEffect, useMemo, useRef, useState } from "react";
import { Download, Plus, Trash2 } from "lucide-react";
import { downloadBlobFile, serializeSheetToCsv, slugifyFilename } from "../../lib/workspaceBackup";
import type { SpreadsheetData } from "../../types";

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

const PLAIN_NUMBER_RE = /^-?\d+(?:,\d{3})*(?:\.\d+)?$/;
const TOTAL_ROW_RE = /^total\b/i;
const SUM_FORMATTER = new Intl.NumberFormat(undefined, { maximumFractionDigits: 2 });

function parsePlainNumber(raw: string): number | null {
  const trimmed = raw.trim();
  if (!trimmed || !PLAIN_NUMBER_RE.test(trimmed)) return null;
  const parsed = Number(trimmed.replace(/,/g, ""));
  return Number.isFinite(parsed) ? parsed : null;
}

export function ResourceSpreadsheetViewer({
  title,
  sheet,
  onChange,
}: ResourceSpreadsheetViewerProps) {
  const [editing, setEditing] = useState<EditingCell | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const cancelCommitRef = useRef(false);

  const columns = useMemo(
    () => (sheet.columns.length > 0 ? sheet.columns : ["Item", "Value", "Notes"]),
    [sheet.columns],
  );
  const rows = sheet.rows;

  useEffect(() => {
    if (editing) {
      inputRef.current?.focus();
      inputRef.current?.select();
    }
  }, [editing?.row, editing?.col]);

  const numericColumnStats = useMemo(() => {
    return columns.map((_colName, colIdx) => {
      let sum = 0;
      let numericCount = 0;
      let hasPercentOrText = false;

      rows.forEach((row) => {
        const firstCell = (row[0] ?? "").trim();
        if (TOTAL_ROW_RE.test(firstCell)) return;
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
  }, [columns, rows]);

  const hasAnySum = numericColumnStats.some((stat) => stat.isNumeric);

  const commitEdit = (rowIdx: number, colIdx: number, nextValue: string, nextCell?: { row: number; col: number }) => {
    if (cancelCommitRef.current) {
      cancelCommitRef.current = false;
      setEditing(null);
      return;
    }
    const current = rows[rowIdx]?.[colIdx] ?? "";
    const nextRows = nextValue === current ? rows : rows.map((row, r) => {
      if (r !== rowIdx) return row;
      const padded = Array.from({ length: columns.length }, (_v, c) => row[c] ?? "");
      padded[colIdx] = nextValue;
      return padded;
    });
    if (nextValue !== current) onChange({ columns, rows: nextRows });
    if (nextCell && nextRows[nextCell.row]) {
      setEditing({ row: nextCell.row, col: nextCell.col, value: nextRows[nextCell.row]?.[nextCell.col] ?? "" });
    } else {
      setEditing(null);
    }
  };

  const handleAddRow = () => {
    const newRow = Array.from({ length: columns.length }, () => "");
    const nextRows = [...rows, newRow];
    onChange({ columns, rows: nextRows });
    setEditing({ row: nextRows.length - 1, col: 0, value: "" });
  };

  const handleDeleteRow = (rowIdx: number) => {
    setEditing(null);
    onChange({ columns, rows: rows.filter((_r, idx) => idx !== rowIdx) });
  };

  const handleExportCsv = () => {
    downloadBlobFile(`${slugifyFilename(title ?? "folio-sheet", "sheet")}.csv`, serializeSheetToCsv({ columns, rows }), "text/csv;charset=utf-8");
  };

  return (
    <div className="mx-auto w-full max-w-5xl overflow-hidden rounded-2xl border border-[var(--line)] bg-[var(--surface)] shadow-[var(--shadow-card)]">
      <div className="overflow-x-auto overscroll-contain">
        <table className="w-full min-w-[560px] border-collapse text-left text-[13.5px]">
          <thead>
            <tr className="border-b border-[var(--line)] bg-[var(--surface-alt)]">
              <th
                scope="col"
                className="w-11 border-r border-[var(--line)] px-3 py-2.5 text-center text-[11.5px] font-medium tabular-nums text-[var(--muted)]"
              >
                #
              </th>
              {columns.map((col, colIdx) => {
                const isNum = numericColumnStats[colIdx]?.isNumeric ?? false;
                return (
                  <th
                    key={`${col}-${colIdx}`}
                    scope="col"
                    className={`border-r border-[var(--line)] px-3.5 py-2.5 text-[12px] font-semibold tracking-[-0.005em] text-[var(--muted)] last:border-r-0 ${
                      isNum ? "text-right" : "text-left"
                    }`}
                  >
                    {col}
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--line)]">
            {rows.length === 0 ? (
              <tr>
                <td
                  colSpan={columns.length + 1}
                  className="px-4 py-8 text-center text-[13.5px] text-[var(--muted)]"
                >
                  No rows yet.
                </td>
              </tr>
            ) : (
              rows.map((row, rowIdx) => (
                <tr key={rowIdx} className="group transition-colors duration-150 hover:bg-[var(--surface-alt)]/55">
                  <td className="group/row relative w-12 border-r border-[var(--line)] bg-[var(--surface-alt)]/40 px-2 py-2 text-center text-[12px] tabular-nums text-[var(--muted)]">
                    <span className="transition-opacity group-hover/row:opacity-0 group-focus-within/row:opacity-0 [@media(hover:none)]:opacity-0">{rowIdx + 1}</span>
                    <button
                      type="button"
                      onClick={() => handleDeleteRow(rowIdx)}
                      aria-label={`Delete row ${rowIdx + 1}`}
                      title={`Delete row ${rowIdx + 1}`}
                      className="js-press pointer-events-none absolute inset-0 m-auto flex h-7 w-7 cursor-pointer items-center justify-center rounded-md text-[var(--muted)] opacity-0 transition-opacity hover:bg-[var(--danger-tint)] hover:text-[var(--danger)] group-hover/row:pointer-events-auto group-hover/row:opacity-100 group-focus-within/row:pointer-events-auto group-focus-within/row:opacity-100 [@media(hover:none)]:pointer-events-auto [@media(hover:none)]:opacity-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring-edge)]"
                    >
                      <Trash2 className="h-3.5 w-3.5" strokeWidth={1.8} />
                    </button>
                  </td>
                  {columns.map((colName, colIdx) => {
                    const value = row[colIdx] ?? "";
                    const isEditing = editing?.row === rowIdx && editing.col === colIdx;
                    const isNum = numericColumnStats[colIdx]?.isNumeric ?? false;
                    return (
                      <td
                        key={`${rowIdx}-${colIdx}`}
                        className="border-r border-[var(--line)] p-0 align-middle last:border-r-0"
                      >
                        {isEditing ? (
                          <input
                            ref={inputRef}
                            type="text"
                            value={editing.value}
                            aria-label={`${colName}, row ${rowIdx + 1}`}
                            onChange={(e) => setEditing({ row: rowIdx, col: colIdx, value: e.target.value })}
                            onBlur={() => commitEdit(rowIdx, colIdx, editing.value)}
                            onKeyDown={(e) => {
                              if (e.key === "Tab") {
                                e.preventDefault();
                                const total = rows.length * columns.length;
                                const flat = rowIdx * columns.length + colIdx + (e.shiftKey ? -1 : 1);
                                const next = flat >= 0 && flat < total ? { row: Math.floor(flat / columns.length), col: flat % columns.length } : undefined;
                                commitEdit(rowIdx, colIdx, editing.value, next);
                              } else if (e.key === "Enter") {
                                e.preventDefault();
                                const next = rowIdx + 1 < rows.length ? { row: rowIdx + 1, col: colIdx } : undefined;
                                commitEdit(rowIdx, colIdx, editing.value, next);
                              } else if (e.key === "Escape") {
                                e.preventDefault();
                                e.stopPropagation();
                                cancelCommitRef.current = true;
                                inputRef.current?.blur();
                              }
                            }}
                            className={`h-10 w-full border-0 bg-[var(--surface-alt)] px-3.5 text-[13.5px] tabular-nums text-[var(--fg)] outline-none focus:outline-none focus:shadow-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--focus-ring-edge)] ${
                              isNum ? "text-right" : "text-left"
                            }`}
                          />
                        ) : (
                          <button
                            type="button"
                            onClick={() => setEditing({ row: rowIdx, col: colIdx, value })}
                            aria-label={`Edit ${colName}, row ${rowIdx + 1}`}
                            className={`flex h-10 w-full cursor-text items-center px-3.5 text-[13.5px] tabular-nums text-[var(--fg)] transition-colors duration-150 focus:outline-none focus-visible:bg-[var(--surface-alt)] focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--focus-ring-edge)] ${
                              isNum ? "justify-end text-right" : "justify-start text-left"
                            }`}
                          >
                            <span className="truncate">{value || "\u00A0"}</span>
                          </button>
                        )}
                      </td>
                    );
                  })}
                </tr>
              ))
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
                  if (colIdx === 0 && !stat.isNumeric) {
                    return (
                      <td
                        key={`sum-${colIdx}`}
                        className="border-r border-[var(--line)] px-3.5 py-2.5 text-[12.5px] font-semibold text-[var(--fg)] last:border-r-0"
                      >
                        Sum
                      </td>
                    );
                  }
                  return (
                    <td
                      key={`sum-${colIdx}`}
                      className={`border-r border-[var(--line)] px-3.5 py-2.5 text-[13px] tabular-nums last:border-r-0 ${
                        stat.isNumeric
                          ? "text-right font-semibold text-[var(--fg)]"
                          : "text-left text-[var(--muted)]"
                      }`}
                    >
                      {stat.isNumeric ? SUM_FORMATTER.format(stat.sum) : "—"}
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
            className="js-btn-ghost js-press inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg px-2.5 text-[13px] font-medium text-[var(--muted)] hover:text-[var(--fg)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring-edge)]"
          >
            <Download className="h-3.5 w-3.5" strokeWidth={1.85} />
            <span>Export CSV</span>
          </button>
        </div>
        <span className="tabular-nums text-[12px] text-[var(--muted)]">
          {rows.length} {rows.length === 1 ? "row" : "rows"}
        </span>
      </div>
    </div>
  );
}
