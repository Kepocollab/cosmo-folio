import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion, useReducedMotion, type Variants } from "motion/react";
import { Calendar } from "lucide-react";
import { POPOVER_VARIANTS } from "../../lib/motion";
import type { CalendarEvent } from "../../types";
import { stepMenuFocus } from "../shared/ModalShell";

const REDUCED_FADE: Variants = {
  initial: { opacity: 0 },
  animate: { opacity: 1, transition: { duration: 0.1 } },
  exit: { opacity: 0, transition: { duration: 0.08 } },
};

export interface ResourceOverflowEventsMenuProps {
  events: ReadonlyArray<CalendarEvent>;
  onSelectEvent: (eventId: string, date: string) => void;
}

interface MenuPos {
  placement: "top" | "bottom";
  top?: number;
  bottom?: number;
  left: number;
  width: number;
  maxHeight: number;
}

const VIEWPORT_PAD = 12;
const MENU_GAP = 6;

function computeMenuPos(rect: DOMRect, itemCount: number): MenuPos {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const width = Math.min(264, Math.max(200, vw - VIEWPORT_PAD * 2));
  const left = Math.min(Math.max(VIEWPORT_PAD, rect.right - width), Math.max(VIEWPORT_PAD, vw - width - VIEWPORT_PAD));
  const estH = Math.min(260, Math.max(44, itemCount * 36 + 8));
  const spaceBelow = Math.max(0, vh - rect.bottom - VIEWPORT_PAD - MENU_GAP);
  const spaceAbove = Math.max(0, rect.top - VIEWPORT_PAD - MENU_GAP);
  const openTop = spaceBelow < estH && spaceAbove > spaceBelow;
  const maxHeight = Math.min(260, Math.max(120, openTop ? spaceAbove : spaceBelow));
  return openTop
    ? { placement: "top", bottom: Math.max(VIEWPORT_PAD, vh - rect.top + MENU_GAP), left, width, maxHeight }
    : { placement: "bottom", top: Math.max(VIEWPORT_PAD, rect.bottom + MENU_GAP), left, width, maxHeight };
}

const FOCUSABLE_IN_SCOPE =
  'button:not([disabled]), a[href], input:not([disabled]):not([type="hidden"]), textarea:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])';

function focusAdjacentToTrigger(trigger: HTMLButtonElement | null, reverse: boolean): void {
  if (!trigger) return;
  if (reverse) { trigger.focus({ preventScroll: true }); return; }
  const scope = trigger.closest('[role="dialog"], header') ?? document.body;
  const nodes = Array.from(scope.querySelectorAll<HTMLElement>(FOCUSABLE_IN_SCOPE)).filter(
    (el) => el.offsetParent !== null && !el.closest('[role="menu"]'),
  );
  const idx = nodes.indexOf(trigger);
  const next = idx >= 0 && idx + 1 < nodes.length ? nodes[idx + 1] : trigger;
  next.focus({ preventScroll: true });
}

export function ResourceOverflowEventsMenu({
  events,
  onSelectEvent,
}: ResourceOverflowEventsMenuProps) {
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<MenuPos>({
    placement: "bottom",
    top: 56,
    left: 16,
    width: 240,
    maxHeight: 260,
  });
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const reduced = useReducedMotion();

  const closeMenu = useCallback((restoreFocus = false) => {
    menuRef.current?.removeAttribute("data-floating-overlay");
    setOpen(false);
    if (restoreFocus) {
      window.requestAnimationFrame(() => triggerRef.current?.focus());
    }
  }, []);

  const updatePos = useCallback(() => {
    const btn = triggerRef.current;
    if (!btn) return;
    setPos(computeMenuPos(btn.getBoundingClientRect(), events.length));
  }, [events.length]);

  useLayoutEffect(() => {
    if (!open) return;
    if (events.length === 0) {
      closeMenu(false);
      return;
    }
    updatePos();
    const onResize = () => updatePos();
    const onScroll = (e: Event) => {
      if (e.target instanceof Node && menuRef.current?.contains(e.target)) return;
      closeMenu(false);
    };
    window.addEventListener("resize", onResize);
    window.addEventListener("scroll", onScroll, true);
    return () => {
      window.removeEventListener("resize", onResize);
      window.removeEventListener("scroll", onScroll, true);
    };
  }, [open, events.length, updatePos, closeMenu]);

  useEffect(() => {
    if (!open) return;
    if (events.length === 0) {
      closeMenu(false);
      return;
    }
    menuRef.current?.setAttribute("data-floating-overlay", "true");
    const raf = window.requestAnimationFrame(() => {
      menuRef.current?.querySelector<HTMLElement>('[role="menuitem"]:not([disabled])')?.focus({ preventScroll: true });
    });
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        closeMenu(true);
        return;
      }
      if (e.key === "Tab") {
        e.preventDefault();
        e.stopPropagation();
        const trigger = triggerRef.current;
        const reverse = e.shiftKey;
        menuRef.current?.removeAttribute("data-floating-overlay");
        setOpen(false);
        focusAdjacentToTrigger(trigger, reverse);
        return;
      }
      stepMenuFocus(e, menuRef.current, '[role="menuitem"]:not([disabled])');
    };
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as Node | null;
      if (
        target &&
        !menuRef.current?.contains(target) &&
        !triggerRef.current?.contains(target)
      ) {
        closeMenu(false);
      }
    };
    const onFocusIn = (e: FocusEvent) => {
      const target = e.target as Node | null;
      if (
        target &&
        !menuRef.current?.contains(target) &&
        !triggerRef.current?.contains(target)
      ) {
        closeMenu(false);
      }
    };
    window.addEventListener("keydown", onKeyDown, true);
    window.addEventListener("pointerdown", onPointerDown, true);
    window.addEventListener("focusin", onFocusIn, true);
    return () => {
      window.cancelAnimationFrame(raf);
      window.removeEventListener("keydown", onKeyDown, true);
      window.removeEventListener("pointerdown", onPointerDown, true);
      window.removeEventListener("focusin", onFocusIn, true);
      menuRef.current?.removeAttribute("data-floating-overlay");
    };
  }, [open, events.length, closeMenu]);

  if (events.length === 0 || typeof document === "undefined") return null;

  const transformOrigin = pos.placement === "top" ? "bottom right" : "top right";
  const posStyle =
    pos.placement === "top"
      ? { bottom: pos.bottom, left: pos.left, width: pos.width, maxHeight: pos.maxHeight, transformOrigin }
      : { top: pos.top, left: pos.left, width: pos.width, maxHeight: pos.maxHeight, transformOrigin };

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        aria-expanded={open}
        aria-haspopup="menu"
        aria-label={`${events.length} more linked event${events.length === 1 ? "" : "s"}`}
        onClick={() => {
          if (open) closeMenu(false);
          else {
            updatePos();
            setOpen(true);
          }
        }}
        className="js-press inline-flex h-7 min-w-[28px] shrink-0 cursor-pointer items-center justify-center rounded-full border border-[var(--line)] bg-[var(--surface-alt)] px-2 text-[12px] font-medium tabular-nums text-[var(--muted)] transition-colors duration-150 hover:border-[var(--line-strong)] hover:text-[var(--fg)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring-edge)]"
      >
        +{events.length}
      </button>

      {createPortal(
        <AnimatePresence>
          {open && (
            <motion.div
              ref={menuRef}
              key="res-overflow-events-menu"
              role="menu"
              aria-label="More linked events"
              data-floating-overlay={open ? "true" : undefined}
              variants={reduced ? REDUCED_FADE : POPOVER_VARIANTS}
              initial="initial"
              animate="animate"
              exit="exit"
              style={posStyle}
              className="fixed z-[110] overflow-y-auto overscroll-contain rounded-xl border border-[var(--line)] bg-[var(--surface)] p-1 shadow-[var(--shadow-popover)]"
            >
              {events.map((ev) => (
                <button
                  key={ev.id}
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    closeMenu(false);
                    onSelectEvent(ev.id, ev.date);
                  }}
                  className="js-row-interactive flex w-full cursor-pointer items-center gap-2 rounded-lg px-2.5 py-2 text-left text-[12.5px] font-medium text-[var(--fg)] focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--focus-ring-edge)]"
                >
                  <Calendar className="h-3.5 w-3.5 shrink-0 text-[var(--muted)]" strokeWidth={1.8} />
                  <span className="min-w-0 flex-1 truncate">{ev.title}</span>
                  <span className="shrink-0 tabular-nums text-[11.5px] font-normal text-[var(--muted)]">
                    {ev.date}
                  </span>
                </button>
              ))}
            </motion.div>
          )}
        </AnimatePresence>,
        document.body,
      )}
    </>
  );
}
