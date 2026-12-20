import { Suspense, lazy, useCallback, useEffect, useState, type CSSProperties } from "react";
import { ResourcesView } from "../Resources/ResourcesView";
import { ErrorBoundary } from "../shared/ErrorBoundary";
import type {
  CalendarEvent,
  CalendarPrefs,
  MailAttachment,
  MailMessage,
  MainTab,
  ResourceItem,
  WorkspaceState,
} from "../../types";

const loadCalendarView = () =>
  import("../Calendar/CalendarView").then((m) => ({ default: m.CalendarView }));
const loadMailView = () =>
  import("../Mail/MailView").then((m) => ({ default: m.MailView }));

const CalendarView = lazy(loadCalendarView);
const MailView = lazy(loadMailView);

export interface WorkspaceTabHostProps {
  activeTab: MainTab;
  leavingTab: MainTab | null;
  animateEnter: boolean;
  viewDir: number;
  state: WorkspaceState;
  activeResourceId: string | null;
  calendarFocus: { eventId?: string; date: string; rev: number } | null;
  mailFocus: { mailId: string; rev: number } | null;
  newModalTab: MainTab | null;
  onCloseNewModal: () => void;
  onSelectResource: (id: string | null) => void;
  onAddResource: (input: Omit<ResourceItem, "id" | "createdAt" | "updatedAt">) => ResourceItem;
  onUpdateResource: (
    id: string,
    patch: Partial<Pick<ResourceItem, "title" | "content" | "folder" | "tags" | "sheet" | "isFavorite">>
  ) => void;
  onToggleResourceFavorite: (id: string) => void;
  onDeleteResource: (resource: ResourceItem) => void;
  onUpsertEvent: (ev: CalendarEvent) => void;
  onUpsertEventsBatch: (batch: CalendarEvent[]) => void;
  onMoveEventDate: (id: string, targetIso: string) => void;
  onMoveTimedEvent: (id: string, targetIso: string, startTime: string, endTime: string) => void;
  onToggleEventDone: (id: string) => void;
  onDeleteEvent: (ev: CalendarEvent) => void;
  onUpdateCalendarPrefs: (next: CalendarPrefs) => void;
  onToggleMailRead: (id: string, unread?: boolean) => void;
  onToggleMailStar: (id: string) => void;
  onArchiveMail: (id: string) => void;
  onUnarchiveMail: (id: string) => void;
  onDeleteMail: (mail: MailMessage) => void;
  onSendReply: (mailId: string, body: string) => void;
  onSendNewMail: (input: { accountId: string; toEmail: string; subject: string; body: string }) => MailMessage;
  onMarkAllRead: (accountId?: string) => void;
  onSaveAttachmentToResources: (mail: MailMessage, att: MailAttachment, folder?: string) => ResourceItem;
  onBuildEventDraft: (mail: MailMessage) => CalendarEvent;
  onOpenResourceById: (resourceId: string) => void;
  onOpenMailById: (mailId: string) => void;
  onJumpToCalendar: (dateIso: string, eventId?: string) => void;
  onNotify: (msg: string, tone?: "neutral" | "accent" | "danger") => void;
}

export function WorkspaceTabHost({
  activeTab,
  leavingTab,
  animateEnter,
  viewDir,
  state,
  activeResourceId,
  calendarFocus,
  mailFocus,
  newModalTab,
  onCloseNewModal,
  onSelectResource,
  onAddResource,
  onUpdateResource,
  onToggleResourceFavorite,
  onDeleteResource,
  onUpsertEvent,
  onUpsertEventsBatch,
  onMoveEventDate,
  onMoveTimedEvent,
  onToggleEventDone,
  onDeleteEvent,
  onUpdateCalendarPrefs,
  onToggleMailRead,
  onToggleMailStar,
  onArchiveMail,
  onUnarchiveMail,
  onDeleteMail,
  onSendReply,
  onSendNewMail,
  onMarkAllRead,
  onSaveAttachmentToResources,
  onBuildEventDraft,
  onOpenResourceById,
  onOpenMailById,
  onJumpToCalendar,
  onNotify,
}: WorkspaceTabHostProps) {
  const handleOpenEvent = useCallback(
    (eventId: string, date: string) => onJumpToCalendar(date, eventId),
    [onJumpToCalendar]
  );

  const [visitedTabs, setVisitedTabs] = useState<ReadonlySet<MainTab>>(
    () => new Set([activeTab])
  );

  useEffect(() => {
    setVisitedTabs((prev) => {
      if (prev.has(activeTab)) return prev;
      const next = new Set(prev);
      next.add(activeTab);
      return next;
    });
  }, [activeTab]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const warmChunks = () => {
      void loadCalendarView();
      void loadMailView();
    };
    const win = window as Window & {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
      cancelIdleCallback?: (id: number) => void;
    };
    if (typeof win.requestIdleCallback === "function") {
      const idleId = win.requestIdleCallback(warmChunks, { timeout: 2500 });
      return () => win.cancelIdleCallback?.(idleId);
    }
    const timerId = window.setTimeout(warmChunks, 900);
    return () => window.clearTimeout(timerId);
  }, []);

  const shouldMountTab = (tab: MainTab) =>
    visitedTabs.has(tab) || activeTab === tab || leavingTab === tab;

  const enterStyle = {
    "--view-shift": viewDir > 0 ? "10px" : viewDir < 0 ? "-10px" : "0px",
  } as CSSProperties;
  const exitStyle = {
    "--view-exit-shift": viewDir > 0 ? "-6px" : viewDir < 0 ? "6px" : "0px",
  } as CSSProperties;

  const slotClass = (tab: MainTab) => {
    if (activeTab === tab) {
      return `${animateEnter ? "js-view-glide " : ""}absolute inset-0 z-[1] h-full w-full bg-[var(--bg)]`;
    }
    if (leavingTab === tab) {
      return "js-view-glide-out pointer-events-none absolute inset-0 z-0 h-full w-full bg-[var(--bg)]";
    }
    return "invisible opacity-0 pointer-events-none [content-visibility:hidden] print:hidden absolute inset-0 -z-10 h-full w-full bg-[var(--bg)]";
  };

  const slotStyle = (tab: MainTab): CSSProperties | undefined =>
    activeTab === tab && animateEnter ? enterStyle : leavingTab === tab ? exitStyle : undefined;

  return (
    <main className="relative min-h-0 flex-1 overflow-hidden">
      <div
        style={slotStyle("resources")}
        aria-hidden={activeTab !== "resources" || undefined}
        inert={activeTab !== "resources" || undefined}
        className={slotClass("resources")}
      >
        <ErrorBoundary variant="panel" resetKey="resources">
          <ResourcesView
            resources={state.resources}
            events={state.events}
            messages={state.messages}
            isActive={activeTab === "resources"}
            activeResourceId={activeResourceId}
            newModalOpen={newModalTab === "resources"}
            onSelectResource={onSelectResource}
            onCloseNewModal={onCloseNewModal}
            onAddResource={onAddResource}
            onUpdateResource={onUpdateResource}
            onToggleFavorite={onToggleResourceFavorite}
            onDeleteResource={onDeleteResource}
            onOpenEvent={handleOpenEvent}
            onOpenMail={onOpenMailById}
            onNotify={onNotify}
          />
        </ErrorBoundary>
      </div>

      <div
        style={slotStyle("calendar")}
        aria-hidden={activeTab !== "calendar" || undefined}
        inert={activeTab !== "calendar" || undefined}
        className={slotClass("calendar")}
      >
        <ErrorBoundary variant="panel" resetKey="calendar">
          {shouldMountTab("calendar") && (
            <Suspense fallback={<div className="h-full w-full bg-[var(--bg)]" aria-hidden="true" />}>
              <CalendarView
                events={state.events}
                resources={state.resources}
                messages={state.messages}
                prefs={state.calendarPrefs}
                isActive={activeTab === "calendar"}
                focusRequest={calendarFocus}
                newModalOpen={newModalTab === "calendar"}
                onCloseNewModal={onCloseNewModal}
                onUpsertEvent={onUpsertEvent}
                onUpsertEventsBatch={onUpsertEventsBatch}
                onMoveEventDate={onMoveEventDate}
                onMoveTimedEvent={onMoveTimedEvent}
                onToggleDone={onToggleEventDone}
                onDeleteEvent={onDeleteEvent}
                onUpdatePrefs={onUpdateCalendarPrefs}
                onOpenResource={onOpenResourceById}
                onOpenMail={onOpenMailById}
                onNotify={onNotify}
              />
            </Suspense>
          )}
        </ErrorBoundary>
      </div>

      <div
        style={slotStyle("mail")}
        aria-hidden={activeTab !== "mail" || undefined}
        inert={activeTab !== "mail" || undefined}
        className={slotClass("mail")}
      >
        <ErrorBoundary variant="panel" resetKey="mail">
          {shouldMountTab("mail") && (
            <Suspense fallback={<div className="h-full w-full bg-[var(--bg)]" aria-hidden="true" />}>
              <MailView
                accounts={state.mailAccounts}
                messages={state.messages}
                resources={state.resources}
                events={state.events}
                calendarPrefs={state.calendarPrefs}
                isActive={activeTab === "mail"}
                selectedMailRequest={mailFocus}
                composeModalOpen={newModalTab === "mail"}
                onCloseComposeModal={onCloseNewModal}
                onToggleRead={onToggleMailRead}
                onToggleStar={onToggleMailStar}
                onArchiveMail={onArchiveMail}
                onUnarchiveMail={onUnarchiveMail}
                onDeleteMail={onDeleteMail}
                onSendReply={onSendReply}
                onSendNewMail={onSendNewMail}
                onMarkAllRead={onMarkAllRead}
                onSaveAttachmentToResources={onSaveAttachmentToResources}
                onBuildEventDraft={onBuildEventDraft}
                onUpsertEvent={onUpsertEvent}
                onOpenResource={onOpenResourceById}
                onJumpToCalendar={onJumpToCalendar}
                onNotify={onNotify}
              />
            </Suspense>
          )}
        </ErrorBoundary>
      </div>
    </main>
  );
}
