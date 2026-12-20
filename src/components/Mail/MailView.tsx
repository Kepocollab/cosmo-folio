import { memo, useCallback, useMemo, useRef, useState } from "react";
import { useMediaQuery } from "../../hooks/useMediaQuery";
import { refreshAiMailDigestReport, type AiMailDigestReport, type AiMailFetchStep } from "../../lib/aiMailDigest";
import { captureWorkspaceSnapshot } from "../../store/undoHistory";
import { getState, workspaceActions } from "../../store/workspaceStore";
import type {
  CalendarEvent, CalendarPrefs, MailAccount, MailAttachment, MailFilter,
  MailMessage, MailSuggestedEvent, ResourceItem, ToastAction,
} from "../../types";
import { MailAiDigestView } from "./MailAiDigestView";
import type { ComposeDraftData } from "./MailComposeModal";
import { MailHeader } from "./MailHeader";
import { MailModalsHost } from "./MailModalsHost";
import {
  computeMailCounts, filterMailMessages, findMatchingCalendarEvent,
  findSavedResourceForAttachment, resolveMailSuggestedEvents,
} from "./mailHelpers";
import { MailMessageList } from "./MailMessageList";
import { MailReaderPane } from "./MailReaderPane";
import { useMailKeyboardShortcuts, useMailSelectionSync } from "./useMailKeyboardShortcuts";

type NotifyFn = (msg: string, tone?: "neutral" | "accent" | "danger", action?: ToastAction) => void;
type ComposeDraftRequest = { toEmail?: string; subject?: string; body?: string; attachments?: MailAttachment[] };
type MailFocusRequest = { mailId?: string; accountId?: string | null; rev: number; openImport?: boolean; openDigest?: boolean; composeDraft?: ComposeDraftRequest };

export interface MailViewProps {
  accounts: MailAccount[];
  messages: MailMessage[];
  resources: ResourceItem[];
  events: CalendarEvent[];
  calendarPrefs: CalendarPrefs;
  isActive: boolean;
  selectedMailRequest: MailFocusRequest | null;
  composeModalOpen: boolean;
  digestReport?: AiMailDigestReport | null;
  digestFetching?: boolean;
  digestSteps?: ReadonlyArray<AiMailFetchStep>;
  onFetchAllMail?: (opts?: { accountId?: string | null; openDigestView?: boolean }) => Promise<unknown>;
  onScheduleAllDigest?: () => number;
  onBulkImportMailbox?: (files: FileList | File[], accountId?: string | null) => Promise<void>;
  onSelectedMailChange?: (mailId: string | null) => void;
  onCloseComposeModal: () => void;
  onOpenResource: (resourceId: string, edit?: boolean) => void;
  onJumpToCalendar: (dateIso: string, eventId?: string) => void;
  onNotify: NotifyFn;
}

export const MailView = memo(function MailView({
  accounts, messages, resources, events, calendarPrefs, isActive, selectedMailRequest,
  composeModalOpen, digestReport = null, digestFetching = false, digestSteps = [],
  onFetchAllMail, onScheduleAllDigest, onBulkImportMailbox, onSelectedMailChange,
  onCloseComposeModal, onOpenResource, onJumpToCalendar, onNotify,
}: MailViewProps) {
  const [selectedAccountId, setSelectedAccountId] = useState<string | null>(null);
  const [filter, setFilter] = useState<MailFilter>("all");
  const [showArchived, setShowArchived] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedMailId, setSelectedMailId] = useState<string | null>(
    () => messages.find((m) => !m.isArchived)?.id ?? messages[0]?.id ?? null,
  );
  const [mobilePane, setMobilePane] = useState<"list" | "reader">("list");
  const [replyTriggerRev, setReplyTriggerRev] = useState(0);
  const [previewAtt, setPreviewAtt] = useState<MailAttachment | null>(null);
  const [importOpen, setImportOpen] = useState(false);
  const [localComposeOpen, setLocalComposeOpen] = useState(false);
  const [composeDraft, setComposeDraft] = useState<ComposeDraftData | null>(null);
  const [eventEditorOpen, setEventEditorOpen] = useState(false);
  const [eventDraft, setEventDraft] = useState<CalendarEvent | null>(null);
  const [showDigest, setShowDigest] = useState(false);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const isMobileViewport = useMediaQuery("(max-width: 767px)");
  const isComposeOpen = composeModalOpen || localComposeOpen;

  const closeCompose = useCallback(() => { setLocalComposeOpen(false); setComposeDraft(null); if (composeModalOpen) onCloseComposeModal(); }, [composeModalOpen, onCloseComposeModal]);
  const openComposeEmpty = useCallback(() => { setComposeDraft(null); setLocalComposeOpen(true); }, []);
  const openComposeDraft = useCallback((draft: ComposeDraftData) => { setComposeDraft(draft); setLocalComposeOpen(true); }, []);

  const accountsById = useMemo(() => new Map<string, MailAccount>(accounts.map((acc) => [acc.id, acc])), [accounts]);
  const counts = useMemo(() => computeMailCounts(messages, selectedAccountId, showArchived), [messages, selectedAccountId, showArchived]);
  const filteredMessages = useMemo(() => filterMailMessages(messages, { accountId: selectedAccountId, filter, showArchived, query: searchQuery }), [messages, selectedAccountId, filter, showArchived, searchQuery]);
  const selectedMail = useMemo(() => filteredMessages.find((m) => m.id === selectedMailId) ?? null, [filteredMessages, selectedMailId]);

  const handleToggleRead = useCallback((id: string, unread?: boolean) => workspaceActions.toggleMailRead(id, unread), []);
  const handleToggleStar = useCallback((id: string) => workspaceActions.toggleMailStar(id), []);
  const liveDigestReport = useMemo(() => refreshAiMailDigestReport(getState(), digestReport), [digestReport, messages, resources, events]);
  const selectMailIdTracked = useCallback((id: string | null) => { setSelectedMailId(id); onSelectedMailChange?.(id); }, [onSelectedMailChange]);

  useMailSelectionSync({
    messages, filteredMessages, selectedMailId, selectedAccountId, filter, searchQuery, mobilePane,
    selectedMailRequest, onSelectMailId: selectMailIdTracked, onSelectAccountId: setSelectedAccountId,
    onSetFilter: setFilter, onSetShowArchived: setShowArchived, onSetSearchQuery: setSearchQuery,
    onSetMobilePane: setMobilePane, onToggleRead: handleToggleRead,
    onOpenImport: () => setImportOpen(true), onOpenComposeDraft: openComposeDraft, onSetShowDigest: setShowDigest,
  });

  const handleSelectMessage = useCallback((msg: MailMessage) => {
    setShowDigest(false); selectMailIdTracked(msg.id); setMobilePane("reader");
    if (msg.isUnread) workspaceActions.toggleMailRead(msg.id, false);
  }, [selectMailIdTracked]);

  const handleOpenMailFromDigest = useCallback((mailId: string) => {
    const t = messages.find((m) => m.id === mailId);
    if (!t) return;
    setShowDigest(false); setShowArchived(t.isArchived);
    if (selectedAccountId && t.accountId !== selectedAccountId) setSelectedAccountId(null);
    if ((filter === "unread" && !t.isUnread) || (filter === "starred" && !t.isStarred) || (filter === "sent" && !t.labels.includes("Sent"))) setFilter("all");
    if (searchQuery.trim()) setSearchQuery("");
    selectMailIdTracked(t.id); setMobilePane("reader");
    if (t.isUnread) workspaceActions.toggleMailRead(t.id, false);
  }, [messages, selectedAccountId, filter, searchQuery, selectMailIdTracked]);

  const selectNeighbor = useCallback((removedId: string) => {
    const idx = filteredMessages.findIndex((m) => m.id === removedId);
    setSelectedMailId((filteredMessages[idx + 1] ?? filteredMessages[idx - 1])?.id ?? null);
    setMobilePane("list");
  }, [filteredMessages]);

  const handleArchiveToggle = useCallback((msg: MailMessage) => {
    const snapshot = captureWorkspaceSnapshot(getState());
    const ok = msg.isArchived ? workspaceActions.unarchiveMail(msg.id) : workspaceActions.archiveMail(msg.id);
    if (!ok) return;
    selectNeighbor(msg.id);
    onNotify(msg.isArchived ? "Moved back to inbox" : "Message archived", "neutral", { label: "Undo", onClick: () => { if (workspaceActions.restoreWorkspaceSnapshot(snapshot)) onNotify("Undid archive change", "neutral"); } });
  }, [onNotify, selectNeighbor]);

  const handleDeleteMessage = useCallback((msg: MailMessage) => {
    const snapshot = captureWorkspaceSnapshot(getState());
    if (!workspaceActions.deleteMail(msg.id)) return;
    if (msg.id === selectedMailId) selectNeighbor(msg.id);
    onNotify("Message deleted", "neutral", { label: "Undo", onClick: () => { if (workspaceActions.restoreWorkspaceSnapshot(snapshot)) onNotify("Message restored", "neutral"); } });
  }, [selectedMailId, selectNeighbor, onNotify]);

  const handleOpenAddToCalendar = useCallback((mail: MailMessage, suggested?: MailSuggestedEvent) => {
    setEventDraft(workspaceActions.buildEventDraftFromMail(mail, suggested));
    setEventEditorOpen(true);
  }, []);

  const handleAddSelectedToCalendar = useCallback((mail: MailMessage) => {
    const suggestedList = resolveMailSuggestedEvents(mail);
    const firstUnscheduled = suggestedList.find((se) => !findMatchingCalendarEvent(mail.id, se, events));
    handleOpenAddToCalendar(mail, firstUnscheduled ?? suggestedList[0]);
  }, [events, handleOpenAddToCalendar]);

  const handleSaveCalendarEvent = useCallback((ev: CalendarEvent): boolean => {
    const snapshot = captureWorkspaceSnapshot(getState());
    if (!workspaceActions.upsertEvent(ev)) return false;
    setEventEditorOpen(false);
    onNotify(`Added "${ev.title}" to Calendar`, "accent", { label: "Undo", onClick: () => { if (workspaceActions.restoreWorkspaceSnapshot(snapshot)) onNotify("Event removed", "neutral"); } });
    return true;
  }, [onNotify]);

  const handleSaveAttachment = useCallback((att: MailAttachment) => {
    if (!selectedMail) return;
    const saved = workspaceActions.saveAttachmentToResources(selectedMail, att);
    if (!saved) return;
    onNotify(`Saved "${saved.title}" to Resources`, "accent", { label: "Open", onClick: () => onOpenResource(saved.id) });
  }, [selectedMail, onOpenResource, onNotify]);

  const handleOpenReply = useCallback(() => { setMobilePane("reader"); setReplyTriggerRev((n) => n + 1); }, []);
  const handleFocusSearch = useCallback(() => {
    if (isMobileViewport) setMobilePane("list");
    window.requestAnimationFrame(() => searchInputRef.current?.focus({ preventScroll: true }));
  }, [isMobileViewport]);

  useMailKeyboardShortcuts({
    isActive, isMobileViewport, mobilePane, filteredMessages, selectedMailId, selectedMail,
    onSelectMailId: setSelectedMailId, onToggleRead: handleToggleRead, onToggleStar: handleToggleStar,
    onOpenReply: handleOpenReply, onOpenCompose: openComposeEmpty, onAddToCalendar: handleAddSelectedToCalendar,
    onArchiveToggle: handleArchiveToggle, onFocusSearch: handleFocusSearch, onBackToList: () => setMobilePane("list"),
  });

  const handleImported = useCallback((imported: MailMessage) => {
    setShowArchived(false); setFilter("all"); setSearchQuery(""); setShowDigest(false);
    if (selectedAccountId && imported.accountId !== selectedAccountId) setSelectedAccountId(null);
    selectMailIdTracked(imported.id); setMobilePane("reader");
    const evCount = imported.suggestedEvents?.length ?? 0;
    const attCount = imported.attachments.length;
    const parts = [evCount > 0 ? `${evCount} event${evCount === 1 ? "" : "s"}` : "", attCount > 0 ? `${attCount} attachment${attCount === 1 ? "" : "s"}` : ""].filter(Boolean);
    onNotify(parts.length > 0 ? `Imported email · ${parts.join(", ")}` : "Imported email", "accent");
  }, [selectedAccountId, selectMailIdTracked, onNotify]);

  const previewSavedId = selectedMail && previewAtt ? (findSavedResourceForAttachment(resources, selectedMail.id, previewAtt)?.id ?? null) : null;

  return (
    <div className="flex h-full min-h-0 w-full flex-col overflow-hidden bg-[var(--bg)]">
      <MailHeader
        accounts={accounts} selectedAccountId={selectedAccountId} showArchived={showArchived}
        archivedCount={counts.archivedCount} unreadCount={counts.unreadInInbox}
        digestFetching={digestFetching} hasDigest={Boolean(liveDigestReport)} showingDigest={showDigest}
        onSelectAccount={setSelectedAccountId}
        onToggleArchived={() => { setShowDigest(false); setShowArchived((prev) => { if (!prev) setFilter("all"); return !prev; }); setMobilePane("list"); }}
        onOpenImport={() => setImportOpen(true)}
        onFetchAllMail={onFetchAllMail ? () => {
          const hadReport = Boolean(liveDigestReport);
          setShowDigest(true);
          void onFetchAllMail({ accountId: selectedAccountId, openDigestView: false }).then((res) => { if (!res && !hadReport) setShowDigest(false); });
        } : undefined}
        onToggleDigest={() => setShowDigest((v) => !v)}
        onMarkAllRead={() => {
          const snapshot = captureWorkspaceSnapshot(getState());
          if (!workspaceActions.markAllRead(selectedAccountId ?? undefined)) return;
          onNotify("All messages marked as read", "neutral", { label: "Undo", onClick: () => { if (workspaceActions.restoreWorkspaceSnapshot(snapshot)) onNotify("Restored unread status", "neutral"); } });
        }}
      />

      {showDigest ? (
        <MailAiDigestView
          report={liveDigestReport} resources={resources} fetching={digestFetching} steps={digestSteps}
          onClose={() => setShowDigest(false)} onJumpToCalendar={onJumpToCalendar} onOpenResource={onOpenResource}
          onRefetch={() => { void onFetchAllMail?.({ accountId: selectedAccountId, openDigestView: false }); }}
          onBulkImportFiles={(files) => { void onBulkImportMailbox?.(files, selectedAccountId); }}
          onScheduleAll={() => { onScheduleAllDigest?.(); }}
          onScheduleOne={(mailId, idx) => { const m = messages.find((x) => x.id === mailId); const ev = liveDigestReport?.events[idx]; if (m && ev) handleOpenAddToCalendar(m, ev.suggested); }}
          onOpenMail={handleOpenMailFromDigest}
        />
      ) : (
      <div className="relative flex min-h-0 flex-1 overflow-hidden">
        <div
          aria-hidden={isMobileViewport && mobilePane === "reader" ? true : undefined}
          inert={isMobileViewport && mobilePane === "reader" ? true : undefined}
          className={`max-md:absolute max-md:inset-0 flex h-full min-h-0 w-full shrink-0 flex-col md:static md:w-[296px] xl:w-[360px] md:translate-x-0 md:opacity-100 md:visible md:pointer-events-auto md:transition-none ${
            mobilePane === "reader"
              ? "max-md:pointer-events-none max-md:invisible max-md:opacity-0 max-md:[transform:translate3d(-16px,0,0)] max-md:[transition:transform_200ms_var(--ease-out),opacity_180ms_var(--ease-out),visibility_0ms_linear_200ms] motion-reduce:max-md:[transform:none] motion-reduce:max-md:[transition:opacity_150ms_ease,visibility_0ms_linear_150ms]"
              : "max-md:pointer-events-auto max-md:visible max-md:opacity-100 max-md:[transform:translate3d(0,0,0)] max-md:[transition:transform_200ms_var(--ease-out),opacity_180ms_var(--ease-out),visibility_0ms_linear_0ms] motion-reduce:max-md:[transform:none] motion-reduce:max-md:[transition:opacity_150ms_ease,visibility_0ms_linear_0ms]"
          }`}
        >
          <MailMessageList
            messages={filteredMessages} accountsById={accountsById} showAccountBadge={selectedAccountId === null}
            showArchived={showArchived} selectedMessageId={selectedMail?.id ?? null} isMobileList={mobilePane === "list"}
            filter={filter} unreadCount={counts.unreadInBucket} starredCount={counts.starredInBucket} sentCount={counts.sentInBucket}
            searchQuery={searchQuery} searchInputRef={searchInputRef} onFilterChange={setFilter} onSearchChange={setSearchQuery}
            onSelectMessage={handleSelectMessage} onArchiveMessage={handleArchiveToggle} onDeleteMessage={handleDeleteMessage}
            onOpenImport={() => setImportOpen(true)} onOpenCompose={openComposeEmpty}
            onResetFilters={() => { setFilter("all"); setSearchQuery(""); }}
          />
        </div>

        <div
          aria-hidden={isMobileViewport && mobilePane === "list" ? true : undefined}
          inert={isMobileViewport && mobilePane === "list" ? true : undefined}
          className={`max-md:absolute max-md:inset-0 flex h-full min-h-0 min-w-0 flex-1 flex-col md:static md:translate-x-0 md:opacity-100 md:visible md:pointer-events-auto md:transition-none ${
            mobilePane === "reader"
              ? "max-md:pointer-events-auto max-md:visible max-md:opacity-100 max-md:[transform:translate3d(0,0,0)] max-md:[transition:transform_220ms_var(--ease-out),opacity_200ms_var(--ease-out),visibility_0ms_linear_0ms] motion-reduce:max-md:[transform:none] motion-reduce:max-md:[transition:opacity_150ms_ease,visibility_0ms_linear_0ms]"
              : "max-md:pointer-events-none max-md:invisible max-md:opacity-0 max-md:[transform:translate3d(20px,0,0)] max-md:[transition:transform_180ms_var(--ease-out),opacity_160ms_var(--ease-out),visibility_0ms_linear_180ms] motion-reduce:max-md:[transform:none] motion-reduce:max-md:[transition:opacity_150ms_ease,visibility_0ms_linear_180ms]"
          }`}
        >
          <MailReaderPane
            message={selectedMail} account={selectedMail ? (accountsById.get(selectedMail.accountId) ?? null) : null}
            resources={resources} events={events} hasVisibleMessages={filteredMessages.length > 0}
            replyTriggerRev={replyTriggerRev} onBack={() => setMobilePane("list")}
            onToggleRead={() => { if (selectedMail) handleToggleRead(selectedMail.id); }}
            onToggleStar={() => { if (selectedMail) handleToggleStar(selectedMail.id); }}
            onToggleArchive={() => { if (selectedMail) handleArchiveToggle(selectedMail); }}
            onDelete={() => { if (selectedMail) handleDeleteMessage(selectedMail); }}
            onSendReply={(body) => {
              if (!selectedMail || !workspaceActions.sendReply(selectedMail.id, body)) return false;
              onNotify("Reply sent", "accent");
              return true;
            }}
            onAddToCalendar={handleOpenAddToCalendar} onJumpToCalendar={onJumpToCalendar}
            onPreviewAttachment={setPreviewAtt} onSaveAttachmentToResources={handleSaveAttachment}
            onOpenResource={onOpenResource} onNotify={onNotify}
          />
        </div>
      </div>
      )}

      <MailModalsHost
        accounts={accounts} resources={resources} calendarPrefs={calendarPrefs} selectedAccountId={selectedAccountId}
        previewAtt={previewAtt} previewSavedId={previewSavedId} importOpen={importOpen}
        isComposeOpen={isComposeOpen} composeDraft={composeDraft} eventEditorOpen={eventEditorOpen} eventDraft={eventDraft}
        onClosePreview={() => setPreviewAtt(null)} onSaveAttachment={handleSaveAttachment} onOpenResource={onOpenResource}
        onCloseImport={() => setImportOpen(false)} onImported={handleImported}
        onCloseCompose={closeCompose} onRestoreComposeDraft={() => setLocalComposeOpen(true)}
        onSaveCalendarEvent={handleSaveCalendarEvent} onCloseEventEditor={() => setEventEditorOpen(false)} onNotify={onNotify}
        onSendNewMail={(input) => {
          const sent = workspaceActions.sendNewMail(input);
          if (!sent) return false;
          closeCompose(); setShowArchived(false); setFilter("all"); setSearchQuery("");
          selectMailIdTracked(sent.id); setMobilePane("reader"); onNotify("Message sent", "accent");
          return true;
        }}
      />
    </div>
  );
});
