import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion, useReducedMotion, type Variants } from "motion/react";
import { ArrowLeft, Calendar, Check, Download, Image as ImageIcon, Mail, Star, Trash2 } from "lucide-react";
import { EASE_OUT } from "../../lib/motion";
import { themeAwareSvgUrl, useIsDarkTheme } from "../../lib/themedSvg";
import { downloadResourceFile } from "../../lib/workspaceBackup";
import type { CalendarEvent, MailMessage, ResourceItem } from "../../types";
import { isSelectDropdownOpen, useFocusTrap } from "../shared/ModalShell";
import { ResourceMarkdownEditor } from "./ResourceMarkdownEditor";
import { ResourceOverflowEventsMenu } from "./ResourceOverflowEventsMenu";
import { ResourceSlideViewer } from "./ResourceSlideViewer";
import { ResourceSpreadsheetViewer } from "./ResourceSpreadsheetViewer";

export interface ResourceReaderOverlayProps {
  resource: ResourceItem | null;
  events: CalendarEvent[];
  messages?: MailMessage[];
  onClose: () => void;
  onUpdate: (id: string, patch: Partial<Pick<ResourceItem, "title" | "content" | "folder" | "tags" | "sheet" | "isFavorite">>) => void;
  onToggleFavorite: (id: string) => void;
  onDelete: (resource: ResourceItem) => void;
  onOpenEvent: (eventId: string, date: string) => void;
  onOpenMail?: (mailId: string) => void;
}

const READER_VARIANTS: Variants = {
  initial: { opacity: 0, y: 10 },
  animate: { opacity: 1, y: 0, transition: { duration: 0.26, ease: EASE_OUT } },
  exit: { opacity: 0, y: 8, transition: { duration: 0.18, ease: EASE_OUT } },
};
const REDUCED_FADE: Variants = {
  initial: { opacity: 0 },
  animate: { opacity: 1, transition: { duration: 0.12 } },
  exit: { opacity: 0, transition: { duration: 0.1 } },
};
const ICON_BTN_CLS =
  "js-btn-ghost js-press flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring-edge)]";

function hasHigherOverlay(self: HTMLElement | null): boolean {
  if (isSelectDropdownOpen()) return true;
  if (document.querySelector('.js-modal-scrim, .js-palette-scrim, [data-floating-overlay="true"]')) return true;
  return Array.from(document.querySelectorAll('[role="dialog"], [aria-modal="true"]')).some(
    (el) => el !== self && !self?.contains(el),
  );
}

export function ResourceReaderOverlay({
  resource, events, messages, onClose, onUpdate, onToggleFavorite, onDelete, onOpenEvent, onOpenMail,
}: ResourceReaderOverlayProps) {
  const overlayRef = useRef<HTMLDivElement | null>(null);
  const backBtnRef = useRef<HTMLButtonElement | null>(null);
  const titleInputRef = useRef<HTMLInputElement | null>(null);
  const cancelTitleRef = useRef(false);
  const downloadTimerRef = useRef<number | null>(null);
  const reduced = useReducedMotion();
  const isDark = useIsDarkTheme();

  const [titleDraft, setTitleDraft] = useState(resource?.title ?? "");
  const [starTick, setStarTick] = useState(0);
  const [downloaded, setDownloaded] = useState(false);
  const [failedImageUrl, setFailedImageUrl] = useState<string | null>(null);

  useFocusTrap(overlayRef, Boolean(resource), backBtnRef);

  useEffect(() => { setTitleDraft(resource?.title ?? ""); }, [resource?.id, resource?.title]);

  useEffect(() => {
    setStarTick(0);
    setDownloaded(false);
    if (downloadTimerRef.current !== null) {
      window.clearTimeout(downloadTimerRef.current);
      downloadTimerRef.current = null;
    }
    return () => {
      if (downloadTimerRef.current !== null) {
        window.clearTimeout(downloadTimerRef.current);
        downloadTimerRef.current = null;
      }
    };
  }, [resource?.id]);

  const handleDownload = (item: ResourceItem) => {
    downloadResourceFile(item);
    setDownloaded(true);
    if (downloadTimerRef.current !== null) window.clearTimeout(downloadTimerRef.current);
    downloadTimerRef.current = window.setTimeout(() => {
      downloadTimerRef.current = null;
      setDownloaded(false);
    }, 1600);
  };

  useEffect(() => {
    if (!resource) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || e.defaultPrevented || hasHigherOverlay(overlayRef.current)) return;
      e.preventDefault();
      e.stopPropagation();
      onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [resource, onClose]);

  const linkedEvents = useMemo(() => {
    if (!resource) return [];
    const idSet = new Set(resource.linkedEventIds ?? []);
    const seen = new Set<string>();
    return events.filter((ev) => {
      if (!(idSet.has(ev.id) || ev.linkedResourceId === resource.id) || seen.has(ev.id)) return false;
      seen.add(ev.id);
      return true;
    });
  }, [events, resource]);

  const commitTitle = (item: ResourceItem) => {
    if (cancelTitleRef.current) { cancelTitleRef.current = false; setTitleDraft(item.title); return; }
    const trimmed = titleDraft.trim();
    if (!trimmed) { setTitleDraft(item.title); return; }
    if (trimmed !== item.title) onUpdate(item.id, { title: trimmed });
  };

  const sourceMail = useMemo(
    () => (resource?.sourceMailId && messages ? messages.find((m) => m.id === resource.sourceMailId) ?? null : null),
    [resource?.sourceMailId, messages],
  );
  const visibleLinkedEvents = linkedEvents.slice(0, 2);
  const overflowLinkedEvents = linkedEvents.slice(2);
  const chipCls = "js-press inline-flex h-7 max-w-[160px] lg:max-w-[220px] shrink-0 cursor-pointer items-center gap-1.5 rounded-full border border-[var(--line)] bg-[var(--surface-alt)] px-2.5 text-[12px] font-medium text-[var(--fg)] transition-colors duration-150 hover:border-[var(--line-strong)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring-edge)]";
  const renderEventChip = (ev: CalendarEvent) => (
    <button key={ev.id} type="button" onClick={() => { onClose(); onOpenEvent(ev.id, ev.date); }} className={chipCls}>
      <Calendar className="h-3.5 w-3.5 shrink-0 text-[var(--muted)]" strokeWidth={1.8} />
      <span className="truncate">{ev.title}</span>
    </button>
  );
  const renderMailChip = () => sourceMail && onOpenMail ? (
    <button key={sourceMail.id} type="button" onClick={() => { onClose(); onOpenMail(sourceMail.id); }} className={chipCls}>
      <Mail className="h-3.5 w-3.5 shrink-0 text-[var(--muted)]" strokeWidth={1.8} />
      <span className="truncate">{sourceMail.subject}</span>
    </button>
  ) : null;
  const hasLinks = visibleLinkedEvents.length > 0 || Boolean(sourceMail && onOpenMail);

  if (typeof document === "undefined") return null;

  return createPortal(
    <AnimatePresence>
      {resource && (
        <motion.div
          key="resource-reader-overlay"
          ref={overlayRef}
          role="dialog"
          aria-modal="true"
          aria-label={resource.title}
          variants={reduced ? REDUCED_FADE : READER_VARIANTS}
          initial="initial"
          animate="animate"
          exit="exit"
          className="fixed inset-0 z-[90] flex flex-col bg-[var(--bg)] text-[var(--fg)]"
        >
            <header className="flex h-12 shrink-0 items-center gap-2 border-b border-[var(--line)] bg-[var(--surface)] px-3 sm:px-5">
              <button
                ref={backBtnRef}
                type="button"
                onClick={onClose}
                aria-label="Back to resources"
                className="js-btn-ghost js-press inline-flex h-8 shrink-0 cursor-pointer items-center gap-1.5 rounded-lg px-2 text-[13.5px] font-medium text-[var(--fg)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring-edge)]"
              >
                <ArrowLeft className="h-4 w-4" strokeWidth={1.9} />
                <span className="hidden sm:inline">Back</span>
              </button>

              <span aria-hidden="true" className="h-4 w-px shrink-0 bg-[var(--line)]" />

              <input
                ref={titleInputRef}
                type="text"
                value={titleDraft}
                aria-label="Resource title"
                onChange={(e) => setTitleDraft(e.target.value)}
                onBlur={() => commitTitle(resource)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    titleInputRef.current?.blur();
                  } else if (e.key === "Escape") {
                    e.preventDefault();
                    e.stopPropagation();
                    cancelTitleRef.current = true;
                    titleInputRef.current?.blur();
                  }
                }}
                className="h-8 min-w-0 flex-1 rounded-lg border-0 bg-transparent px-2 text-[14.5px] font-semibold tracking-[-0.012em] text-[var(--fg)] outline-none transition-colors duration-150 hover:bg-[var(--surface-alt)] focus:bg-[var(--surface-alt)] focus:outline-none focus:shadow-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring-edge)]"
              />

              <div className="flex shrink-0 items-center gap-1">
                {hasLinks && (
                  <div className="mr-1 hidden items-center gap-1.5 md:flex">
                    {renderMailChip()}
                    {visibleLinkedEvents.map(renderEventChip)}
                    <ResourceOverflowEventsMenu
                      events={overflowLinkedEvents}
                      onSelectEvent={(eventId, date) => { onClose(); onOpenEvent(eventId, date); }}
                    />
                  </div>
                )}
                <button type="button" onClick={() => handleDownload(resource)} aria-label="Download resource" title={downloaded ? "Downloaded" : "Download"} className={ICON_BTN_CLS}>
                  {downloaded ? <Check className="js-copy-pop h-4 w-4 text-[var(--ok)]" strokeWidth={2.1} /> : <Download className="h-4 w-4" strokeWidth={1.85} />}
                </button>
                <button type="button" onClick={() => { if (!resource.isFavorite) setStarTick((t) => t + 1); onToggleFavorite(resource.id); }} aria-label={resource.isFavorite ? "Remove from favorites" : "Add to favorites"} aria-pressed={resource.isFavorite} className={ICON_BTN_CLS}>
                  <Star key={starTick} className={`h-4 w-4 ${starTick > 0 ? "js-star-pop" : ""} ${resource.isFavorite ? "fill-[var(--warn)] text-[var(--warn)]" : "text-[var(--muted)]"}`} strokeWidth={1.85} />
                </button>
                <button type="button" onClick={() => onDelete(resource)} aria-label="Delete resource" className={`${ICON_BTN_CLS} hover:text-[var(--danger)]`}>
                  <Trash2 className="h-4 w-4" strokeWidth={1.85} />
                </button>
              </div>
            </header>

            {hasLinks && (
              <div className="flex shrink-0 items-center gap-1.5 overflow-x-auto border-b border-[var(--line)] bg-[var(--surface)] px-3 py-1.5 md:hidden">
                {renderMailChip()}
                {linkedEvents.map(renderEventChip)}
              </div>
            )}

            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain bg-[var(--bg)] px-4 py-6 sm:px-8 sm:py-8">
              {(resource.kind === "note" || resource.kind === "pdf") && (
                <ResourceMarkdownEditor
                  key={resource.id}
                  content={resource.content}
                  kind={resource.kind}
                  fileSizeLabel={resource.fileSizeLabel}
                  onChange={(nextContent) => onUpdate(resource.id, { content: nextContent })}
                />
              )}

              {resource.kind === "spreadsheet" && (
                <ResourceSpreadsheetViewer
                  key={resource.id}
                  title={resource.title}
                  sheet={resource.sheet ?? { columns: ["Item", "Value", "Notes"], rows: [] }}
                  onChange={(nextSheet) => onUpdate(resource.id, { sheet: nextSheet })}
                />
              )}

              {resource.kind === "slides" && (
                <ResourceSlideViewer
                  key={resource.id}
                  slides={resource.slides ?? []}
                  deckTitle={resource.title}
                />
              )}

              {resource.kind === "image" && (
                <div className="mx-auto flex w-full max-w-4xl flex-col items-center gap-4">
                  <div className="js-media-frame w-full overflow-hidden rounded-2xl bg-[var(--surface)] p-2.5">
                    {resource.imageDataUrl && failedImageUrl !== resource.imageDataUrl ? (
                      <img
                        src={themeAwareSvgUrl(resource.imageDataUrl, isDark)}
                        alt={resource.title}
                        onError={() => setFailedImageUrl(resource.imageDataUrl ?? null)}
                        className="mx-auto max-h-[calc(100vh-12rem)] w-auto max-w-full rounded-[6px] object-contain"
                      />
                    ) : (
                      <div className="flex h-64 flex-col items-center justify-center gap-2 rounded-[6px] bg-[var(--surface-alt)] text-[14px] text-[var(--muted)]">
                        <ImageIcon className="h-6 w-6 text-[var(--muted)]/80" strokeWidth={1.65} />
                        <span>
                          {resource.imageDataUrl ? "Could not load image preview." : "No image preview available."}
                        </span>
                      </div>
                    )}
                  </div>
                  {resource.content && (
                    <p className="max-w-[68ch] text-center text-[14px] leading-[1.6] text-[var(--muted)]">
                      {resource.content}
                    </p>
                  )}
                </div>
              )}
            </div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  );
}
