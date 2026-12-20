import { useEffect, useRef } from "react";
import type { MailAttachment, MailFilter, MailMessage } from "../../types";
import { hasFloatingOverlay } from "../shared/ModalShell";
import { isEditableTarget } from "./mailHelpers";

export type MailFocusRequestData = {
  mailId?: string;
  accountId?: string | null;
  rev: number;
  openImport?: boolean;
  openDigest?: boolean;
  composeDraft?: {
    toEmail?: string;
    subject?: string;
    body?: string;
    attachments?: MailAttachment[];
  };
};

export interface UseMailSelectionSyncOptions {
  messages: MailMessage[];
  filteredMessages: MailMessage[];
  selectedMailId: string | null;
  selectedAccountId: string | null;
  filter: MailFilter;
  searchQuery: string;
  mobilePane: "list" | "reader";
  selectedMailRequest: MailFocusRequestData | null;
  onSelectMailId: (id: string | null) => void;
  onSelectAccountId: (id: string | null) => void;
  onSetFilter: (filter: MailFilter) => void;
  onSetShowArchived: (archived: boolean) => void;
  onSetSearchQuery: (query: string) => void;
  onSetMobilePane: (pane: "list" | "reader") => void;
  onToggleRead: (id: string, unread?: boolean) => void;
  onOpenImport: () => void;
  onOpenComposeDraft: (draft: NonNullable<MailFocusRequestData["composeDraft"]>) => void;
  onSetShowDigest?: (open: boolean) => void;
}

/** Keep mail selection synchronized with external open/import/compose requests and filters. */
export function useMailSelectionSync({
  messages,
  filteredMessages,
  selectedMailId,
  selectedAccountId,
  filter,
  searchQuery,
  mobilePane,
  selectedMailRequest,
  onSelectMailId,
  onSelectAccountId,
  onSetFilter,
  onSetShowArchived,
  onSetSearchQuery,
  onSetMobilePane,
  onToggleRead,
  onOpenImport,
  onOpenComposeDraft,
  onSetShowDigest,
}: UseMailSelectionSyncOptions): void {
  const lastRequestRevRef = useRef(-1);

  useEffect(() => {
    if (!selectedMailRequest || selectedMailRequest.rev === lastRequestRevRef.current) return;
    lastRequestRevRef.current = selectedMailRequest.rev;

    if (selectedMailRequest.accountId !== undefined) {
      onSelectAccountId(selectedMailRequest.accountId);
      onSetShowArchived(false);
    }
    if (typeof selectedMailRequest.openDigest === "boolean") {
      onSetShowDigest?.(selectedMailRequest.openDigest);
    }
    if (selectedMailRequest.openImport) {
      onOpenImport();
    }
    if (selectedMailRequest.composeDraft) {
      onOpenComposeDraft(selectedMailRequest.composeDraft);
    }
    if (!selectedMailRequest.mailId) return;
    onSetShowDigest?.(false);

    const target = messages.find((m) => m.id === selectedMailRequest.mailId);
    if (!target) return;
    onSetShowArchived(target.isArchived);
    if (selectedAccountId && target.accountId !== selectedAccountId) onSelectAccountId(null);
    if (
      (filter === "unread" && !target.isUnread) ||
      (filter === "starred" && !target.isStarred) ||
      (filter === "sent" && !target.labels.includes("Sent"))
    ) {
      onSetFilter("all");
    }
    if (searchQuery.trim()) onSetSearchQuery("");
    onSelectMailId(target.id);
    onSetMobilePane("reader");
    if (target.isUnread) onToggleRead(target.id, false);
  }, [
    selectedMailRequest,
    messages,
    selectedAccountId,
    filter,
    searchQuery,
    onSelectMailId,
    onSelectAccountId,
    onSetFilter,
    onSetShowArchived,
    onSetSearchQuery,
    onSetMobilePane,
    onToggleRead,
    onOpenImport,
    onOpenComposeDraft,
    onSetShowDigest,
  ]);

  useEffect(() => {
    if (filteredMessages.length === 0) {
      if (selectedMailId !== null) onSelectMailId(null);
      if (mobilePane === "reader") onSetMobilePane("list");
      return;
    }
    if (!selectedMailId || !filteredMessages.some((m) => m.id === selectedMailId)) {
      onSelectMailId(filteredMessages[0].id);
    }
  }, [filteredMessages, selectedMailId, mobilePane, onSelectMailId, onSetMobilePane]);
}

export interface UseMailKeyboardShortcutsOptions {
  isActive: boolean;
  isMobileViewport: boolean;
  mobilePane: "list" | "reader";
  filteredMessages: MailMessage[];
  selectedMailId: string | null;
  selectedMail: MailMessage | null;
  onSelectMailId: (id: string) => void;
  onToggleRead: (id: string, unread?: boolean) => void;
  onToggleStar: (id: string) => void;
  onOpenReply: () => void;
  onOpenCompose: () => void;
  onAddToCalendar: (mail: MailMessage) => void;
  onArchiveToggle: (mail: MailMessage) => void;
  onFocusSearch: () => void;
  onBackToList: () => void;
}

/** Keyboard navigation (`j`/`k`, `r`, `e`, `a`, `c`, `s`, `u`, `/`, mobile `Escape`). */
export function useMailKeyboardShortcuts({
  isActive,
  isMobileViewport,
  mobilePane,
  filteredMessages,
  selectedMailId,
  selectedMail,
  onSelectMailId,
  onToggleRead,
  onToggleStar,
  onOpenReply,
  onOpenCompose,
  onAddToCalendar,
  onArchiveToggle,
  onFocusSearch,
  onBackToList,
}: UseMailKeyboardShortcutsOptions): void {
  useEffect(() => {
    if (!isActive) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || e.defaultPrevented || hasFloatingOverlay() || isEditableTarget(e.target)) {
        return;
      }
      if (e.key === "Escape" && isMobileViewport && mobilePane === "reader") {
        e.preventDefault();
        onBackToList();
        return;
      }
      const key = e.key.toLowerCase();
      if (key === "j" || e.key === "ArrowDown" || key === "k" || e.key === "ArrowUp") {
        if (filteredMessages.length === 0) return;
        e.preventDefault();
        const curIdx = filteredMessages.findIndex((m) => m.id === selectedMailId);
        const down = key === "j" || e.key === "ArrowDown";
        const nextMsg =
          filteredMessages[
            down
              ? Math.min(filteredMessages.length - 1, curIdx + 1)
              : Math.max(0, curIdx <= 0 ? 0 : curIdx - 1)
          ];
        if (nextMsg) {
          onSelectMailId(nextMsg.id);
          const skipAutoRead = isMobileViewport && mobilePane === "list";
          if (!skipAutoRead && nextMsg.isUnread) onToggleRead(nextMsg.id, false);
        }
        return;
      }
      if (e.key === "/") {
        e.preventDefault();
        onFocusSearch();
      } else if (key === "c") {
        e.preventDefault();
        onOpenCompose();
      } else if (key === "a" && selectedMail) {
        e.preventDefault();
        onAddToCalendar(selectedMail);
      } else if (key === "s" && selectedMail) {
        e.preventDefault();
        onToggleStar(selectedMail.id);
      } else if (key === "u" && selectedMail) {
        e.preventDefault();
        onToggleRead(selectedMail.id);
      } else if (key === "r" && selectedMail) {
        e.preventDefault();
        onOpenReply();
      } else if (key === "e" && selectedMail) {
        e.preventDefault();
        onArchiveToggle(selectedMail);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    isActive,
    isMobileViewport,
    mobilePane,
    filteredMessages,
    selectedMailId,
    selectedMail,
    onSelectMailId,
    onToggleRead,
    onToggleStar,
    onOpenReply,
    onOpenCompose,
    onAddToCalendar,
    onArchiveToggle,
    onFocusSearch,
    onBackToList,
  ]);
}
