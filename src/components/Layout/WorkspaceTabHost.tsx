import { Suspense, lazy, memo, useCallback, useEffect, useState, type CSSProperties } from "react";
import { ResourcesView } from "../Resources/ResourcesView";
import { ErrorBoundary } from "../shared/ErrorBoundary";
import type { AiMailDigestReport, AiMailFetchStep } from "../../lib/aiMailDigest";
import type { CalendarEvent, MailAttachment, MainTab, ToastAction, WorkspaceState } from "../../types";

export type NotifyFn = (msg: string, tone?: "neutral" | "accent" | "danger", action?: ToastAction) => void;
export type ComposeDraftRequest = { toEmail?: string; subject?: string; body?: string; attachments?: MailAttachment[] };
export type CalendarFocusRequest = { eventId?: string; date: string; rev: number; draftEvent?: CalendarEvent };
export type MailFocusRequest = { mailId?: string; accountId?: string | null; rev: number; openImport?: boolean; openDigest?: boolean; composeDraft?: ComposeDraftRequest };

const loadCalendarView = () => import("../Calendar/CalendarView").then((m) => ({ default: m.CalendarView }));
const loadMailView = () => import("../Mail/MailView").then((m) => ({ default: m.MailView }));
const CalendarView = lazy(loadCalendarView);
const MailView = lazy(loadMailView);

export interface WorkspaceTabHostProps {
  activeTab: MainTab;
  leavingTab: MainTab | null;
  animateEnter: boolean;
  viewDir: number;
  state: WorkspaceState;
  activeResourceId: string | null;
  openResourceInEdit: boolean;
  calendarFocus: CalendarFocusRequest | null;
  mailFocus: MailFocusRequest | null;
  newModalTab: MainTab | null;
  reserveFloatingBarSpace?: boolean;
  digestReport?: AiMailDigestReport | null;
  digestFetching?: boolean;
  digestSteps?: ReadonlyArray<AiMailFetchStep>;
  onFetchAllMail?: (opts?: { accountId?: string | null; openDigestView?: boolean }) => Promise<unknown>;
  onScheduleAllDigest?: () => number;
  onBulkImportMailbox?: (files: FileList | File[], accountId?: string | null) => Promise<void>;
  onSelectedMailChange?: (mailId: string | null) => void;
  onCloseNewModal: () => void;
  onSelectResource: (id: string | null, edit?: boolean) => void;
  onOpenResourceById: (resourceId: string, edit?: boolean) => void;
  onOpenMailById: (mailId: string) => void;
  onJumpToCalendar: (dateIso: string, eventId?: string) => void;
  onOpenEventDraft: (draft: CalendarEvent) => void;
  onOpenComposeDraft: (draft: ComposeDraftRequest) => void;
  onNotify: NotifyFn;
}

export const WorkspaceTabHost = memo(function WorkspaceTabHost({
  activeTab,
  leavingTab,
  animateEnter,
  viewDir,
  state,
  activeResourceId,
  openResourceInEdit,
  calendarFocus,
  mailFocus,
  newModalTab,
  reserveFloatingBarSpace = false,
  digestReport = null,
  digestFetching = false,
  digestSteps = [],
  onFetchAllMail,
  onScheduleAllDigest,
  onBulkImportMailbox,
  onSelectedMailChange,
  onCloseNewModal,
  onSelectResource,
  onOpenResourceById,
  onOpenMailById,
  onJumpToCalendar,
  onOpenEventDraft,
  onOpenComposeDraft,
  onNotify,
}: WorkspaceTabHostProps) {
  const handleOpenEvent = useCallback((eventId: string, date: string) => onJumpToCalendar(date, eventId), [onJumpToCalendar]);
  const [visitedTabs, setVisitedTabs] = useState<ReadonlySet<MainTab>>(() => new Set([activeTab]));

  useEffect(() => {
    setVisitedTabs((prev) => {
      if (prev.has(activeTab)) return prev;
      const next = new Set(prev);
      next.add(activeTab);
      return next;
    });
  }, [activeTab]);

  useEffect(() => {
    if (typeof window === "undefined" || typeof navigator === "undefined") return;
    if ((navigator as { connection?: { saveData?: boolean } }).connection?.saveData) return;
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

  const shouldMountTab = (tab: MainTab) => visitedTabs.has(tab) || activeTab === tab || leavingTab === tab;
  const enterStyle = { "--view-shift": viewDir > 0 ? "10px" : viewDir < 0 ? "-10px" : "0px" } as CSSProperties;
  const exitStyle = { "--view-exit-shift": viewDir > 0 ? "-6px" : viewDir < 0 ? "6px" : "0px" } as CSSProperties;

  const slotClass = (tab: MainTab) => {
    if (activeTab === tab) return `${animateEnter ? "js-view-glide " : ""}absolute inset-0 z-[1] h-full w-full bg-[var(--bg)]`;
    if (leavingTab === tab) return "js-view-glide-out pointer-events-none absolute inset-0 z-0 h-full w-full bg-[var(--bg)]";
    return "invisible opacity-0 pointer-events-none [content-visibility:hidden] print:hidden absolute inset-0 -z-10 h-full w-full bg-[var(--bg)]";
  };

  const slotStyle = (tab: MainTab): CSSProperties | undefined =>
    activeTab === tab && animateEnter ? enterStyle : leavingTab === tab ? exitStyle : undefined;

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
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
            openInEdit={openResourceInEdit}
            newModalOpen={newModalTab === "resources"}
            onSelectResource={onSelectResource}
            onCloseNewModal={onCloseNewModal}
            onOpenEvent={handleOpenEvent}
            onOpenMail={onOpenMailById}
            onOpenEventDraft={onOpenEventDraft}
            onOpenComposeDraft={onOpenComposeDraft}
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
                onOpenResource={onOpenResourceById}
                onOpenMail={onOpenMailById}
                onOpenComposeDraft={onOpenComposeDraft}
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
                digestReport={digestReport}
                digestFetching={digestFetching}
                digestSteps={digestSteps}
                onFetchAllMail={onFetchAllMail}
                onScheduleAllDigest={onScheduleAllDigest}
                onBulkImportMailbox={onBulkImportMailbox}
                onSelectedMailChange={onSelectedMailChange}
                onCloseComposeModal={onCloseNewModal}
                onOpenResource={onOpenResourceById}
                onJumpToCalendar={onJumpToCalendar}
                onNotify={onNotify}
              />
            </Suspense>
          )}
        </ErrorBoundary>
      </div>
      </main>
      {reserveFloatingBarSpace && (
        <div aria-hidden="true" className="no-print h-[64px] shrink-0 bg-[var(--bg)]" />
      )}
    </div>
  );
});
