import { Fragment, memo, useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { Search, X } from "lucide-react";
import { DIALOG_VARIANTS, REDUCED_FADE, SCRIM_VARIANTS } from "../../lib/motion";
import { acquireModalOverlay } from "../../lib/overlayState";
import type { CalendarEvent, MailMessage, MainTab, ResourceItem, ThemeMode } from "../../types";
import { AnimatedBanner } from "../shared/AnimatedBanner";
import { useFocusTrap } from "../shared/ModalShell";
import { buildPaletteResults, PaletteResultRow, type PaletteActionId, type PaletteEntry } from "./commandPaletteHelpers";

export interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
  theme: ThemeMode;
  resources: ReadonlyArray<ResourceItem>;
  events: ReadonlyArray<CalendarEvent>;
  messages: ReadonlyArray<MailMessage>;
  onNavigateTab: (tab: MainTab) => void;
  onRunAction: (actionId: PaletteActionId) => void;
  onQuickCreateEvent: (event: CalendarEvent) => void;
  onSelectResource: (resourceId: string) => void;
  onSelectEvent: (eventId: string) => void;
  onSelectMessage: (messageId: string) => void;
}

export const CommandPalette = memo(function CommandPalette({
  open, onClose, theme, resources, events, messages,
  onNavigateTab, onRunAction, onQuickCreateEvent, onSelectResource, onSelectEvent, onSelectMessage,
}: CommandPaletteProps) {
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const [scrollFade, setScrollFade] = useState({ top: false, bottom: false });
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const listRef = useRef<HTMLDivElement | null>(null);
  const itemsWrapRef = useRef<HTMLDivElement | null>(null);
  const highlightRef = useRef<HTMLSpanElement | null>(null);
  const rowRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const highlightReadyRef = useRef(false);
  const prevQueryRef = useRef(query);
  const idPrefix = useId();
  const listboxId = `${idPrefix}-listbox`;
  const reduced = useReducedMotion();

  useFocusTrap(dialogRef, open, inputRef);
  useLayoutEffect(() => (open ? acquireModalOverlay() : undefined), [open]);

  useEffect(() => {
    if (!open) { highlightReadyRef.current = false; return; }
    setQuery(""); setActiveIndex(0); highlightReadyRef.current = false;
    const raf = window.requestAnimationFrame(() => { highlightReadyRef.current = true; });
    return () => window.cancelAnimationFrame(raf);
  }, [open]);

  const results = useMemo<PaletteEntry[]>(
    () => buildPaletteResults(query, resources, events, messages, theme),
    [query, resources, events, messages, theme],
  );
  const safeActiveIndex = results.length > 0 ? Math.min(activeIndex, results.length - 1) : -1;
  const activeDescendantId = safeActiveIndex >= 0 ? `${idPrefix}-opt-${safeActiveIndex}` : undefined;
  const isEmptyQuery = query.trim().length === 0;

  useEffect(() => { setActiveIndex(0); }, [query]);

  const syncScrollFade = useCallback(() => {
    const el = listRef.current;
    if (!el) return;
    const top = el.scrollTop > 4;
    const bottom = el.scrollTop + el.clientHeight < el.scrollHeight - 4;
    setScrollFade((prev) => (prev.top === top && prev.bottom === bottom ? prev : { top, bottom }));
  }, []);

  const syncHighlight = useCallback((animate: boolean) => {
    const wrap = itemsWrapRef.current;
    const hl = highlightRef.current;
    const row = safeActiveIndex >= 0 ? rowRefs.current[safeActiveIndex] : null;
    if (!wrap || !hl || !row || row.offsetHeight === 0) { if (hl) hl.style.opacity = "0"; return; }
    const wrapHeight = hl.offsetHeight || wrap.clientHeight;
    const top = Math.max(0, row.offsetTop);
    const bottom = Math.max(0, wrapHeight - (top + row.offsetHeight));
    hl.style.transition = animate && !reduced ? "clip-path 160ms var(--ease-out), opacity 140ms ease" : "none";
    hl.style.clipPath = `inset(${top}px 0px ${bottom}px 0px round 10px)`;
    hl.style.opacity = "1";
  }, [safeActiveIndex, reduced]);

  useLayoutEffect(() => {
    if (!open) return;
    const queryChanged = prevQueryRef.current !== query;
    prevQueryRef.current = query;
    syncHighlight(highlightReadyRef.current && !queryChanged);
    syncScrollFade();
  }, [open, query, results, syncHighlight, syncScrollFade]);

  useEffect(() => {
    if (!open || typeof ResizeObserver === "undefined") return;
    const listEl = listRef.current;
    const wrapEl = itemsWrapRef.current;
    if (!listEl && !wrapEl) return;
    const ro = new ResizeObserver(() => { syncScrollFade(); syncHighlight(false); });
    if (listEl) ro.observe(listEl);
    if (wrapEl) ro.observe(wrapEl);
    return () => ro.disconnect();
  }, [open, results.length, syncScrollFade, syncHighlight]);

  useEffect(() => {
    if (open && safeActiveIndex >= 0) rowRefs.current[safeActiveIndex]?.scrollIntoView({ block: "nearest" });
  }, [safeActiveIndex, open]);

  const executeEntry = useCallback((entry: PaletteEntry) => {
    onClose();
    if (entry.kind === "quick-event") onQuickCreateEvent(entry.event);
    else if (entry.kind === "action") onRunAction(entry.actionId);
    else if (entry.kind === "tab") onNavigateTab(entry.tab);
    else if (entry.kind === "resource") onSelectResource(entry.itemId);
    else if (entry.kind === "event") onSelectEvent(entry.itemId);
    else onSelectMessage(entry.itemId);
  }, [onClose, onQuickCreateEvent, onRunAction, onNavigateTab, onSelectResource, onSelectEvent, onSelectMessage]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") { event.preventDefault(); onClose(); return; }
      if (results.length === 0) return;
      if (event.key === "ArrowDown") { event.preventDefault(); setActiveIndex((prev) => (prev + 1) % results.length); }
      else if (event.key === "ArrowUp") { event.preventDefault(); setActiveIndex((prev) => (prev - 1 + results.length) % results.length); }
      else if (event.key === "Enter" && event.target === inputRef.current) {
        const current = safeActiveIndex >= 0 ? results[safeActiveIndex] : undefined;
        if (current) { event.preventDefault(); executeEntry(current); }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, results, safeActiveIndex, executeEntry, onClose]);

  const listMask = scrollFade.top || scrollFade.bottom
    ? `linear-gradient(to bottom, ${scrollFade.top ? "transparent 0, black 8px" : "black 0"}, ${scrollFade.bottom ? "black calc(100% - 8px), transparent 100%" : "black 100%"})`
    : undefined;

  if (typeof document === "undefined") return null;

  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div
          key="command-palette-scrim" variants={reduced ? REDUCED_FADE : SCRIM_VARIANTS}
          initial="initial" animate="animate" exit="exit" onClick={onClose}
          className="js-palette-scrim fixed inset-0 z-[120] flex items-start justify-center px-3 pt-[9vh] sm:px-4 sm:pt-[12vh]"
        >
          <motion.div
            ref={dialogRef} role="dialog" aria-modal="true" aria-label="Command palette" data-modal-overlay="true"
            variants={reduced ? REDUCED_FADE : DIALOG_VARIANTS} initial="initial" animate="animate" exit="exit"
            onClick={(event) => event.stopPropagation()}
            className="js-palette-card flex max-h-[min(614px,82vh)] w-full max-w-[560px] flex-col overflow-hidden rounded-[16px]"
          >
            <div className="flex shrink-0 items-center gap-2.5 border-b border-[var(--line)] px-4 py-3">
              <Search className="h-4 w-4 shrink-0 text-[var(--muted)]" strokeWidth={1.8} />
              <input
                ref={inputRef} type="text" role="combobox" aria-expanded={true} aria-controls={listboxId}
                aria-autocomplete="list" aria-activedescendant={activeDescendantId}
                value={query} onChange={(event) => setQuery(event.target.value)}
                placeholder="Search or create event (e.g. Lab Fri 2pm)…" aria-label="Search workspace"
                className="min-w-0 flex-1 bg-transparent text-[15px] text-[var(--fg)] placeholder:text-[var(--muted)] outline-none focus:outline-none focus:[box-shadow:none] focus-visible:[box-shadow:none]"
              />
              <AnimatedBanner show={query.length > 0} bannerKey="palette-clear" variant="pill" className="shrink-0">
                <button
                  type="button" onClick={() => { setQuery(""); inputRef.current?.focus(); }} aria-label="Clear search"
                  className="js-btn-ghost inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg"
                >
                  <X className="h-3.5 w-3.5" strokeWidth={1.8} />
                </button>
              </AnimatedBanner>
              <kbd className="js-kbd hidden sm:inline-flex">Esc</kbd>
            </div>

            <div
              ref={listRef} id={listboxId} role="listbox" aria-label="Search results" onScroll={syncScrollFade}
              style={listMask ? { maskImage: listMask, WebkitMaskImage: listMask } : undefined}
              className="js-scroll-contain flex-1 overflow-y-auto overscroll-contain scroll-py-1.5 p-1.5 pb-2"
            >
              {results.length === 0 ? (
                <div className="js-view-enter flex flex-col items-center justify-center gap-2.5 px-4 py-10 text-center">
                  <p className="text-[13.5px] text-[var(--muted)]">No matches for &ldquo;{query.trim()}&rdquo;</p>
                  <button
                    type="button" onClick={() => { setQuery(""); inputRef.current?.focus(); }}
                    className="js-btn-subtle js-press inline-flex h-8 items-center rounded-lg px-3 text-[12.5px] font-medium"
                  >
                    Clear search
                  </button>
                </div>
              ) : (
                <div ref={itemsWrapRef} className="relative flex flex-col gap-0.5">
                  <span ref={highlightRef} aria-hidden="true" className="pointer-events-none absolute inset-0 bg-[var(--surface-hover)] motion-reduce:transition-none" style={{ opacity: 0 }} />
                  {results.map((entry, idx) => (
                    <Fragment key={entry.id}>
                      {((isEmptyQuery && idx > 0 && results[idx - 1].group !== entry.group) ||
                        (idx > 0 && (results[idx - 1].kind === "quick-event" || entry.kind === "quick-event"))) && (
                        <div className="mx-2 my-1 border-t border-[var(--line)]/70" aria-hidden="true" />
                      )}
                      <PaletteResultRow
                        entry={entry} idx={idx} id={`${idPrefix}-opt-${idx}`} theme={theme}
                        isActive={idx === safeActiveIndex} rowRef={(el) => { rowRefs.current[idx] = el; }}
                        onActivate={() => setActiveIndex(idx)} onSelect={() => executeEntry(entry)}
                      />
                    </Fragment>
                  ))}
                </div>
              )}
            </div>

            <div className="flex shrink-0 items-center justify-between border-t border-[var(--line)] px-4 py-2 text-[11.5px] text-[var(--muted)]">
              <span>↑↓ Navigate · ↵ Run</span>
              <span className="tabular-nums">{results.length} {results.length === 1 ? "result" : "results"}</span>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  );
});
