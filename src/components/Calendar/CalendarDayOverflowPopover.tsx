import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion, useReducedMotion, type Variants } from "motion/react";
import { POPOVER_VARIANTS } from "../../lib/motion";
import type { CalendarEvent } from "../../types/calendar";
import { formatAriaDate, resolveEventSwatch } from "./calendarUtils";

export interface CalendarDayOverflowPopoverProps {
  iso: string;
  dayEvents: CalendarEvent[];
  overflowCount: number;
  onSelectEvent: (ev: CalendarEvent) => void;
}

interface PopoverPos {
  placement: "top" | "bottom";
  top?: number;
  bottom?: number;
  left: number;
  width: number;
  maxHeight: number;
}

const REDUCED_POPOVER: Variants = {
  initial: { opacity: 0 },
  animate: { opacity: 1, transition: { duration: 0.1 } },
  exit: { opacity: 0, transition: { duration: 0.08 } },
};

function computeOverflowPos(rect: DOMRect): PopoverPos {
  const pad = 12;
  const gap = 6;
  const estH = 260;
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const width = Math.min(264, Math.max(220, vw - pad * 2));
  const spaceBelow = Math.max(0, vh - rect.bottom - pad - gap);
  const spaceAbove = Math.max(0, rect.top - pad - gap);
  const openTop = spaceBelow < estH && spaceAbove > spaceBelow;
  const left = Math.max(pad, Math.min(rect.left, Math.max(pad, vw - width - pad)));
  const maxHeight = Math.min(320, Math.max(160, vh - pad * 2));
  return openTop
    ? { placement: "top", bottom: Math.max(pad, vh - rect.top + gap), left, width, maxHeight }
    : { placement: "bottom", top: Math.max(pad, Math.min(rect.bottom + gap, vh - Math.min(estH, maxHeight) - pad)), left, width, maxHeight };
}

export function CalendarDayOverflowPopover({
  iso,
  dayEvents,
  overflowCount,
  onSelectEvent,
}: CalendarDayOverflowPopoverProps) {
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<PopoverPos | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const reduced = useReducedMotion();

  const measure = useCallback(() => {
    const el = triggerRef.current;
    if (el && typeof window !== "undefined") setPos(computeOverflowPos(el.getBoundingClientRect()));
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
      menuRef.current?.querySelector<HTMLElement>("button")?.focus({ preventScroll: true });
    });
    const onPointerDown = (e: PointerEvent) => {
      const t = e.target as Node | null;
      if (t && (triggerRef.current?.contains(t) || menuRef.current?.contains(t))) return;
      closePopover(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        closePopover(true);
      } else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        const items = Array.from(menuRef.current?.querySelectorAll<HTMLElement>("button") ?? []);
        if (items.length === 0) return;
        e.preventDefault();
        const idx = items.indexOf(document.activeElement as HTMLElement);
        const next = e.key === "ArrowDown" ? (idx + 1) % items.length : idx <= 0 ? items.length - 1 : idx - 1;
        items[next]?.focus();
      }
    };
    const onScroll = (e: Event) => {
      if (e.target instanceof Node && menuRef.current?.contains(e.target)) return;
      closePopover(false);
    };
    const onFocusIn = (e: FocusEvent) => {
      const t = e.target as Node | null;
      if (t && (triggerRef.current?.contains(t) || menuRef.current?.contains(t))) return;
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

  useEffect(() => {
    if (overflowCount <= 0 && open) setOpen(false);
  }, [overflowCount, open]);

  if (overflowCount <= 0) return null;

  const origin = pos?.placement === "top" ? "bottom left" : "top left";

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        aria-expanded={open}
        aria-haspopup="dialog"
        aria-label={`Show ${overflowCount} more events on ${formatAriaDate(iso)}`}
        onClick={(e) => {
          e.stopPropagation();
          if (open) closePopover(false);
          else {
            measure();
            setOpen(true);
          }
        }}
        className={`js-btn-ghost js-press flex min-h-[24px] w-full items-center whitespace-nowrap rounded-md px-1.5 text-left text-[11.5px] font-medium tabular-nums transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring-edge)] ${
          open ? "bg-[var(--surface-hover)] text-[var(--fg)]" : "text-[var(--muted)]"
        }`}
      >
        +{overflowCount}<span className="hidden sm:inline">&nbsp;more</span>
      </button>

      {typeof document !== "undefined" &&
        createPortal(
          <AnimatePresence>
            {open && pos && (
              <motion.div
                key={`day-overflow-${iso}`}
                ref={menuRef}
                role="dialog"
                aria-label={`Events for ${formatAriaDate(iso)}`}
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
                  maxHeight: pos.maxHeight,
                  transformOrigin: origin,
                }}
                onClick={(e) => e.stopPropagation()}
                className="js-glass-popover z-[135] flex flex-col overflow-hidden rounded-[16px] text-[var(--fg)]"
              >
                <div className="flex shrink-0 items-center justify-between gap-2 border-b border-[var(--line)] px-3 py-2">
                  <span className="truncate font-display text-[12.5px] font-semibold tabular-nums text-[var(--fg)]">
                    {formatAriaDate(iso)}
                  </span>
                  <span className="shrink-0 text-[11.5px] tabular-nums text-[var(--muted)]">
                    {dayEvents.length}
                  </span>
                </div>

                <div className="overscroll-contain space-y-0.5 overflow-y-auto p-1">
                  {dayEvents.map((ev) => {
                    const swatch = resolveEventSwatch(ev.color);
                    const isDone = ev.status === "done";
                    const timeLabel = ev.startTime
                      ? `${ev.startTime}${ev.endTime ? ` – ${ev.endTime}` : ""}`
                      : "All day";

                    return (
                      <button
                        key={ev.id}
                        type="button"
                        onClick={() => {
                          closePopover(false);
                          onSelectEvent(ev);
                        }}
                        className="js-row-interactive flex w-full items-center gap-2 rounded-[10px] px-2 py-2 text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring-edge)]"
                      >
                        <span className={`w-0 shrink-0 self-stretch border-l-2 ${swatch.border}`} />
                        <div className="min-w-0 flex-1">
                          <div className="min-w-0 truncate">
                            <span
                              data-done={isDone ? "true" : "false"}
                              className={`js-strikethrough-line max-w-full truncate align-bottom text-[12.5px] font-medium ${
                                isDone ? "text-[var(--muted)]" : "text-[var(--fg)]"
                              }`}
                            >
                              {ev.title}
                            </span>
                          </div>
                          <div className="truncate text-[11.5px] tabular-nums text-[var(--muted)]">
                            {timeLabel}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </motion.div>
            )}
          </AnimatePresence>,
          document.body,
        )}
    </>
  );
}
