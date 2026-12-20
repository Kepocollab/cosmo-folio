import { useEffect, useRef, useState } from "react";
import type { MailFilter, MailMessage } from "../../types";
import { hasFloatingOverlay } from "../shared/ModalShell";
import { isEditableTarget } from "./mailHelpers";

/** Track narrow mobile viewport (`< 768px`) for accessible `inert`/`aria-hidden` pane gating. */
export function useIsMobileViewport(): boolean {
  const [isMobile, setIsMobile] = useState(
    () => typeof window !== "undefined" && Boolean(window.matchMedia?.("(max-width: 767px)").matches),
  );
  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") return;
    const mq = window.matchMedia("(max-width: 767px)");
    const onChange = () => setIsMobile(mq.matches);
    onChange();
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);
  return isMobile;
}

export interface UseMailSelectionSyncOptions {
  messages: MailMessage[];
  filteredMessages: MailMessage[];
  selectedMailId: string | null;
  selectedAccountId: string | null;
  filter: MailFilter;
  searchQuery: string;
  mobilePane: "list" | "reader";
  selectedMailRequest: { mailId: string; rev: number } | null;
  onSelectMailId: (id: string | null) => void;
  onSelectAccountId: (id: string | null) => void;
  onSetFilter: (filter: MailFilter) => void;
  onSetShowArchived: (archived: boolean) => void;
  onSetSearchQuery: (query: string) => void;
  onSetMobilePane: (pane: "list" | "reader") => void;
  onToggleRead: (id: string, unread?: boolean) => void;
}

/** Keep mail selection synchronized with external open requests and active filter results. */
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
}: UseMailSelectionSyncOptions): void {
  const lastRequestRevRef = useRef(-1);

  useEffect(() => {
    if (!selectedMailRequest || selectedMailRequest.rev === lastRequestRevRef.current) return;
    lastRequestRevRef.current = selectedMailRequest.rev;
    const target = messages.find((m) => m.id === selectedMailRequest.mailId);
    if (!target) return;
    onSetShowArchived(target.isArchived);
    if (selectedAccountId && target.accountId !== selectedAccountId) onSelectAccountId(null);
    if ((filter === "unread" && !target.isUnread) || (filter === "starred" && !target.isStarred)) {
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
  filteredMessages: MailMessage[];
  selectedMailId: string | null;
  selectedMail: MailMessage | null;
  onSelectMailId: (id: string) => void;
  onToggleRead: (id: string, unread?: boolean) => void;
  onOpenReply: () => void;
  onArchiveToggle: (mail: MailMessage) => void;
}

/** Keyboard navigation (`j`/`k`/arrows, `r` reply, `e` archive) while Mail workspace is active. */
export function useMailKeyboardShortcuts({
  isActive,
  filteredMessages,
  selectedMailId,
  selectedMail,
  onSelectMailId,
  onToggleRead,
  onOpenReply,
  onArchiveToggle,
}: UseMailKeyboardShortcutsOptions): void {
  useEffect(() => {
    if (!isActive) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || hasFloatingOverlay() || isEditableTarget(e.target)) {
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
          if (nextMsg.isUnread) onToggleRead(nextMsg.id, false);
        }
        return;
      }
      if (key === "r" && selectedMail) {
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
    filteredMessages,
    selectedMailId,
    selectedMail,
    onSelectMailId,
    onToggleRead,
    onOpenReply,
    onArchiveToggle,
  ]);
}
