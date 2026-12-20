import { memo, useCallback, useMemo, useState } from "react";
import type {
  CalendarEvent, CalendarPrefs, MailAccount, MailAttachment,
  MailFilter, MailMessage, ResourceItem,
} from "../../types";
import { EventEditorModal } from "../Calendar/EventEditorModal";
import { MailAttachmentPreviewModal } from "./MailAttachmentPreviewModal";
import { MailComposeModal } from "./MailComposeModal";
import { MailHeader } from "./MailHeader";
import {
  computeMailCounts, filterMailMessages, findSavedResourceForAttachment, todayIsoDate,
} from "./mailHelpers";
import { MailMessageList } from "./MailMessageList";
import { MailReaderPane } from "./MailReaderPane";
import {
  useIsMobileViewport,
  useMailKeyboardShortcuts,
  useMailSelectionSync,
} from "./useMailKeyboardShortcuts";

export interface MailViewProps {
  accounts: MailAccount[];
  messages: MailMessage[];
  resources: ResourceItem[];
  events: CalendarEvent[];
  calendarPrefs: CalendarPrefs;
  isActive: boolean;
  selectedMailRequest: { mailId: string; rev: number } | null;
  composeModalOpen: boolean;
  onCloseComposeModal: () => void;
  onToggleRead: (id: string, unread?: boolean) => void;
  onToggleStar: (id: string) => void;
  onArchiveMail: (id: string) => void;
  onUnarchiveMail: (id: string) => void;
  onDeleteMail: (mail: MailMessage) => void;
  onSendReply: (mailId: string, body: string) => void;
  onSendNewMail: (input: { accountId: string; toEmail: string; subject: string; body: string }) => MailMessage;
  onMarkAllRead: (accountId?: string) => void;
  onSaveAttachmentToResources: (mail: MailMessage, att: MailAttachment, folder?: string) => ResourceItem;
  onBuildEventDraft: (mail: MailMessage) => CalendarEvent;
  onUpsertEvent: (ev: CalendarEvent) => void;
  onOpenResource: (resourceId: string) => void;
  onJumpToCalendar: (dateIso: string, eventId?: string) => void;
  onNotify: (msg: string, tone?: "neutral" | "accent" | "danger") => void;
}

export const MailView = memo(function MailView({
  accounts, messages, resources, events, calendarPrefs, isActive, selectedMailRequest,
  composeModalOpen, onCloseComposeModal, onToggleRead, onToggleStar,
  onArchiveMail, onUnarchiveMail, onDeleteMail, onSendReply, onSendNewMail,
  onMarkAllRead, onSaveAttachmentToResources, onBuildEventDraft,
  onUpsertEvent, onOpenResource, onJumpToCalendar, onNotify,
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
  const [eventEditorOpen, setEventEditorOpen] = useState(false);
  const [eventDraft, setEventDraft] = useState<CalendarEvent | null>(null);
  const isMobileViewport = useIsMobileViewport();

  const accountsById = useMemo(
    () => new Map<string, MailAccount>(accounts.map((acc) => [acc.id, acc])),
    [accounts],
  );
  const counts = useMemo(
    () => computeMailCounts(messages, selectedAccountId, showArchived),
    [messages, selectedAccountId, showArchived],
  );
  const filteredMessages = useMemo(
    () => filterMailMessages(messages, { accountId: selectedAccountId, filter, showArchived, query: searchQuery }),
    [messages, selectedAccountId, filter, showArchived, searchQuery],
  );
  const selectedMail = useMemo(
    () => filteredMessages.find((m) => m.id === selectedMailId) ?? null,
    [filteredMessages, selectedMailId],
  );

  useMailSelectionSync({
    messages, filteredMessages, selectedMailId, selectedAccountId, filter, searchQuery, mobilePane,
    selectedMailRequest, onSelectMailId: setSelectedMailId, onSelectAccountId: setSelectedAccountId,
    onSetFilter: setFilter, onSetShowArchived: setShowArchived, onSetSearchQuery: setSearchQuery,
    onSetMobilePane: setMobilePane, onToggleRead,
  });

  const handleSelectMessage = useCallback((msg: MailMessage) => {
    setSelectedMailId(msg.id);
    setMobilePane("reader");
    if (msg.isUnread) onToggleRead(msg.id, false);
  }, [onToggleRead]);

  const selectNeighbor = useCallback((removedId: string) => {
    const idx = filteredMessages.findIndex((m) => m.id === removedId);
    setSelectedMailId((filteredMessages[idx + 1] ?? filteredMessages[idx - 1])?.id ?? null);
    setMobilePane("list");
  }, [filteredMessages]);

  const handleArchiveToggle = useCallback((msg: MailMessage) => {
    selectNeighbor(msg.id);
    if (msg.isArchived) {
      onUnarchiveMail(msg.id);
      onNotify("Moved back to inbox");
    } else {
      onArchiveMail(msg.id);
    }
  }, [onArchiveMail, onUnarchiveMail, onNotify, selectNeighbor]);

  const handleDeleteMessage = useCallback((msg: MailMessage) => {
    if (msg.id === selectedMailId) selectNeighbor(msg.id);
    onDeleteMail(msg);
  }, [onDeleteMail, selectedMailId, selectNeighbor]);

  const handleOpenAddToCalendar = useCallback((mail: MailMessage) => {
    setEventDraft(onBuildEventDraft(mail));
    setEventEditorOpen(true);
  }, [onBuildEventDraft]);

  const handleSaveCalendarEvent = useCallback((ev: CalendarEvent) => {
    onUpsertEvent(ev);
    setEventEditorOpen(false);
    onNotify(`Added "${ev.title}" to Calendar`, "accent");
    onJumpToCalendar(ev.date, ev.id);
  }, [onUpsertEvent, onNotify, onJumpToCalendar]);

  const handleSaveAttachment = useCallback((att: MailAttachment) => {
    if (!selectedMail) return;
    const saved = onSaveAttachmentToResources(selectedMail, att);
    onNotify(`Saved "${saved.title}" to Resources`, "accent");
  }, [selectedMail, onSaveAttachmentToResources, onNotify]);

  const handleOpenReply = useCallback(() => {
    setMobilePane("reader");
    setReplyTriggerRev((n) => n + 1);
  }, []);

  useMailKeyboardShortcuts({
    isActive, filteredMessages, selectedMailId, selectedMail,
    onSelectMailId: setSelectedMailId, onToggleRead,
    onOpenReply: handleOpenReply, onArchiveToggle: handleArchiveToggle,
  });

  const previewSavedId = selectedMail && previewAtt
    ? (findSavedResourceForAttachment(resources, selectedMail.id, previewAtt)?.id ?? null)
    : null;

  return (
    <div className="flex h-full min-h-0 w-full flex-col overflow-hidden bg-[var(--bg)]">
      <MailHeader
        accounts={accounts}
        selectedAccountId={selectedAccountId}
        showArchived={showArchived}
        archivedCount={counts.archivedCount}
        unreadCount={counts.unreadInInbox}
        onSelectAccount={setSelectedAccountId}
        onToggleArchived={() => {
          setShowArchived((prev) => { if (!prev) setFilter("all"); return !prev; });
          setMobilePane("list");
        }}
        onMarkAllRead={() => {
          onMarkAllRead(selectedAccountId ?? undefined);
          onNotify("All messages marked as read");
        }}
      />

      <div className="relative flex min-h-0 flex-1 overflow-hidden">
        <div
          aria-hidden={isMobileViewport && mobilePane === "reader" ? true : undefined}
          inert={isMobileViewport && mobilePane === "reader" ? true : undefined}
          className={`max-md:absolute max-md:inset-0 flex h-full min-h-0 w-full shrink-0 flex-col md:static md:w-[320px] lg:w-[376px] md:translate-x-0 md:opacity-100 md:visible md:pointer-events-auto md:transition-none ${
            mobilePane === "reader"
              ? "max-md:pointer-events-none max-md:invisible max-md:opacity-0 max-md:[transform:translate3d(-16px,0,0)] max-md:[transition:transform_200ms_var(--ease-out),opacity_180ms_var(--ease-out),visibility_0ms_linear_200ms] motion-reduce:max-md:[transform:none] motion-reduce:max-md:[transition:opacity_150ms_ease,visibility_0ms_linear_150ms]"
              : "max-md:pointer-events-auto max-md:visible max-md:opacity-100 max-md:[transform:translate3d(0,0,0)] max-md:[transition:transform_200ms_var(--ease-out),opacity_180ms_var(--ease-out),visibility_0ms_linear_0ms] motion-reduce:max-md:[transform:none] motion-reduce:max-md:[transition:opacity_150ms_ease,visibility_0ms_linear_0ms]"
          }`}
        >
          <MailMessageList
            messages={filteredMessages}
            accountsById={accountsById}
            showAccountBadge={selectedAccountId === null}
            showArchived={showArchived}
            selectedMessageId={selectedMail?.id ?? null}
            isMobileList={mobilePane === "list"}
            filter={filter}
            unreadCount={counts.unreadInBucket}
            starredCount={counts.starredInBucket}
            searchQuery={searchQuery}
            onFilterChange={setFilter}
            onSearchChange={setSearchQuery}
            onSelectMessage={handleSelectMessage}
            onDeleteMessage={handleDeleteMessage}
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
            message={selectedMail}
            account={selectedMail ? (accountsById.get(selectedMail.accountId) ?? null) : null}
            resources={resources}
            events={events}
            hasVisibleMessages={filteredMessages.length > 0}
            replyTriggerRev={replyTriggerRev}
            onBack={() => setMobilePane("list")}
            onToggleRead={() => { if (selectedMail) onToggleRead(selectedMail.id); }}
            onToggleStar={() => { if (selectedMail) onToggleStar(selectedMail.id); }}
            onToggleArchive={() => { if (selectedMail) handleArchiveToggle(selectedMail); }}
            onDelete={() => { if (selectedMail) handleDeleteMessage(selectedMail); }}
            onSendReply={(body) => {
              if (!selectedMail) return;
              onSendReply(selectedMail.id, body);
              onNotify("Reply sent", "accent");
            }}
            onAddToCalendar={handleOpenAddToCalendar}
            onJumpToCalendar={onJumpToCalendar}
            onPreviewAttachment={setPreviewAtt}
            onSaveAttachmentToResources={handleSaveAttachment}
            onOpenResource={onOpenResource}
          />
        </div>
      </div>

      <MailAttachmentPreviewModal
        attachment={previewAtt}
        savedResourceId={previewSavedId}
        onClose={() => setPreviewAtt(null)}
        onSaveToResources={handleSaveAttachment}
        onOpenResource={onOpenResource}
      />

      <MailComposeModal
        open={composeModalOpen}
        accounts={accounts}
        defaultAccountId={selectedAccountId ?? accounts[0]?.id ?? ""}
        onClose={onCloseComposeModal}
        onSend={(input) => {
          const sent = onSendNewMail(input);
          onCloseComposeModal();
          setShowArchived(false);
          setFilter("all");
          setSearchQuery("");
          setSelectedMailId(sent.id);
          setMobilePane("reader");
          onNotify("Message sent", "accent");
        }}
      />

      <EventEditorModal
        open={eventEditorOpen}
        mode="create"
        initialEvent={eventDraft}
        defaultDate={eventDraft?.date ?? todayIsoDate()}
        resources={resources}
        weekStartsOn={calendarPrefs.weekStartsOn}
        onSave={handleSaveCalendarEvent}
        onClose={() => setEventEditorOpen(false)}
      />
    </div>
  );
});
