import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { Download, SlidersHorizontal, Upload } from "lucide-react";
import { POPOVER_VARIANTS, REDUCED_POPOVER } from "../../lib/motion";
import type { CalendarPrefs } from "../../types/calendar";
import { AppSelect } from "../shared/AppSelect";
import { isSelectDropdownOpen } from "../shared/ModalShell";

export interface CalendarPrefsPopoverProps {
  prefs: CalendarPrefs;
  onUpdatePrefs: (next: CalendarPrefs) => void;
  onImportIcs: (file: File) => void;
  onExportIcs: () => void;
}

type WeekStartOption = "monday" | "sunday";

interface PopoverPos {
  placement: "top" | "bottom";
  top?: number;
  bottom?: number;
  left: number;
  width: number;
}

const WEEK_START_OPTIONS: ReadonlyArray<{ value: WeekStartOption; label: string }> = [
  { value: "monday", label: "Monday" },
  { value: "sunday", label: "Sunday" },
];

function isInsideSelectPopover(target: EventTarget | null): boolean {
  return target instanceof Element && Boolean(target.closest('[data-select-popover="true"]'));
}

function computePrefsPos(rect: DOMRect): PopoverPos {
  const pad = 12;
  const gap = 8;
  const estH = 220;
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const width = Math.min(248, Math.max(216, vw - pad * 2));
  const spaceBelow = Math.max(0, vh - rect.bottom - pad - gap);
  const spaceAbove = Math.max(0, rect.top - pad - gap);
  const openTop = spaceBelow < estH && spaceAbove > spaceBelow;
  const left = Math.max(pad, Math.min(rect.right - width, Math.max(pad, vw - width - pad)));
  return openTop
    ? { placement: "top", bottom: Math.max(pad, vh - rect.top + gap), left, width }
    : { placement: "bottom", top: Math.max(pad, Math.min(rect.bottom + gap, vh - estH - pad)), left, width };
}

export function CalendarPrefsPopover({
  prefs,
  onUpdatePrefs,
  onImportIcs,
  onExportIcs,
}: CalendarPrefsPopoverProps) {
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<PopoverPos | null>(null);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const reduced = useReducedMotion();

  const measure = useCallback(() => {
    const el = triggerRef.current;
    if (el && typeof window !== "undefined") setPos(computePrefsPos(el.getBoundingClientRect()));
  }, []);

  const closePopover = useCallback((restoreFocus = false) => {
    setOpen(false);
    if (restoreFocus) triggerRef.current?.focus();
  }, []);

  useLayoutEffect(() => {
    if (open) measure();
  }, [open, measure]);

  useEffect(() => {
    if (!open) return;
    const raf = window.requestAnimationFrame(() => {
      menuRef.current?.querySelector<HTMLElement>("button:not([disabled])")?.focus({ preventScroll: true });
    });
    const onPointerDown = (e: PointerEvent) => {
      const t = e.target as Node | null;
      if (t && (rootRef.current?.contains(t) || menuRef.current?.contains(t) || isInsideSelectPopover(t))) return;
      closePopover(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (isSelectDropdownOpen()) return;
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        closePopover(true);
      }
    };
    const onScroll = (e: Event) => {
      if (e.target instanceof Node && (menuRef.current?.contains(e.target) || isInsideSelectPopover(e.target))) return;
      closePopover(false);
    };
    const onFocusIn = (e: FocusEvent) => {
      const t = e.target as Node | null;
      if (t && (rootRef.current?.contains(t) || menuRef.current?.contains(t) || isInsideSelectPopover(t))) return;
      closePopover(false);
    };
    window.addEventListener("pointerdown", onPointerDown, true);
    window.addEventListener("keydown", onKey, true);
    window.addEventListener("scroll", onScroll, true);
    window.addEventListener("resize", measure);
    window.addEventListener("focusin", onFocusIn, true);
    return () => {
      window.cancelAnimationFrame(raf);
      window.removeEventListener("pointerdown", onPointerDown, true);
      window.removeEventListener("keydown", onKey, true);
      window.removeEventListener("scroll", onScroll, true);
      window.removeEventListener("resize", measure);
      window.removeEventListener("focusin", onFocusIn, true);
    };
  }, [open, closePopover, measure]);

  const weekStartValue: WeekStartOption = prefs.weekStartsOn === 0 ? "sunday" : "monday";
  const origin = pos?.placement === "top" ? "bottom right" : "top right";

  return (
    <div ref={rootRef} className="relative">
      <button
        ref={triggerRef}
        type="button"
        aria-expanded={open}
        aria-haspopup="dialog"
        onClick={() => {
          if (open) closePopover(false);
          else {
            measure();
            setOpen(true);
          }
        }}
        className={`js-press inline-flex h-7 items-center gap-1.5 rounded-full border ps-2.5 pe-3 text-[12px] font-medium leading-none transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring-edge)] ${
          open
            ? "border-[var(--line-strong)] bg-[var(--surface-alt)] text-[var(--fg)]"
            : "border-[var(--line)] bg-[var(--surface)] text-[var(--fg)] hover:border-[var(--line-strong)]"
        }`}
      >
        <SlidersHorizontal className="h-3.5 w-3.5 text-[var(--muted)]" strokeWidth={1.8} />
        <span>Display</span>
      </button>

      <input
        ref={fileInputRef}
        type="file"
        accept=".ics,text/calendar"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (file) {
            closePopover(false);
            onImportIcs(file);
          }
        }}
      />

      {typeof document !== "undefined" &&
        createPortal(
          <AnimatePresence>
            {open && pos && (
              <motion.div
                key="calendar-prefs-popover"
                ref={menuRef}
                role="dialog"
                aria-label="Calendar display preferences"
                data-floating-overlay="true"
                variants={reduced ? REDUCED_POPOVER : POPOVER_VARIANTS}
                initial="initial"
                animate="animate"
                exit="exit"
                style={{
                  position: "fixed",
                  top: pos.top,
                  bottom: pos.bottom,
                  left: pos.left,
                  width: pos.width,
                  transformOrigin: origin,
                }}
                className="js-glass-popover z-[135] max-h-[calc(100vh-24px)] overflow-y-auto overscroll-contain rounded-[16px] p-1.5 text-[var(--fg)]"
              >
                <div className="flex items-center justify-between gap-2 px-2.5 py-1.5 text-[13px] font-medium">
                  <span>Week starts</span>
                  <AppSelect<WeekStartOption>
                    size="xs"
                    align="right"
                    variant="pill"
                    searchable={false}
                    ariaLabel="Week starts on"
                    value={weekStartValue}
                    options={WEEK_START_OPTIONS}
                    onChange={(v) => onUpdatePrefs({ ...prefs, weekStartsOn: v === "sunday" ? 0 : 1 })}
                  />
                </div>

                <button
                  type="button"
                  role="switch"
                  aria-checked={prefs.showWeekends}
                  onClick={() => onUpdatePrefs({ ...prefs, showWeekends: !prefs.showWeekends })}
                  className="js-row-interactive flex min-h-[36px] w-full items-center justify-between rounded-[10px] px-2.5 py-1.5 text-left text-[13px] font-medium text-[var(--fg)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring-edge)]"
                >
                  <span>Show weekends</span>
                  <span
                    className={`inline-flex h-5 w-9 shrink-0 items-center rounded-full p-0.5 transition-colors duration-[220ms] ease-[var(--ease-out)] motion-reduce:transition-none ${
                      prefs.showWeekends
                        ? "bg-[var(--accent)]"
                        : "bg-[var(--toggle-track-off)] ring-1 ring-inset ring-[var(--line-strong)]/40"
                    }`}
                  >
                    <span
                      className={`h-4 w-4 rounded-full shadow-sm transition-transform duration-[220ms] ease-[var(--ease-out)] motion-reduce:transition-none ${
                        prefs.showWeekends
                          ? "translate-x-4 bg-[var(--toggle-thumb-on)]"
                          : "translate-x-0 bg-[var(--toggle-thumb-off)]"
                      }`}
                    />
                  </span>
                </button>

                <div className="my-1.5 border-t border-[var(--line)]" />

                <div className="space-y-0.5">
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="js-row-interactive js-press flex min-h-[34px] w-full items-center gap-2 rounded-[10px] px-2.5 py-1.5 text-left text-[13px] font-medium text-[var(--fg)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring-edge)]"
                  >
                    <Upload className="h-3.5 w-3.5 text-[var(--muted)]" strokeWidth={1.8} />
                    <span>Import .ics</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      closePopover(false);
                      onExportIcs();
                    }}
                    className="js-row-interactive js-press flex min-h-[34px] w-full items-center gap-2 rounded-[10px] px-2.5 py-1.5 text-left text-[13px] font-medium text-[var(--fg)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring-edge)]"
                  >
                    <Download className="h-3.5 w-3.5 text-[var(--muted)]" strokeWidth={1.8} />
                    <span>Export .ics</span>
                  </button>
                </div>

                <div className="my-1.5 border-t border-[var(--line)]" />

                <div className="flex items-center gap-2 px-2.5 py-1 text-[11.5px] text-[var(--muted)]">
                  <span
                    aria-hidden="true"
                    className="h-3 w-4 shrink-0 rounded-[4px] border border-dashed border-[var(--line-strong)] bg-[var(--surface-alt)]"
                  />
                  <span>Dashed outline = provisional event</span>
                </div>
              </motion.div>
            )}
          </AnimatePresence>,
          document.body,
        )}
    </div>
  );
}
