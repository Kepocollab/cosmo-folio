import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { Calendar, ChevronLeft, ChevronRight } from "lucide-react";
import { formatIsoDate, parseIsoDate } from "../../lib/isoDate";
import { EASE_OUT, POPOVER_VARIANTS, REDUCED_POPOVER } from "../../lib/motion";
import { focusAdjacentToTrigger, markSelectDismissed } from "./ModalShell";

export interface DatePickerPopoverProps {
  value: string; onChange: (isoDate: string) => void; ariaLabel?: string; placeholder?: string;
  weekStartsOn?: 0 | 1; disabled?: boolean; className?: string; triggerClassName?: string; align?: "left" | "right";
}

interface CalendarCell { iso: string; day: number; label: string; inMonth: boolean }
interface PopoverPos { placement: "top" | "bottom"; top?: number; bottom?: number; left: number; width: number; maxHeight: number }

const WEEKDAYS_MON = ["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"] as const;
const WEEKDAYS_SUN = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"] as const;
const ROW_INDICES = [0, 1, 2, 3, 4, 5] as const;
const TRIGGER_FMT = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: "numeric" });
const MONTH_FMT = new Intl.DateTimeFormat("en-US", { month: "long", year: "numeric" });

function shiftDate(iso: string, days: number, months = 0): string {
  const d = parseIsoDate(iso.trim()) ?? new Date();
  if (months === 0) return formatIsoDate(new Date(d.getFullYear(), d.getMonth(), d.getDate() + days));
  const maxDay = new Date(d.getFullYear(), d.getMonth() + months + 1, 0).getDate();
  return formatIsoDate(new Date(d.getFullYear(), d.getMonth() + months, Math.min(d.getDate(), maxDay)));
}

function buildMonthCells(year: number, month: number, weekStartsOn: 0 | 1): CalendarCell[] {
  const leading = (new Date(year, month, 1).getDay() - weekStartsOn + 7) % 7;
  return Array.from({ length: 42 }, (_, i) => {
    const d = new Date(year, month, 1 - leading + i);
    return { iso: formatIsoDate(d), day: d.getDate(), label: TRIGGER_FMT.format(d), inMonth: d.getFullYear() === year && d.getMonth() === month };
  });
}

function computePosition(rect: DOMRect, align: "left" | "right"): PopoverPos {
  const pad = 8, gap = 6, estH = 324;
  const vw = window.innerWidth, vh = window.innerHeight;
  const width = Math.min(276, Math.max(236, vw - pad * 2));
  const spaceBelow = Math.max(0, vh - rect.bottom - pad - gap);
  const spaceAbove = Math.max(0, rect.top - pad - gap);
  const openTop = spaceBelow < estH && spaceAbove > spaceBelow;
  const left = Math.max(pad, Math.min(align === "right" ? rect.right - width : rect.left, Math.max(pad, vw - width - pad)));
  const maxHeight = Math.max(220, vh - pad * 2);
  return openTop
    ? { placement: "top", bottom: Math.max(pad, vh - rect.top + gap), left, width, maxHeight }
    : { placement: "bottom", top: Math.max(pad, Math.min(rect.bottom + gap, vh - estH - pad)), left, width, maxHeight };
}

function dayCellTone(isSelected: boolean, isToday: boolean, inMonth: boolean): string {
  if (isSelected) return "bg-[var(--fg)] font-semibold text-[var(--surface)]";
  if (isToday) return "border border-[var(--accent)] font-semibold text-[var(--accent)] hover:bg-[var(--accent-tint)]";
  return inMonth ? "text-[var(--fg)] hover:bg-[var(--surface-alt)]" : "text-[var(--muted)] hover:bg-[var(--surface-alt)] hover:text-[var(--fg)]";
}

export function DatePickerPopover({
  value, onChange, ariaLabel = "Choose date", placeholder = "Select date…",
  weekStartsOn = 1, disabled = false, className = "", triggerClassName = "", align = "left",
}: DatePickerPopoverProps) {
  const now = new Date();
  const today = formatIsoDate(now);
  const seed = parseIsoDate(value.trim()) ?? now;
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<PopoverPos | null>(null);
  const [view, setView] = useState({ year: seed.getFullYear(), month: seed.getMonth() });
  const [focusedIso, setFocusedIso] = useState(value || today);
  const [glideDir, setGlideDir] = useState<-1 | 0 | 1>(0);

  const dialogId = useId();
  const reduced = useReducedMotion();
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const popoverRef = useRef<HTMLDivElement | null>(null);
  const dayRefs = useRef<Map<string, HTMLButtonElement>>(new Map());
  const focusDayPendingRef = useRef(false);

  const parsedValue = useMemo(() => parseIsoDate(value.trim()), [value]);
  const triggerLabel = parsedValue ? TRIGGER_FMT.format(parsedValue) : placeholder;
  const cells = useMemo(() => buildMonthCells(view.year, view.month, weekStartsOn), [view.year, view.month, weekStartsOn]);
  const activeTabIso = useMemo(
    () => (cells.some((c) => c.iso === focusedIso) ? focusedIso : (cells.find((c) => c.inMonth) ?? cells[0]).iso),
    [cells, focusedIso],
  );
  const weekdays = weekStartsOn === 1 ? WEEKDAYS_MON : WEEKDAYS_SUN;
  const monthLabel = MONTH_FMT.format(new Date(view.year, view.month, 1));

  const measure = useCallback(() => {
    const el = triggerRef.current;
    if (el && typeof window !== "undefined") setPos(computePosition(el.getBoundingClientRect(), align));
  }, [align]);

  const closePopover = useCallback((restoreFocus = false) => {
    setOpen(false);
    if (restoreFocus) triggerRef.current?.focus();
  }, []);

  const openPopover = useCallback(() => {
    if (disabled) return;
    const base = parseIsoDate(value.trim()) ?? new Date();
    setView({ year: base.getFullYear(), month: base.getMonth() });
    setFocusedIso(formatIsoDate(base));
    setGlideDir(0);
    focusDayPendingRef.current = true;
    measure();
    setOpen(true);
  }, [disabled, measure, value]);

  const commitDate = useCallback((iso: string) => { if (iso !== value) onChange(iso); closePopover(true); }, [closePopover, onChange, value]);
  const stepMonth = useCallback((delta: -1 | 1) => {
    setGlideDir(delta);
    setView((p) => { const d = new Date(p.year, p.month + delta, 1); return { year: d.getFullYear(), month: d.getMonth() }; });
  }, []);
  const moveFocusToIso = useCallback((nextIso: string) => {
    const d = parseIsoDate(nextIso.trim());
    if (!d) return;
    focusDayPendingRef.current = true;
    setFocusedIso(nextIso);
    const diff = d.getFullYear() * 12 + d.getMonth() - (view.year * 12 + view.month);
    if (diff !== 0) { setGlideDir(diff > 0 ? 1 : -1); setView({ year: d.getFullYear(), month: d.getMonth() }); }
  }, [view.month, view.year]);

  useLayoutEffect(() => { if (open) measure(); }, [open, measure]);
  useEffect(() => {
    if (!open || !focusDayPendingRef.current) return;
    focusDayPendingRef.current = false;
    const raf = requestAnimationFrame(() => dayRefs.current.get(focusedIso)?.focus({ preventScroll: true }));
    return () => cancelAnimationFrame(raf);
  }, [open, focusedIso, view.year, view.month]);

  useEffect(() => {
    if (!open) return;
    let viewportRaf = 0;
    const isInside = (t: EventTarget | null) => t instanceof Node && Boolean(triggerRef.current?.contains(t) || popoverRef.current?.contains(t));
    const onPointer = (e: PointerEvent) => { if (!isInside(e.target)) { markSelectDismissed(); closePopover(false); } };
    const onEscape = (e: KeyboardEvent) => { if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); closePopover(true); } };
    const onFocusIn = (e: FocusEvent) => { if (!isInside(e.target)) closePopover(false); };
    const onViewport = (e: Event) => {
      if (e.target instanceof Node && popoverRef.current?.contains(e.target)) return;
      if (viewportRaf === 0) viewportRaf = requestAnimationFrame(() => { viewportRaf = 0; measure(); });
    };
    window.addEventListener("pointerdown", onPointer);
    window.addEventListener("keydown", onEscape, true);
    window.addEventListener("resize", onViewport);
    window.addEventListener("scroll", onViewport, true);
    document.addEventListener("focusin", onFocusIn);
    return () => {
      if (viewportRaf !== 0) cancelAnimationFrame(viewportRaf);
      window.removeEventListener("pointerdown", onPointer);
      window.removeEventListener("keydown", onEscape, true);
      window.removeEventListener("resize", onViewport);
      window.removeEventListener("scroll", onViewport, true);
      document.removeEventListener("focusin", onFocusIn);
    };
  }, [open, closePopover, measure]);

  const handlePopoverKeyDown = (e: ReactKeyboardEvent) => {
    if (e.key !== "Tab" || !popoverRef.current) return;
    const tabbables = Array.from(popoverRef.current.querySelectorAll<HTMLButtonElement>('button:not([disabled]):not([tabindex="-1"])'));
    const atEdge = e.shiftKey ? e.target === tabbables[0] : e.target === tabbables[tabbables.length - 1];
    if (!atEdge) return;
    if (focusAdjacentToTrigger(triggerRef.current, e.shiftKey)) e.preventDefault();
    closePopover(false);
  };

  const handleGridKeyDown = (e: ReactKeyboardEvent) => {
    const dayDeltas: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 };
    if (e.key in dayDeltas) { e.preventDefault(); moveFocusToIso(shiftDate(focusedIso, dayDeltas[e.key])); return; }
    if (e.key === "PageUp" || e.key === "PageDown") { e.preventDefault(); moveFocusToIso(shiftDate(focusedIso, 0, e.key === "PageUp" ? -1 : 1)); return; }
    if (e.key === "Home" || e.key === "End") {
      e.preventDefault();
      const idx = cells.findIndex((c) => c.iso === focusedIso);
      moveFocusToIso(cells[(idx >= 0 ? Math.floor(idx / 7) : 0) * 7 + (e.key === "Home" ? 0 : 6)].iso);
      return;
    }
    if (e.key === "Enter" || e.key === " ") { e.preventDefault(); commitDate(focusedIso); }
  };

  const origin = pos?.placement === "top" ? (align === "right" ? "bottom right" : "bottom left") : (align === "right" ? "top right" : "top left");
  const glideTransition = reduced ? { duration: 0.1 } : { duration: 0.2, ease: EASE_OUT };
  const viewKey = `${view.year}-${view.month}`;
  const navBtn = "js-btn-ghost js-press flex h-7 w-7 items-center justify-center rounded-[8px] text-[var(--muted)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring-edge)]";

  return (
    <div className={`relative ${/\bw-/.test(className) ? "" : "w-full"} ${className}`}>
      <button
        ref={triggerRef} type="button" aria-label={ariaLabel} aria-haspopup="dialog" aria-expanded={open} aria-controls={open ? dialogId : undefined} disabled={disabled}
        onClick={() => (open ? closePopover(false) : openPopover())}
        onKeyDown={(e) => { if (open && e.key === "Tab") closePopover(false); else if (!open && (e.key === "ArrowDown" || e.key === "ArrowUp")) { e.preventDefault(); openPopover(); } }}
        className={`js-field js-press flex min-h-[36px] w-full items-center justify-between gap-2 rounded-xl px-3 py-2 text-left text-[13.5px] tabular-nums focus:outline-none focus-visible:border-[var(--focus-ring-edge)] disabled:cursor-not-allowed disabled:opacity-50 ${open ? "border-[var(--line-strong)]" : ""} ${triggerClassName}`}
      >
        <span className={`min-w-0 truncate ${parsedValue ? "text-[var(--fg)]" : "text-[var(--muted)]"}`}>{triggerLabel}</span>
        <Calendar className="h-3.5 w-3.5 shrink-0 text-[var(--muted)]" strokeWidth={1.8} />
      </button>

      {typeof document !== "undefined" && createPortal(
        <AnimatePresence>
          {open && pos && (
            <motion.div
              key="date-picker-popover"
              ref={popoverRef} id={dialogId} role="dialog" aria-label={ariaLabel} data-floating-overlay="true" data-datepicker-popover="true"
              onKeyDown={handlePopoverKeyDown}
              variants={reduced ? REDUCED_POPOVER : POPOVER_VARIANTS} initial="initial" animate="animate" exit="exit"
              style={{ position: "fixed", top: pos.top, bottom: pos.bottom, left: pos.left, width: pos.width, maxHeight: pos.maxHeight, transformOrigin: origin }}
              className="js-glass-popover z-[150] overflow-y-auto overscroll-contain rounded-[16px] border border-[var(--line-strong)] bg-[var(--surface)] p-2 text-[var(--fg)] shadow-[var(--shadow-popover)]"
            >
              <div className="mb-1.5 flex items-center justify-between gap-1 px-0.5">
                <button type="button" onClick={() => stepMonth(-1)} aria-label="Previous month" className={navBtn}><ChevronLeft className="h-4 w-4" strokeWidth={1.9} /></button>
                <div className="overflow-hidden">
                  <motion.span
                    key={viewKey}
                    initial={glideDir === 0 ? false : reduced ? { opacity: 0 } : { opacity: 0, x: glideDir * 8 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={glideTransition}
                    className="block text-[13px] font-semibold tracking-[-0.01em] text-[var(--fg)] tabular-nums"
                  >
                    {monthLabel}
                  </motion.span>
                </div>
                <button type="button" onClick={() => stepMonth(1)} aria-label="Next month" className={navBtn}><ChevronRight className="h-4 w-4" strokeWidth={1.9} /></button>
              </div>
              <div className="mb-1 grid grid-cols-7 gap-0.5" aria-hidden="true">
                {weekdays.map((wd) => <span key={wd} className="flex h-6 items-center justify-center text-[11.5px] font-medium text-[var(--muted)]">{wd}</span>)}
              </div>
              <div className="-m-0.5 overflow-hidden p-0.5">
                <motion.div
                  key={viewKey} role="grid" aria-label={monthLabel} onKeyDown={handleGridKeyDown}
                  initial={glideDir === 0 ? false : reduced ? { opacity: 0 } : { opacity: 0, x: glideDir * 14 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={glideTransition}
                  className="flex flex-col gap-0.5"
                >
                  {ROW_INDICES.map((r) => (
                    <div key={r} role="row" className="grid grid-cols-7 gap-0.5">
                      {cells.slice(r * 7, r * 7 + 7).map((cell) => (
                        <button
                          key={cell.iso}
                          ref={(el) => { if (el) dayRefs.current.set(cell.iso, el); else dayRefs.current.delete(cell.iso); }}
                          type="button" role="gridcell" data-iso={cell.iso} tabIndex={cell.iso === activeTabIso ? 0 : -1}
                          aria-label={cell.label} aria-selected={cell.iso === value} aria-current={cell.iso === today ? "date" : undefined}
                          onClick={() => commitDate(cell.iso)} onFocus={() => setFocusedIso(cell.iso)}
                          className={`flex h-8 w-full items-center justify-center rounded-[8px] text-[12.5px] tabular-nums transition-[background-color,color,transform] duration-150 ease-[var(--ease-out)] active:scale-[0.94] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring-edge)] motion-reduce:transition-none motion-reduce:active:scale-100 ${dayCellTone(cell.iso === value, cell.iso === today, cell.inMonth)}`}
                        >
                          {cell.day}
                        </button>
                      ))}
                    </div>
                  ))}
                </motion.div>
              </div>
              <div className="mt-2 flex items-center justify-between border-t border-[var(--line)] pt-1.5">
                <span className="px-1 text-[11.5px] text-[var(--muted)] tabular-nums">{parsedValue ? triggerLabel : "No date"}</span>
                <button type="button" onClick={() => commitDate(today)} className="js-press inline-flex h-7 items-center rounded-[8px] px-2.5 text-[12px] font-medium text-[var(--accent)] transition-colors hover:bg-[var(--accent-tint)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring-edge)]">
                  Today
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>,
        document.body,
      )}
    </div>
  );
}
