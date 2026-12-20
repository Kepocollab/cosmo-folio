import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion, useReducedMotion, type Variants } from "motion/react";
import { CloudDownload, FileText } from "lucide-react";
import type { AiMailDigestReport } from "../../lib/aiMailDigest";
import { EASE_OUT, REDUCED_FADE, SCRIM_VARIANTS } from "../../lib/motion";
import type { CalendarEvent, MailAccount, MailMessage, MainTab, ResourceItem } from "../../types";
import { useFocusTrap } from "../shared/ModalShell";
import { SidebarHeader } from "./SidebarHeader";
import {
  SidebarFavoritesSection, SidebarFoldersSection, SidebarInboxesSection, SidebarUpcomingSection,
  type FolderGroup,
} from "./SidebarSections";

export interface WorkspaceSidebarProps {
  open: boolean;
  pinned: boolean;
  canPin: boolean;
  resources: ReadonlyArray<ResourceItem>;
  events: ReadonlyArray<CalendarEvent>;
  accounts: ReadonlyArray<MailAccount>;
  messages: ReadonlyArray<MailMessage>;
  activeResourceId: string | null;
  digestReport: AiMailDigestReport | null;
  digestFetching: boolean;
  onTogglePin: () => void;
  onClose: () => void;
  onOpenResource: (resourceId: string) => void;
  onJumpToCalendar: (dateIso: string, eventId?: string) => void;
  onOpenInboxAccount: (accountId: string | null) => void;
  onOpenCreate: (tab: MainTab) => void;
  onFetchAllMail: () => void;
  onOpenDigest: () => void;
}

const DRAWER_VARIANTS: Variants = {
  initial: { opacity: 0, x: -24 },
  animate: { opacity: 1, x: 0, transition: { duration: 0.28, ease: EASE_OUT } },
  exit: { opacity: 0, x: -20, transition: { duration: 0.18, ease: EASE_OUT } },
};

export const WorkspaceSidebar = memo(function WorkspaceSidebar({
  open, pinned, canPin, resources, events, accounts, messages, activeResourceId,
  digestReport, digestFetching, onTogglePin, onClose, onOpenResource, onJumpToCalendar,
  onOpenInboxAccount, onOpenCreate, onFetchAllMail, onOpenDigest,
}: WorkspaceSidebarProps) {
  const reduced = useReducedMotion();
  const isPinnedLayout = pinned && canPin;
  const isOverlayDrawer = open && !isPinnedLayout;
  const drawerRef = useRef<HTMLElement | null>(null);
  const [expandedFolders, setExpandedFolders] = useState<Record<string, boolean>>({});

  useFocusTrap(drawerRef, isOverlayDrawer);

  useEffect(() => {
    if (!isOverlayDrawer) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      if (document.querySelector('[data-modal-overlay="true"], [role="menu"]')) return;
      e.preventDefault();
      e.stopPropagation();
      onClose();
    };
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [isOverlayDrawer, onClose]);

  const favorites = useMemo(() => (open ? resources.filter((r) => r.isFavorite) : []), [open, resources]);
  const folders = useMemo<FolderGroup[]>(() => {
    if (!open) return [];
    const map = new Map<string, ResourceItem[]>();
    for (const r of resources) {
      const key = r.folder.trim() || "General";
      const list = map.get(key) ?? [];
      list.push(r);
      map.set(key, list);
    }
    return Array.from(map.entries()).sort(([a], [b]) => a.localeCompare(b)).map(([name, items]) => ({ name, items }));
  }, [open, resources]);

  const upcomingEvents = useMemo(
    () => (open ? [...events].filter((e) => e.status !== "done").sort((a, b) => a.date.localeCompare(b.date)) : []),
    [open, events],
  );
  const pdfAttachmentCount = useMemo(
    () => (open ? messages.filter((m) => !m.isArchived).reduce((acc, m) => acc + m.attachments.length, 0) : 0),
    [open, messages],
  );

  const toggleFolder = useCallback((name: string) => {
    setExpandedFolders((prev) => ({ ...prev, [name]: !prev[name] }));
  }, []);

  const handleSelectResource = useCallback((id: string) => {
    onOpenResource(id);
    if (!isPinnedLayout) onClose();
  }, [isPinnedLayout, onClose, onOpenResource]);

  const handleSelectEvent = useCallback((dateIso: string, eventId?: string) => {
    onJumpToCalendar(dateIso, eventId);
    if (!isPinnedLayout) onClose();
  }, [isPinnedLayout, onClose, onJumpToCalendar]);

  const handleSelectInbox = useCallback((accountId: string | null) => {
    onOpenInboxAccount(accountId);
    if (!isPinnedLayout) onClose();
  }, [isPinnedLayout, onClose, onOpenInboxAccount]);

  const sidebarContent = open ? (
    <div className="flex h-full w-full flex-col">
      <SidebarHeader
        open={open} pinned={pinned} canPin={canPin} isPinnedLayout={isPinnedLayout}
        onTogglePin={onTogglePin} onClose={onClose} onOpenCreate={onOpenCreate}
      />
      <div className="js-scroll-contain min-h-0 flex-1 space-y-4 overflow-y-auto px-2.5 py-3">
        <div className="rounded-xl border border-[var(--line)] bg-[var(--surface-alt)] p-2.5">
          <div className="flex items-center justify-between gap-2 text-[12px] font-medium text-[var(--muted)]">
            <span>Mail &amp; PDFs</span>
            <span className="tabular-nums">{pdfAttachmentCount} files</span>
          </div>
          <div className="mt-2 flex items-center gap-1.5">
            <button
              type="button"
              disabled={digestFetching}
              onClick={() => { onFetchAllMail(); if (!isPinnedLayout) onClose(); }}
              className="js-btn-primary js-press inline-flex h-8 min-w-0 flex-1 items-center justify-center gap-1.5 rounded-lg px-2.5 text-[12.5px] font-medium"
            >
              <CloudDownload className="h-3.5 w-3.5 shrink-0" strokeWidth={1.9} />
              <span className="truncate">{digestFetching ? "Fetching…" : "Fetch mail & PDFs"}</span>
            </button>
            {digestReport && (
              <button
                type="button"
                onClick={() => { onOpenDigest(); if (!isPinnedLayout) onClose(); }}
                aria-label="Open AI Digest"
                title="Open AI Digest"
                className="js-btn-subtle js-press inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg"
              >
                <FileText className="h-3.5 w-3.5" strokeWidth={1.85} />
              </button>
            )}
          </div>
        </div>
        <SidebarInboxesSection accounts={accounts} messages={messages} onOpenInboxAccount={handleSelectInbox} />
        <SidebarFavoritesSection favorites={favorites} activeResourceId={activeResourceId} onOpenResource={handleSelectResource} />
        <SidebarFoldersSection
          folders={folders} expandedFolders={expandedFolders} activeResourceId={activeResourceId}
          onToggleFolder={toggleFolder} onOpenResource={handleSelectResource}
        />
        <SidebarUpcomingSection events={upcomingEvents} onJumpToCalendar={handleSelectEvent} />
      </div>
    </div>
  ) : null;

  if (isPinnedLayout) {
    return (
      <AnimatePresence initial={false}>
        {open && (
          <motion.aside
            key="sidebar-pinned"
            aria-label="Workspace sidebar"
            initial={reduced ? { opacity: 0 } : { opacity: 0, x: -16 }}
            animate={reduced ? { opacity: 1 } : { opacity: 1, x: 0 }}
            exit={reduced ? { opacity: 0 } : { opacity: 0, x: -16 }}
            transition={{ duration: reduced ? 0.15 : 0.24, ease: EASE_OUT }}
            className="no-print js-sidebar-surface h-full w-[256px] shrink-0 overflow-hidden"
          >
            {sidebarContent}
          </motion.aside>
        )}
      </AnimatePresence>
    );
  }

  return typeof document !== "undefined"
    ? createPortal(
      <AnimatePresence>
        {isOverlayDrawer && (
          <motion.div
            key="sidebar-scrim"
            variants={reduced ? REDUCED_FADE : SCRIM_VARIANTS}
            initial="initial" animate="animate" exit="exit"
            onClick={onClose}
            className="no-print js-modal-scrim fixed inset-0 z-[75] flex justify-start"
          >
            <motion.aside
              ref={drawerRef}
              role="dialog" aria-modal="true" aria-label="Workspace sidebar" data-floating-overlay="true"
              variants={reduced ? REDUCED_FADE : DRAWER_VARIANTS}
              initial="initial" animate="animate" exit="exit"
              onClick={(e) => e.stopPropagation()}
              className="js-sidebar-drawer-card flex h-full w-[min(286px,84vw)] flex-col overflow-hidden"
            >
              {sidebarContent}
            </motion.aside>
          </motion.div>
        )}
      </AnimatePresence>,
      document.body,
    )
    : null;
});
