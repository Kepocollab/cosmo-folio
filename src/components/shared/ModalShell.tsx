import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { X } from "lucide-react";
import { DIALOG_VARIANTS, REDUCED_FADE, SCRIM_VARIANTS } from "../../lib/motion";
import { acquireModalOverlay } from "../../lib/overlayState";

export { hasFloatingOverlay } from "../../lib/overlayState";

const FOCUSABLE_SELECTOR =
  "a[href], button:not([disabled]), input:not([disabled]):not([type='hidden']), textarea:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex='-1'])";

const trapStack: Array<{ token: symbol; previouslyFocused: HTMLElement | null; containerRef: RefObject<HTMLElement | null> }> = [];
let rootTriggerFocus: HTMLElement | null = null;
let lastSelectDismissedAt = 0;

export function isElementVisible(el: HTMLElement): boolean {
  return el.getClientRects().length > 0 && window.getComputedStyle(el).visibility !== "hidden";
}

export function focusAdjacentToTrigger(trigger: HTMLElement | null, backwards: boolean): boolean {
  if (!trigger || typeof document === "undefined") return false;
  const dialog = trigger.closest<HTMLElement>('[role="dialog"], [aria-modal="true"]');
  const scope = dialog ?? document.body;
  const nodes = Array.from(scope.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter(
    (el) => !el.closest('[data-select-popover="true"], [data-datepicker-popover="true"]') && (isElementVisible(el) || el === trigger),
  );
  const idx = nodes.indexOf(trigger);
  if (idx < 0 || nodes.length === 0) return false;
  const nextIdx = dialog ? (idx + (backwards ? -1 : 1) + nodes.length) % nodes.length : idx + (backwards ? -1 : 1);
  const target = nodes[nextIdx];
  if (!target) return false;
  target.focus();
  return true;
}

export function markSelectDismissed(): void {
  lastSelectDismissedAt = Date.now();
}

export function isSelectDropdownOpen(): boolean {
  return typeof document !== "undefined" && Boolean(document.querySelector('[data-select-popover="true"]'));
}

export function isSelectBackdropClick(): boolean {
  return isSelectDropdownOpen() || Date.now() - lastSelectDismissedAt < 140;
}

export function stepMenuFocus(
  e: { key: string; preventDefault: () => void },
  container: HTMLElement | null,
  selector = '[role="menuitem"]:not([disabled]), button:not([disabled])',
): boolean {
  if (!container || !["ArrowDown", "ArrowUp", "Home", "End"].includes(e.key)) return false;
  const items = Array.from(container.querySelectorAll<HTMLElement>(selector)).filter(isElementVisible);
  if (items.length === 0) return false;
  e.preventDefault();
  const idx = items.indexOf(document.activeElement as HTMLElement);
  if (e.key === "Home") { items[0].focus(); return true; }
  if (e.key === "End") { items[items.length - 1].focus(); return true; }
  const delta = e.key === "ArrowDown" ? 1 : -1;
  const next = idx < 0 ? (delta > 0 ? 0 : items.length - 1) : (idx + delta + items.length) % items.length;
  items[next].focus();
  return true;
}

/** Accessible dialog focus trap: keeps Tab/Shift+Tab inside the top-most dialog and restores trigger focus on close. */
export function useFocusTrap(
  containerRef: RefObject<HTMLElement | null>,
  active: boolean,
  initialFocusRef?: RefObject<HTMLElement | null>,
): void {
  useEffect(() => {
    if (!active || typeof document === "undefined") return;
    const rawActive = document.activeElement as HTMLElement | null;
    const isMeaningful = Boolean(rawActive && rawActive !== document.body && rawActive !== document.documentElement);
    const previouslyFocused =
      isMeaningful && rawActive && (!containerRef.current || !containerRef.current.contains(rawActive))
        ? rawActive
        : null;
    if (trapStack.length === 0) rootTriggerFocus = previouslyFocused;
    const trapToken = Symbol("focus-trap");
    trapStack.push({ token: trapToken, previouslyFocused, containerRef });
    let mountedRoot = containerRef.current;

    const raf = window.requestAnimationFrame(() => {
      if (trapStack[trapStack.length - 1]?.token !== trapToken) return;
      const root = containerRef.current;
      mountedRoot = root;
      if (!root) return;
      const preferred = initialFocusRef?.current;
      if (preferred && root.contains(preferred) && !preferred.hasAttribute("disabled")) {
        preferred.focus({ preventScroll: true });
        return;
      }
      if (!root.contains(document.activeElement)) {
        if (!root.hasAttribute("tabindex")) root.setAttribute("tabindex", "-1");
        root.focus({ preventScroll: true });
      }
    });

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "Tab" || trapStack[trapStack.length - 1]?.token !== trapToken) return;
      const root = containerRef.current;
      if (!root) return;
      const current = document.activeElement as HTMLElement | null;
      if (current?.closest('[role="menu"], [data-select-popover="true"], [data-datepicker-popover="true"]')) return;
      const ownedPopover =
        current && !root.contains(current)
          ? (current.closest('[data-floating-overlay="true"]') as HTMLElement | null)
          : null;
      const scope = ownedPopover ?? root;
      const nodes = Array.from(scope.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter(
        (el) => isElementVisible(el) || el === document.activeElement,
      );
      if (nodes.length === 0) { e.preventDefault(); return; }
      const first = nodes[0];
      const last = nodes[nodes.length - 1];
      if (e.shiftKey) {
        if (!current || current === first || current === scope || !scope.contains(current)) {
          e.preventDefault();
          last.focus();
        }
      } else if (!current || current === last || !scope.contains(current)) {
        e.preventDefault();
        first.focus();
      }
    };

    window.addEventListener("keydown", onKeyDown, true);
    return () => {
      window.cancelAnimationFrame(raf);
      window.removeEventListener("keydown", onKeyDown, true);
      const idx = trapStack.findIndex((entry) => entry.token === trapToken);
      if (idx !== -1) trapStack.splice(idx, 1);
      const curActive = document.activeElement;
      const root = containerRef.current ?? mountedRoot;
      const focusInClosing =
        !curActive || curActive === document.body || curActive === document.documentElement || Boolean(root?.contains(curActive));
      if (!focusInClosing) {
        if (trapStack.length === 0) rootTriggerFocus = null;
        return;
      }
      const ownTarget = previouslyFocused && document.contains(previouslyFocused) ? previouslyFocused : null;
      if (ownTarget) {
        if (trapStack.length === 0) rootTriggerFocus = null;
        ownTarget.focus({ preventScroll: true });
        return;
      }
      if (trapStack.length > 0) {
        const parentRoot = trapStack[trapStack.length - 1]?.containerRef.current;
        if (parentRoot && document.contains(parentRoot)) {
          const first = Array.from(parentRoot.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).find(isElementVisible);
          (first ?? parentRoot).focus({ preventScroll: true });
        }
        return;
      }
      const fallback = rootTriggerFocus && document.contains(rootTriggerFocus) ? rootTriggerFocus : null;
      rootTriggerFocus = null;
      fallback?.focus({ preventScroll: true });
    };
  }, [containerRef, active, initialFocusRef]);
}

export interface ModalShellProps {
  open: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
  maxWidthClassName?: string;
  initialFocusRef?: RefObject<HTMLElement | null>;
  ariaLabel?: string;
}

export function ModalShell({
  open, title, onClose, children, footer, maxWidthClassName = "max-w-lg", initialFocusRef, ariaLabel,
}: ModalShellProps) {
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const bodyRef = useRef<HTMLDivElement | null>(null);
  const pointerDownInsideRef = useRef(false);
  const [scrollEdge, setScrollEdge] = useState({ top: false, bottom: false });
  const titleId = useId();
  const reduced = useReducedMotion();

  useFocusTrap(dialogRef, open, initialFocusRef);
  useLayoutEffect(() => (open ? acquireModalOverlay() : undefined), [open]);

  const syncScrollEdge = useCallback(() => {
    const el = bodyRef.current;
    if (!el) return;
    const top = el.scrollTop > 4;
    const bottom = el.scrollTop + el.clientHeight < el.scrollHeight - 4;
    setScrollEdge((prev) => (prev.top === top && prev.bottom === bottom ? prev : { top, bottom }));
  }, []);

  useLayoutEffect(() => { if (open) syncScrollEdge(); }, [open, syncScrollEdge, children]);

  useEffect(() => {
    if (!open || typeof ResizeObserver === "undefined" || !bodyRef.current) return;
    const ro = new ResizeObserver(syncScrollEdge);
    ro.observe(bodyRef.current);
    return () => ro.disconnect();
  }, [open, syncScrollEdge]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || e.defaultPrevented) return;
      if (isSelectDropdownOpen() || document.querySelector('[data-floating-overlay="true"]')) return;
      const top = trapStack[trapStack.length - 1];
      if (top && top.containerRef.current !== dialogRef.current) return;
      e.preventDefault();
      e.stopPropagation();
      onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  const bodyMask =
    scrollEdge.top || scrollEdge.bottom
      ? `linear-gradient(to bottom, ${scrollEdge.top ? "transparent 0, black 12px" : "black 0"}, ${
          scrollEdge.bottom ? "black calc(100% - 14px), transparent 100%" : "black 100%"
        })`
      : undefined;

  if (typeof document === "undefined") return null;

  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div
          key="modal-scrim"
          variants={reduced ? REDUCED_FADE : SCRIM_VARIANTS}
          initial="initial" animate="animate" exit="exit"
          onPointerDown={(e) => { if (e.target === e.currentTarget) pointerDownInsideRef.current = false; }}
          onClick={(e) => {
            const startedInside = pointerDownInsideRef.current;
            pointerDownInsideRef.current = false;
            if (e.target === e.currentTarget && !startedInside && !isSelectBackdropClick()) onClose();
          }}
          className="js-modal-scrim fixed inset-0 z-[100] flex items-center justify-center p-4"
        >
          <motion.div
            ref={dialogRef}
            role="dialog" aria-modal="true" data-modal-overlay="true"
            aria-labelledby={ariaLabel ? undefined : titleId} aria-label={ariaLabel}
            variants={reduced ? REDUCED_FADE : DIALOG_VARIANTS}
            initial="initial" animate="animate" exit="exit"
            onPointerDown={() => { pointerDownInsideRef.current = true; }}
            className={`js-modal-card flex max-h-[min(86dvh,calc(100dvh-116px))] w-full flex-col overflow-hidden rounded-[20px] text-[var(--fg)] ${maxWidthClassName}`}
          >
            <header className="flex shrink-0 items-center justify-between gap-3 border-b border-[var(--line)] px-5 py-3.5">
              <h2 id={titleId} className="min-w-0 truncate text-[16px] font-semibold tracking-[-0.015em] text-[var(--fg)]">
                {title}
              </h2>
              <button
                type="button" onClick={onClose} aria-label="Close dialog"
                className="js-btn-ghost js-press flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px] text-[var(--muted)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring-edge)]"
              >
                <X className="h-4 w-4" strokeWidth={1.9} />
              </button>
            </header>
            <div
              ref={bodyRef}
              onScroll={syncScrollEdge}
              data-scrolled-top={scrollEdge.top ? "true" : "false"}
              data-scrolled-bottom={scrollEdge.bottom ? "true" : "false"}
              style={bodyMask ? { maskImage: bodyMask, WebkitMaskImage: bodyMask } : undefined}
              className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 py-4"
            >
              {children}
            </div>
            {footer && (
              <footer className="flex shrink-0 items-center justify-end gap-2 border-t border-[var(--line)] bg-[var(--surface)] px-5 py-3.5">
                {footer}
              </footer>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  );
}
