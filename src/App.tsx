import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { MotionConfig } from "motion/react";
import { FolioAiDock } from "./components/AiDock/FolioAiDock";
import { AppTopBar } from "./components/Layout/AppTopBar";
import { CommandPalette } from "./components/Layout/CommandPalette";
import type { PaletteActionId } from "./components/Layout/commandPaletteActions";
import { WorkspaceTabHost, type CalendarFocusRequest, type ComposeDraftRequest, type MailFocusRequest, type NotifyFn } from "./components/Layout/WorkspaceTabHost";
import { WorkspaceSidebar } from "./components/Sidebar/WorkspaceSidebar";
import { ErrorBoundary } from "./components/shared/ErrorBoundary";
import { ToastBanner } from "./components/shared/ToastBanner";
import { useAiWorkspaceShell } from "./hooks/useAiWorkspaceShell";
import { useGlobalShortcuts } from "./hooks/useGlobalShortcuts";
import { useMediaQuery } from "./hooks/useMediaQuery";
import { useTheme } from "./hooks/useTheme";
import { useToast } from "./hooks/useToast";
import { useWorkspaceBackupActions } from "./hooks/useWorkspaceBackupActions";
import { todayIso } from "./lib/isoDate";
import { useWorkspaceState, workspaceActions } from "./store/useWorkspaceStore";
import { getState } from "./store/workspaceStore";
import type { CalendarEvent, MainTab } from "./types";

const TAB_ORDER: readonly MainTab[] = ["resources", "calendar", "mail"];
const ACTIVE_TAB_KEY = "cosmo-folio.active-tab";
const VIEW_EXIT_MS = 220;

function readInitialTab(): MainTab {
  if (typeof window === "undefined") return "resources";
  try {
    const raw = window.sessionStorage.getItem(ACTIVE_TAB_KEY);
    if (raw === "resources" || raw === "calendar" || raw === "mail") return raw;
  } catch { /* ignore restricted sessionStorage */ }
  return "resources";
}

export function App() {
  const state = useWorkspaceState();
  const { theme, setTheme, toggleTheme } = useTheme();
  const { toast, showToast, dismissToast, pauseToast, resumeToast } = useToast();
  const isDesktopLayout = useMediaQuery("(min-width: 1024px)");
  const canCoexistRails = useMediaQuery("(min-width: 1280px)");

  const [activeTab, setActiveTab] = useState<MainTab>(readInitialTab);
  const [viewDir, setViewDir] = useState(0);
  const [leavingTab, setLeavingTab] = useState<MainTab | null>(null);
  const [animateEnter, setAnimateEnter] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [newModalTab, setNewModalTab] = useState<MainTab | null>(null);
  const [activeResourceId, setActiveResourceId] = useState<string | null>(null);
  const [openResourceInEdit, setOpenResourceInEdit] = useState(false);
  const [activeMailId, setActiveMailId] = useState<string | null>(null);
  const [calendarFocus, setCalendarFocus] = useState<CalendarFocusRequest | null>(null);
  const [mailFocus, setMailFocus] = useState<MailFocusRequest | null>(null);
  const [floatingDockExpanded, setFloatingDockExpanded] = useState(false);

  const activeTabRef = useRef<MainTab>(activeTab);
  activeTabRef.current = activeTab;
  const leaveTimerRef = useRef<number | null>(null);
  const seqRef = useRef(0);

  const handleNotify = useCallback<NotifyFn>((msg, tone, action) => showToast(msg, { tone, action }), [showToast]);
  useEffect(() => { try { window.sessionStorage.setItem(ACTIVE_TAB_KEY, activeTab); } catch { /* ignore quota */ } }, [activeTab]);
  useEffect(() => () => { if (leaveTimerRef.current !== null) window.clearTimeout(leaveTimerRef.current); }, []);

  useEffect(() => {
    const onStorageError = (event: Event) => {
      const detail = event instanceof CustomEvent && typeof event.detail === "string" && event.detail.trim()
        ? event.detail.trim()
        : "Could not save changes locally.";
      showToast(detail, { tone: "danger" });
    };
    window.addEventListener("folio:storage-error", onStorageError);
    return () => window.removeEventListener("folio:storage-error", onStorageError);
  }, [showToast]);

  const handleNavigateTab = useCallback((next: MainTab) => {
    const prev = activeTabRef.current;
    if (prev === next) return;
    setViewDir(TAB_ORDER.indexOf(next) >= TAB_ORDER.indexOf(prev) ? 1 : -1);
    setLeavingTab(prev);
    setAnimateEnter(true);
    setActiveTab(next);
    if (leaveTimerRef.current !== null) window.clearTimeout(leaveTimerRef.current);
    leaveTimerRef.current = window.setTimeout(() => { leaveTimerRef.current = null; setLeavingTab(null); }, VIEW_EXIT_MS);
  }, []);

  const handleOpenMailDigestTab = useCallback(() => {
    seqRef.current += 1;
    setMailFocus({ rev: seqRef.current, openDigest: true });
    handleNavigateTab("mail");
  }, [handleNavigateTab]);

  const shell = useAiWorkspaceShell({
    canDock: isDesktopLayout,
    canCoexistRails,
    onNotify: handleNotify,
    onNavigateTab: handleNavigateTab,
    onOpenMailDigestTab: handleOpenMailDigestTab,
  });

  const handleToggleSearch = useCallback(() => setSearchOpen((prev) => !prev), []);
  const handleCloseSearch = useCallback(() => setSearchOpen(false), []);
  const handleOpenSearch = useCallback(() => setSearchOpen(true), []);
  const handleCloseNewModal = useCallback(() => setNewModalTab(null), []);
  const handlePrimaryNew = useCallback(() => setNewModalTab(activeTabRef.current), []);

  const handleTriggerFetchMail = useCallback(() => {
    void shell.runFetchAllMail({ openDigestView: true });
  }, [shell.runFetchAllMail]);

  const handleDockFetchAllMail = useCallback(
    () => shell.runFetchAllMail({ openDigestView: false }),
    [shell.runFetchAllMail],
  );

  const handleOpenCreate = useCallback((tab: MainTab) => {
    handleNavigateTab(tab);
    setNewModalTab(tab);
  }, [handleNavigateTab]);

  useGlobalShortcuts({
    searchOpen, onToggleSearch: handleToggleSearch, onCloseSearch: handleCloseSearch,
    onNavigateTab: handleNavigateTab, tabOrder: TAB_ORDER,
    onToggleAiDock: shell.toggleAiDock, onToggleSidebar: shell.toggleSidebar,
    onFetchAllMail: handleTriggerFetchMail,
  });

  const unreadMailCount = useMemo(() => state.messages.filter((m) => !m.isArchived && m.isUnread).length, [state.messages]);

  const resetSelection = useCallback(() => {
    seqRef.current += 1;
    shell.clearDigestReport();
    setActiveResourceId(null); setOpenResourceInEdit(false); setCalendarFocus(null); setMailFocus({ rev: seqRef.current, openDigest: false }); setNewModalTab(null);
  }, [shell.clearDigestReport]);

  const backup = useWorkspaceBackupActions({ showToast, resetSelection });

  const handleSelectResource = useCallback((id: string | null, edit = false) => {
    setActiveResourceId(id);
    setOpenResourceInEdit(Boolean(id && edit));
  }, []);

  const handleOpenResourceById = useCallback((resourceId: string, edit = false) => {
    setActiveResourceId(resourceId);
    setOpenResourceInEdit(edit);
    handleNavigateTab("resources");
  }, [handleNavigateTab]);

  const handleJumpToCalendar = useCallback((dateIso: string, eventId?: string) => {
    seqRef.current += 1;
    setCalendarFocus({ eventId, date: dateIso, rev: seqRef.current });
    handleNavigateTab("calendar");
  }, [handleNavigateTab]);

  const handleSelectEventFromPalette = useCallback((eventId: string) => {
    const target = getState().events.find((ev) => ev.id === eventId);
    if (!target) { handleNavigateTab("calendar"); return; }
    handleJumpToCalendar(target.date, target.id);
  }, [handleJumpToCalendar, handleNavigateTab]);

  const handleSelectMessageFromPalette = useCallback((mailId: string) => {
    seqRef.current += 1;
    setActiveMailId(mailId);
    setMailFocus({ mailId, rev: seqRef.current });
    handleNavigateTab("mail");
  }, [handleNavigateTab]);

  const handleOpenInboxAccount = useCallback((accountId: string | null) => {
    seqRef.current += 1;
    setMailFocus({ accountId, rev: seqRef.current });
    handleNavigateTab("mail");
  }, [handleNavigateTab]);

  const handleOpenEventDraft = useCallback((draft: CalendarEvent) => {
    seqRef.current += 1;
    setCalendarFocus({ date: draft.date, rev: seqRef.current, draftEvent: draft });
    handleNavigateTab("calendar");
  }, [handleNavigateTab]);

  const handleOpenComposeDraft = useCallback((draft: ComposeDraftRequest) => {
    seqRef.current += 1;
    setMailFocus({ rev: seqRef.current, composeDraft: draft });
    handleNavigateTab("mail");
  }, [handleNavigateTab]);

  const handleOpenMailImport = useCallback(() => {
    seqRef.current += 1;
    setMailFocus({ rev: seqRef.current, openImport: true });
    handleNavigateTab("mail");
  }, [handleNavigateTab]);

  const handleQuickCreateEvent = useCallback((draft: CalendarEvent) => {
    const created = workspaceActions.upsertEvent(draft);
    if (!created) return;
    handleJumpToCalendar(created.date, created.id);
    showToast(`Created "${created.title}"`, {
      tone: "accent",
      action: { label: "Undo", onClick: () => { if (workspaceActions.deleteEvent(created.id)) showToast("Removed created event", { tone: "neutral" }); } },
    });
  }, [handleJumpToCalendar, showToast]);

  const handleRunPaletteAction = useCallback((actionId: PaletteActionId) => {
    if (actionId === "fetch-mail-ai") handleTriggerFetchMail();
    else if (actionId === "toggle-ai-dock") shell.toggleAiDock();
    else if (actionId === "toggle-sidebar") shell.toggleSidebar();
    else if (actionId === "new-note") { handleNavigateTab("resources"); setNewModalTab("resources"); }
    else if (actionId === "new-event") { handleNavigateTab("calendar"); setNewModalTab("calendar"); }
    else if (actionId === "compose-mail") { handleNavigateTab("mail"); setNewModalTab("mail"); }
    else if (actionId === "import-mail") handleOpenMailImport();
    else if (actionId === "toggle-theme") toggleTheme();
    else if (actionId === "go-today") handleJumpToCalendar(todayIso());
    else if (actionId === "export-ics") backup.handleExportIcs();
    else if (actionId === "export-backup") backup.handleExportWorkspace();
  }, [
    handleTriggerFetchMail, shell.toggleAiDock, shell.toggleSidebar, handleNavigateTab,
    handleOpenMailImport, toggleTheme, handleJumpToCalendar, backup.handleExportIcs, backup.handleExportWorkspace,
  ]);

  const isFloatingBarShowing = shell.aiDockVisible && !(shell.aiDockPlacement === "docked" && isDesktopLayout);
  const aiDockActive = shell.aiDockVisible && !(shell.aiDockPlacement === "docked" && isDesktopLayout && shell.aiDockCollapsed);
  const pinnedSidebarWidth = shell.sidebarOpen && shell.sidebarPinned && isDesktopLayout ? 256 : 0;

  return (
    <MotionConfig reducedMotion="user">
      <ErrorBoundary variant="app">
        <div className="js-atmosphere flex h-full w-full flex-col overflow-hidden bg-[var(--bg)] text-[var(--fg)]">
          <AppTopBar
            activeTab={activeTab} unreadMailCount={unreadMailCount} theme={theme} userProfile={state.userProfile}
            sidebarOpen={shell.sidebarOpen} aiDockActive={aiDockActive}
            onToggleSidebar={shell.toggleSidebar} onToggleAiDock={shell.toggleAiDock}
            onNavigateTab={handleNavigateTab} onOpenSearch={handleOpenSearch} onToggleTheme={toggleTheme}
            onThemeChange={setTheme} onExportWorkspace={backup.handleExportWorkspace}
            onImportWorkspace={backup.handleImportWorkspace} onStartBlankWorkspace={backup.handleStartBlankWorkspace}
            onResetDemoData={backup.handleResetDemoData} onPrimaryNew={handlePrimaryNew}
          />
          <div className="relative flex min-h-0 flex-1 overflow-hidden">
            <WorkspaceSidebar
              open={shell.sidebarOpen} pinned={shell.sidebarPinned} canPin={isDesktopLayout}
              resources={state.resources} events={state.events} accounts={state.mailAccounts} messages={state.messages}
              activeResourceId={activeResourceId} digestReport={shell.digestReport} digestFetching={shell.digestFetching}
              onTogglePin={shell.toggleSidebarPin} onClose={shell.closeSidebar}
              onOpenResource={handleOpenResourceById} onJumpToCalendar={handleJumpToCalendar}
              onOpenInboxAccount={handleOpenInboxAccount}
              onOpenCreate={handleOpenCreate}
              onFetchAllMail={handleTriggerFetchMail} onOpenDigest={handleOpenMailDigestTab}
            />
            <WorkspaceTabHost
              activeTab={activeTab} leavingTab={leavingTab} animateEnter={animateEnter} viewDir={viewDir} state={state}
              activeResourceId={activeResourceId} openResourceInEdit={openResourceInEdit} calendarFocus={calendarFocus}
              mailFocus={mailFocus} newModalTab={newModalTab} reserveFloatingBarSpace={isFloatingBarShowing}
              digestReport={shell.digestReport} digestFetching={shell.digestFetching} digestSteps={shell.digestSteps}
              onFetchAllMail={shell.runFetchAllMail} onScheduleAllDigest={shell.scheduleAllDigestEvents}
              onBulkImportMailbox={shell.bulkImportMailboxFiles} onSelectedMailChange={setActiveMailId}
              onCloseNewModal={handleCloseNewModal} onSelectResource={handleSelectResource}
              onOpenResourceById={handleOpenResourceById} onOpenMailById={handleSelectMessageFromPalette}
              onJumpToCalendar={handleJumpToCalendar} onOpenEventDraft={handleOpenEventDraft}
              onOpenComposeDraft={handleOpenComposeDraft} onNotify={handleNotify}
            />
            <FolioAiDock
              visible={shell.aiDockVisible} placement={shell.aiDockPlacement} collapsed={shell.aiDockCollapsed}
              canDock={isDesktopLayout} reservedSiblingWidth={pinnedSidebarWidth} state={state} activeResourceId={activeResourceId} activeMailId={activeMailId}
              onChangePlacement={shell.setAiDockPlacement} onChangeCollapsed={shell.setAiDockCollapsed}
              onOpenResource={handleOpenResourceById} onOpenMail={handleSelectMessageFromPalette}
              onJumpToCalendar={handleJumpToCalendar} onOpenComposeDraft={handleOpenComposeDraft}
              onFetchAllMail={handleDockFetchAllMail}
              onOpenDigest={handleOpenMailDigestTab} onScheduleAllDigest={shell.scheduleAllDigestEvents}
              onFloatingExpandedChange={setFloatingDockExpanded}
            />
          </div>
          <CommandPalette
            open={searchOpen} onClose={handleCloseSearch} theme={theme}
            resources={state.resources} events={state.events} messages={state.messages}
            onNavigateTab={handleNavigateTab} onRunAction={handleRunPaletteAction}
            onQuickCreateEvent={handleQuickCreateEvent} onSelectResource={handleOpenResourceById}
            onSelectEvent={handleSelectEventFromPalette} onSelectMessage={handleSelectMessageFromPalette}
          />
          <ToastBanner
            toast={toast} onDismiss={dismissToast} onPause={pauseToast} onResume={resumeToast}
            liftForFloatingBar={isFloatingBarShowing} floatingBarExpanded={floatingDockExpanded}
          />
        </div>
      </ErrorBoundary>
    </MotionConfig>
  );
}

export default App;
