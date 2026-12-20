import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { Calendar, CalendarPlus, Check, Link2, Mail } from "lucide-react";
import { CATEGORY_COLOR_MAP } from "../../lib/categoryColors";
import { formatShortDate, todayIso } from "../../lib/isoDate";
import { POPOVER_VARIANTS, REDUCED_POPOVER } from "../../lib/motion";
import { resolveImageExtension, slugifyFilename } from "../../lib/workspaceBackup";
import { getEventResourceIds } from "../../store/workspaceLinks";
import type { CalendarEvent, CalendarCategory, MailAttachment, ResourceItem } from "../../types";
import { ResourceKindIcon } from "./ResourceCardMedia";
import { findBacklinks } from "./wikiLinkHelpers";

export interface ComposeDraftRequest {
  toEmail?: string;
  subject?: string;
  body?: string;
  attachments?: MailAttachment[];
}

export interface ResourceLinksMenuProps {
  resource: ResourceItem;
  allResources?: ResourceItem[];
  events: CalendarEvent[];
  onCloseReader: () => void;
  onOpenResource?: (id: string, edit?: boolean) => void;
  onOpenEventDraft: (draft: CalendarEvent) => void;
  onOpenComposeDraft: (draft: ComposeDraftRequest) => void;
  onLinkEvent: (resourceId: string, eventId: string) => void;
  onUnlinkEvent: (resourceId: string, eventId: string) => void;
}

interface MenuPos {
  top: number;
  left: number;
  width: number;
  maxHeight: number;
}

function inferCategory(folder: string): CalendarCategory {
  const lower = folder.toLowerCase();
  if (/club|robotics|team|society/.test(lower)) return "club";
  if (/aid|pantry|volunteer|community/.test(lower)) return "community";
  if (/personal|home|life/.test(lower)) return "personal";
  return "course";
}

function buildStudyDraft(resource: ResourceItem): CalendarEvent {
  const category = inferCategory(resource.folder);
  return {
    id: `evt-draft-${Date.now().toString(36)}`,
    title: `Study: ${resource.title}`,
    date: todayIso(),
    startTime: "16:00",
    endTime: "17:00",
    category,
    color: CATEGORY_COLOR_MAP[category],
    status: "provisional",
    notes: `${resource.folder}${resource.excerpt ? `\n${resource.excerpt}` : ""}`,
    linkedResourceId: resource.id,
    linkedResourceIds: [resource.id],
  };
}

function buildAttachment(resource: ResourceItem): MailAttachment {
  const base = slugifyFilename(resource.title, "resource");
  const ext =
    resource.kind === "spreadsheet" ? "csv"
      : resource.kind === "pdf" ? "pdf"
        : resource.kind === "image"
          ? (resource.mimeType?.includes("svg") ? "svg" : resolveImageExtension(resource.imageDataUrl ?? "", resource.mimeType))
          : "md";
  return {
    id: `att-${resource.id}`,
    filename: `${base}.${ext}`,
    mimeType: resource.mimeType || (resource.kind === "spreadsheet" ? "text/csv" : resource.kind === "pdf" ? "application/pdf" : "text/markdown"),
    sizeLabel: resource.fileSizeLabel || "12 KB",
    resourceKind: resource.kind,
    previewText: resource.content || resource.excerpt,
    sheet: resource.sheet,
    slides: resource.slides,
    imageDataUrl: resource.imageDataUrl,
  };
}

function computePos(rect: DOMRect): MenuPos {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const width = Math.min(304, Math.max(248, vw - 24));
  const left = Math.min(Math.max(12, rect.right - width), Math.max(12, vw - width - 12));
  const top = Math.max(12, rect.bottom + 8);
  const maxHeight = Math.min(380, Math.max(180, vh - top - 16));
  return { top, left, width, maxHeight };
}

export function ResourceLinksMenu({
  resource, allResources, events, onCloseReader, onOpenResource, onOpenEventDraft, onOpenComposeDraft, onLinkEvent, onUnlinkEvent,
}: ResourceLinksMenuProps) {
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<MenuPos>({ top: 56, left: 16, width: 296, maxHeight: 340 });
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const reduced = useReducedMotion();

  const linkedIdSet = useMemo(() => {
    const ids = new Set(resource.linkedEventIds ?? []);
    for (const ev of events) {
      if (getEventResourceIds(ev).includes(resource.id)) ids.add(ev.id);
    }
    return ids;
  }, [resource.id, resource.linkedEventIds, events]);

  const sortedEvents = useMemo(
    () => [...events].sort((a, b) => {
      const aLinked = linkedIdSet.has(a.id) ? 0 : 1;
      const bLinked = linkedIdSet.has(b.id) ? 0 : 1;
      if (aLinked !== bLinked) return aLinked - bLinked;
      return a.date.localeCompare(b.date);
    }),
    [events, linkedIdSet],
  );

  const backlinks = useMemo(
    () => (allResources && onOpenResource ? findBacklinks(allResources, resource.id, resource.title) : []),
    [allResources, onOpenResource, resource.id, resource.title],
  );

  const closeMenu = useCallback((restoreFocus = false) => {
    menuRef.current?.removeAttribute("data-floating-overlay");
    setOpen(false);
    if (restoreFocus) window.requestAnimationFrame(() => triggerRef.current?.focus());
  }, []);

  const updatePos = useCallback(() => {
    if (triggerRef.current) setPos(computePos(triggerRef.current.getBoundingClientRect()));
  }, []);

  useLayoutEffect(() => {
    if (!open) return;
    updatePos();
    const onResize = () => updatePos();
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, [open, updatePos]);

  useEffect(() => {
    if (!open) return;
    menuRef.current?.setAttribute("data-floating-overlay", "true");
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); closeMenu(true); }
    };
    const onPointerDown = (e: PointerEvent) => {
      const t = e.target as Node | null;
      if (t && !menuRef.current?.contains(t) && !triggerRef.current?.contains(t)) closeMenu(false);
    };
    window.addEventListener("keydown", onKeyDown, true);
    window.addEventListener("pointerdown", onPointerDown, true);
    return () => {
      window.removeEventListener("keydown", onKeyDown, true);
      window.removeEventListener("pointerdown", onPointerDown, true);
      menuRef.current?.removeAttribute("data-floating-overlay");
    };
  }, [open, closeMenu]);

  if (typeof document === "undefined") return null;

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        aria-expanded={open}
        aria-haspopup="dialog"
        aria-label="Links and sharing"
        title="Links & actions"
        onClick={() => (open ? closeMenu(false) : (updatePos(), setOpen(true)))}
        className="js-btn-ghost js-press inline-flex h-8 shrink-0 cursor-pointer items-center gap-1.5 rounded-lg px-2 text-[12.5px] font-medium text-[var(--fg)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring-edge)]"
      >
        <Link2 className="h-3.5 w-3.5 text-[var(--muted)]" strokeWidth={1.9} />
        <span className="hidden sm:inline">Links</span>
      </button>

      {createPortal(
        <AnimatePresence>
          {open && (
            <motion.div
              ref={menuRef}
              key="res-links-menu"
              role="dialog"
              aria-label="Resource links and sharing"
              data-floating-overlay="true"
              variants={reduced ? REDUCED_POPOVER : POPOVER_VARIANTS}
              initial="initial"
              animate="animate"
              exit="exit"
              style={{ top: pos.top, left: pos.left, width: pos.width, maxHeight: pos.maxHeight, transformOrigin: "top right" }}
              className="fixed z-[110] flex flex-col overflow-hidden rounded-xl border border-[var(--line)] bg-[var(--surface)] shadow-[var(--shadow-popover)]"
            >
              <div className="space-y-0.5 border-b border-[var(--line)] p-1.5">
                <button
                  type="button"
                  onClick={() => { closeMenu(false); onCloseReader(); onOpenEventDraft(buildStudyDraft(resource)); }}
                  className="js-row-interactive flex w-full cursor-pointer items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-[13px] font-medium text-[var(--fg)] focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--focus-ring-edge)]"
                >
                  <CalendarPlus className="h-4 w-4 shrink-0 text-[var(--accent)]" strokeWidth={1.85} />
                  <span>Schedule study block</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    closeMenu(false);
                    onCloseReader();
                    onOpenComposeDraft({
                      subject: resource.title,
                      body: `Sharing "${resource.title}" (${resource.folder}):\n\n${resource.excerpt}`,
                      attachments: [buildAttachment(resource)],
                    });
                  }}
                  className="js-row-interactive flex w-full cursor-pointer items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-[13px] font-medium text-[var(--fg)] focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--focus-ring-edge)]"
                >
                  <Mail className="h-4 w-4 shrink-0 text-[var(--muted)]" strokeWidth={1.85} />
                  <span>Share via Mail</span>
                </button>
              </div>

              <div className="flex min-h-0 flex-1 flex-col overflow-y-auto overscroll-contain">
                {backlinks.length > 0 && onOpenResource && (
                  <div className="border-b border-[var(--line)] p-1.5">
                    <div className="px-2 pt-1.5 pb-1 text-[11.5px] font-medium text-[var(--muted)]">
                      Referenced by
                    </div>
                    {backlinks.map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => { closeMenu(false); onOpenResource(item.id, false); }}
                        className="js-row-interactive flex w-full cursor-pointer items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-[12.5px] text-[var(--fg)] focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--focus-ring-edge)]"
                      >
                        <ResourceKindIcon kind={item.kind} className="h-3.5 w-3.5 shrink-0 text-[var(--muted)]" />
                        <span className="min-w-0 flex-1 truncate font-medium" title={item.title}>{item.title}</span>
                        <span className="max-w-[84px] shrink-0 truncate text-[11.5px] text-[var(--muted)]">{item.folder}</span>
                      </button>
                    ))}
                  </div>
                )}
                <div className="p-1.5">
                  <div className="px-2 pt-1.5 pb-1 text-[11.5px] font-medium text-[var(--muted)]">
                    Link to event
                  </div>
                  {sortedEvents.length === 0 ? (
                    <p className="px-2.5 py-3 text-[12.5px] text-[var(--muted)]">No calendar events yet.</p>
                  ) : (
                    sortedEvents.map((ev) => {
                      const isLinked = linkedIdSet.has(ev.id);
                      return (
                        <button
                          key={ev.id}
                          type="button"
                          onClick={() => (isLinked ? onUnlinkEvent(resource.id, ev.id) : onLinkEvent(resource.id, ev.id))}
                          aria-pressed={isLinked}
                          className="js-row-interactive flex w-full cursor-pointer items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-[12.5px] text-[var(--fg)] focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--focus-ring-edge)]"
                        >
                          {isLinked ? (
                            <Check className="h-3.5 w-3.5 shrink-0 text-[var(--accent)]" strokeWidth={2.2} />
                          ) : (
                            <Calendar className="h-3.5 w-3.5 shrink-0 text-[var(--muted)]" strokeWidth={1.75} />
                          )}
                          <span className="min-w-0 flex-1 truncate font-medium" title={ev.title}>{ev.title}</span>
                          <span className="shrink-0 tabular-nums text-[11.5px] text-[var(--muted)]">{formatShortDate(ev.date)}</span>
                        </button>
                      );
                    })
                  )}
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>,
        document.body,
      )}
    </>
  );
}
