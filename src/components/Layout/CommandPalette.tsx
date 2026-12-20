import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion, useReducedMotion, type Variants } from "motion/react";
import {
  ArrowRight, Calendar, File, FileSpreadsheet, FileText,
  Image, Mail, Presentation, Search, X,
} from "lucide-react";
import { DIALOG_VARIANTS, SCRIM_VARIANTS } from "../../lib/motion";
import type { CalendarEvent, MailMessage, MainTab, ResourceItem, ResourceKind } from "../../types";
import { useFocusTrap } from "../shared/ModalShell";

export interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
  resources: ReadonlyArray<ResourceItem>;
  events: ReadonlyArray<CalendarEvent>;
  messages: ReadonlyArray<MailMessage>;
  onNavigateTab: (tab: MainTab) => void;
  onSelectResource: (resourceId: string) => void;
  onSelectEvent: (eventId: string) => void;
  onSelectMessage: (messageId: string) => void;
}

type PaletteEntry =
  | { id: string; kind: "tab"; group: "Jump"; title: string; meta?: string; shortcut: string; tab: MainTab; score: number }
  | { id: string; kind: "resource"; group: "Resources"; title: string; meta: string; itemId: string; resourceKind: ResourceKind; score: number }
  | { id: string; kind: "event"; group: "Calendar"; title: string; meta: string; itemId: string; score: number }
  | { id: string; kind: "mail"; group: "Mail"; title: string; meta: string; itemId: string; score: number };

const MAX_RESULTS = 12;
const REDUCED_FADE: Variants = {
  initial: { opacity: 0 },
  animate: { opacity: 1, transition: { duration: 0.12 } },
  exit: { opacity: 0, transition: { duration: 0.1 } },
};
const TAB_ACTIONS: ReadonlyArray<{ tab: MainTab; title: string; shortcut: string; keywords: string }> = [
  { tab: "resources", title: "Go to Resources", shortcut: "⌘1", keywords: "resources library notes docs pdf slides sheets images files" },
  { tab: "calendar", title: "Go to Calendar", shortcut: "⌘2", keywords: "calendar schedule events exams deadlines week month agenda" },
  { tab: "mail", title: "Go to Mail", shortcut: "⌘3", keywords: "mail inbox email messages threads replies attachments archive" },
];
const KIND_LABELS: Record<ResourceKind, string> = {
  note: "Note", pdf: "PDF", slides: "Slides", spreadsheet: "Sheet", image: "Image",
};

const toTabEntry = (a: (typeof TAB_ACTIONS)[number], score: number): PaletteEntry => ({
  id: `tab:${a.tab}`, kind: "tab", group: "Jump", title: a.title, shortcut: a.shortcut, tab: a.tab, score,
});
const toResourceEntry = (r: ResourceItem, score: number): PaletteEntry => ({
  id: `res:${r.id}`, kind: "resource", group: "Resources", title: r.title,
  meta: `${r.folder} · ${KIND_LABELS[r.kind]}`, itemId: r.id, resourceKind: r.kind, score,
});
const toEventEntry = (ev: CalendarEvent, score: number): PaletteEntry => ({
  id: `evt:${ev.id}`, kind: "event", group: "Calendar", title: ev.title,
  meta: [ev.date, ev.startTime, ev.location].filter(Boolean).join(" · "), itemId: ev.id, score,
});
const toMailEntry = (m: MailMessage, score: number): PaletteEntry => ({
  id: `mail:${m.id}`, kind: "mail", group: "Mail", title: m.subject,
  meta: [m.fromName, m.isUnread ? "Unread" : "", m.isArchived ? "Archived" : ""].filter(Boolean).join(" · "),
  itemId: m.id, score,
});

function scoreMatch(query: string, primary: string, secondary: string): number {
  const p = primary.toLowerCase();
  if (p.startsWith(query)) return 4;
  if (p.includes(query)) return 3;
  if (secondary.toLowerCase().includes(query)) return 1;
  return 0;
}

function EntryIcon({ entry }: { entry: PaletteEntry }) {
  if (entry.kind === "tab") return <ArrowRight className="h-4 w-4 shrink-0" strokeWidth={1.75} />;
  if (entry.kind === "event") return <Calendar className="h-4 w-4 shrink-0" strokeWidth={1.75} />;
  if (entry.kind === "mail") return <Mail className="h-4 w-4 shrink-0" strokeWidth={1.75} />;
  switch (entry.resourceKind) {
    case "note": return <FileText className="h-4 w-4 shrink-0" strokeWidth={1.75} />;
    case "slides": return <Presentation className="h-4 w-4 shrink-0" strokeWidth={1.75} />;
    case "spreadsheet": return <FileSpreadsheet className="h-4 w-4 shrink-0" strokeWidth={1.75} />;
    case "image": return <Image className="h-4 w-4 shrink-0" strokeWidth={1.75} />;
    case "pdf": return <File className="h-4 w-4 shrink-0" strokeWidth={1.75} />;
  }
}

export function CommandPalette({
  open, onClose, resources, events, messages,
  onNavigateTab, onSelectResource, onSelectEvent, onSelectMessage,
}: CommandPaletteProps) {
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const listRef = useRef<HTMLDivElement | null>(null);
  const idPrefix = useId();
  const listboxId = `${idPrefix}-listbox`;
  const reduced = useReducedMotion();

  useFocusTrap(dialogRef, open, inputRef);

  useEffect(() => {
    if (open) { setQuery(""); setActiveIndex(0); }
  }, [open]);

  const results = useMemo<PaletteEntry[]>(() => {
    const q = query.trim().toLowerCase();

    if (!q) {
      const activeMessages = messages.filter((m) => !m.isArchived);
      return [
        ...TAB_ACTIONS.map((a) => toTabEntry(a, 5)),
        ...resources.slice(0, 3).map((r) => toResourceEntry(r, 3)),
        ...events.slice(0, 3).map((ev) => toEventEntry(ev, 3)),
        ...activeMessages.slice(0, 3).map((m) => toMailEntry(m, 3)),
      ].slice(0, MAX_RESULTS);
    }

    const matches: PaletteEntry[] = [];
    for (const a of TAB_ACTIONS) {
      const s = scoreMatch(q, a.title, a.keywords);
      if (s > 0) matches.push(toTabEntry(a, s + 1));
    }
    for (const r of resources) {
      const s = scoreMatch(q, r.title, `${r.folder} ${KIND_LABELS[r.kind]} ${r.tags.join(" ")} ${r.excerpt}`);
      if (s > 0) matches.push(toResourceEntry(r, s));
    }
    for (const ev of events) {
      const s = scoreMatch(q, ev.title, `${ev.date} ${ev.location ?? ""} ${ev.category} ${ev.notes ?? ""}`);
      if (s > 0) matches.push(toEventEntry(ev, s));
    }
    for (const m of messages) {
      const secondary = `${m.fromName} ${m.fromEmail} ${m.preview} ${m.labels.join(" ")}${m.isArchived ? " archived" : ""}`;
      const s = scoreMatch(q, m.subject, secondary);
      if (s > 0) matches.push(toMailEntry(m, m.isArchived ? s - 0.25 : s));
    }
    matches.sort((a, b) => b.score - a.score);
    return matches.slice(0, MAX_RESULTS);
  }, [query, resources, events, messages]);

  const safeActiveIndex = results.length > 0 ? Math.min(activeIndex, results.length - 1) : -1;
  const activeDescendantId = safeActiveIndex >= 0 ? `${idPrefix}-opt-${safeActiveIndex}` : undefined;

  useEffect(() => { setActiveIndex(0); }, [query]);
  useEffect(() => {
    if (!open || safeActiveIndex < 0) return;
    listRef.current?.querySelector<HTMLElement>(`[data-palette-idx="${safeActiveIndex}"]`)?.scrollIntoView({ block: "nearest" });
  }, [safeActiveIndex, open]);

  const executeEntry = useCallback((entry: PaletteEntry) => {
    onClose();
    if (entry.kind === "tab") onNavigateTab(entry.tab);
    else if (entry.kind === "resource") onSelectResource(entry.itemId);
    else if (entry.kind === "event") onSelectEvent(entry.itemId);
    else onSelectMessage(entry.itemId);
  }, [onClose, onNavigateTab, onSelectResource, onSelectEvent, onSelectMessage]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") { event.preventDefault(); onClose(); return; }
      if (results.length === 0) return;
      if (event.key === "ArrowDown") {
        event.preventDefault();
        setActiveIndex((prev) => (prev + 1) % results.length);
      } else if (event.key === "ArrowUp") {
        event.preventDefault();
        setActiveIndex((prev) => (prev - 1 + results.length) % results.length);
      } else if (event.key === "Enter" && event.target === inputRef.current) {
        const current = safeActiveIndex >= 0 ? results[safeActiveIndex] : undefined;
        if (current) { event.preventDefault(); executeEntry(current); }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, results, safeActiveIndex, executeEntry, onClose]);

  if (typeof document === "undefined") return null;

  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div
          key="command-palette-scrim"
          variants={reduced ? REDUCED_FADE : SCRIM_VARIANTS}
          initial="initial"
          animate="animate"
          exit="exit"
          onClick={onClose}
          className="js-palette-scrim fixed inset-0 z-[120] flex items-start justify-center px-3 pt-[9vh] sm:px-4 sm:pt-[12vh]"
        >
          <motion.div
            ref={dialogRef}
            role="dialog"
            aria-modal="true"
            aria-label="Command palette"
            variants={reduced ? REDUCED_FADE : DIALOG_VARIANTS}
            initial="initial"
            animate="animate"
            exit="exit"
            onClick={(event) => event.stopPropagation()}
            className="js-palette-card flex max-h-[min(540px,78vh)] w-full max-w-[560px] flex-col overflow-hidden rounded-[16px]"
          >
            <div className="flex shrink-0 items-center gap-2.5 border-b border-[var(--line)] px-4 py-3">
              <Search className="h-4 w-4 shrink-0 text-[var(--muted)]" strokeWidth={1.8} />
              <input
                ref={inputRef}
                type="text"
                role="combobox"
                aria-expanded={true}
                aria-controls={listboxId}
                aria-autocomplete="list"
                aria-activedescendant={activeDescendantId}
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Search resources, events, mail, or jump to tab…"
                aria-label="Search workspace"
                className="min-w-0 flex-1 bg-transparent text-[15px] text-[var(--fg)] placeholder:text-[var(--muted)] outline-none focus:outline-none focus:ring-0"
              />
              {query.length > 0 && (
                <button
                  type="button"
                  onClick={() => { setQuery(""); inputRef.current?.focus(); }}
                  aria-label="Clear search"
                  className="js-btn-ghost inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg"
                >
                  <X className="h-3.5 w-3.5" strokeWidth={1.8} />
                </button>
              )}
              <kbd className="js-kbd hidden sm:inline-flex">Esc</kbd>
            </div>

            <div
              ref={listRef}
              id={listboxId}
              role="listbox"
              aria-label="Search results"
              className="js-scroll-contain flex-1 overflow-y-auto overscroll-contain p-1.5"
            >
              {results.length === 0 ? (
                <div className="px-4 py-10 text-center text-[13.5px] text-[var(--muted)]">
                  No matches for &ldquo;{query.trim()}&rdquo;
                </div>
              ) : (
                <div className="flex flex-col gap-0.5">
                  {results.map((entry, idx) => {
                    const isActive = idx === safeActiveIndex;
                    return (
                      <button
                        key={entry.id}
                        id={`${idPrefix}-opt-${idx}`}
                        type="button"
                        role="option"
                        tabIndex={-1}
                        aria-selected={isActive}
                        data-palette-idx={idx}
                        onMouseEnter={() => setActiveIndex(idx)}
                        onClick={() => executeEntry(entry)}
                        className={`flex w-full items-center gap-3 rounded-[10px] px-3 py-2 text-left transition-colors duration-150 ${
                          isActive ? "bg-[var(--surface-hover)] text-[var(--fg)]" : "bg-transparent text-[var(--fg)] hover:bg-[var(--surface-alt)]"
                        }`}
                      >
                        <span className={isActive ? "text-[var(--fg)]" : "text-[var(--muted)]"}><EntryIcon entry={entry} /></span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-[13.5px] font-medium leading-snug text-[var(--fg)]">{entry.title}</span>
                          {entry.meta && (
                            <span className="block truncate text-[12px] leading-snug tabular-nums text-[var(--muted)]">{entry.meta}</span>
                          )}
                        </span>
                        {entry.kind === "tab" ? (
                          <kbd className="js-kbd shrink-0">{entry.shortcut}</kbd>
                        ) : (
                          <span className="shrink-0 text-[11.5px] font-medium text-[var(--muted)]">{entry.group}</span>
                        )}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="flex shrink-0 items-center justify-between border-t border-[var(--line)] px-4 py-2 text-[11.5px] text-[var(--muted)]">
              <span>↑↓ Navigate · ↵ Open</span>
              <span className="tabular-nums">
                {results.length} {results.length === 1 ? "result" : "results"}
              </span>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body
  );
}
