import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { MotionConfig } from "motion/react";
import { AppTopBar } from "./components/Layout/AppTopBar";
import { CommandPalette } from "./components/Layout/CommandPalette";
import type { PaletteActionId } from "./components/Layout/commandPaletteActions";
import { WorkspaceTabHost, type CalendarFocusRequest, type ComposeDraftRequest, type MailFocusRequest, type NotifyFn } from "./components/Layout/WorkspaceTabHost";
import { ErrorBoundary } from "./components/shared/ErrorBoundary";
import { ToastBanner } from "./components/shared/ToastBanner";
import { useGlobalShortcuts } from "./hooks/useGlobalShortcuts";
import { useTheme } from "./hooks/useTheme";
import { useToast } from "./hooks/useToast";
import { exportEventsToIcs } from "./lib/ics";
import { todayIso } from "./lib/isoDate";
import { deletePdfBlob } from "./lib/pdfBlobStore";
import { downloadBlobFile, parseFolderPack, parseWorkspaceBackup, serializeWorkspaceBackup } from "./lib/workspaceBackup";
import { captureWorkspaceSnapshot } from "./store/undoHistory";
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

  const [activeTab, setActiveTab] = useState<MainTab>(readInitialTab);
  const [viewDir, setViewDir] = useState(0);
  const [leavingTab, setLeavingTab] = useState<MainTab | null>(null);
  const [animateEnter, setAnimateEnter] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [newModalTab, setNewModalTab] = useState<MainTab | null>(null);
  const [activeResourceId, setActiveResourceId] = useState<string | null>(null);
  const [openResourceInEdit, setOpenResourceInEdit] = useState(false);
  const [calendarFocus, setCalendarFocus] = useState<CalendarFocusRequest | null>(null);
  const [mailFocus, setMailFocus] = useState<MailFocusRequest | null>(null);

  const activeTabRef = useRef<MainTab>(activeTab);
  activeTabRef.current = activeTab;
  const leaveTimerRef = useRef<number | null>(null);
  const blobTimersRef = useRef<Map<string, number>>(new Map());
  const seqRef = useRef(0);

  const handleNotify = useCallback<NotifyFn>((msg, tone, action) => showToast(msg, { tone, action }), [showToast]);
  useEffect(() => { try { window.sessionStorage.setItem(ACTIVE_TAB_KEY, activeTab); } catch { /* ignore quota */ } }, [activeTab]);
  useEffect(() => () => {
    if (leaveTimerRef.current !== null) window.clearTimeout(leaveTimerRef.current);
    for (const timer of blobTimersRef.current.values()) window.clearTimeout(timer);
    blobTimersRef.current.clear();
  }, []);

  const schedulePdfBlobPrune = useCallback((candidateIds: string[]): number[] => {
    const scheduled: number[] = [];
    for (const id of candidateIds) {
      const prev = blobTimersRef.current.get(id);
      if (prev !== undefined) window.clearTimeout(prev);
      const timer = window.setTimeout(() => {
        blobTimersRef.current.delete(id);
        if (!getState().resources.some((r) => r.id === id && r.hasLocalPdfBlob)) void deletePdfBlob(id);
      }, 8000);
      blobTimersRef.current.set(id, timer);
      scheduled.push(timer);
    }
    return scheduled;
  }, []);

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

  const handleToggleSearch = useCallback(() => setSearchOpen((prev) => !prev), []);
  const handleCloseSearch = useCallback(() => setSearchOpen(false), []);
  const handleOpenSearch = useCallback(() => setSearchOpen(true), []);
  const handleCloseNewModal = useCallback(() => setNewModalTab(null), []);
  const handlePrimaryNew = useCallback(() => setNewModalTab(activeTabRef.current), []);

  useGlobalShortcuts({ searchOpen, onToggleSearch: handleToggleSearch, onCloseSearch: handleCloseSearch, onNavigateTab: handleNavigateTab, tabOrder: TAB_ORDER });

  const unreadMailCount = useMemo(() => state.messages.filter((m) => !m.isArchived && m.isUnread).length, [state.messages]);

  const resetSelection = useCallback(() => {
    setActiveResourceId(null); setOpenResourceInEdit(false); setCalendarFocus(null); setMailFocus(null); setNewModalTab(null);
  }, []);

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
    setMailFocus({ mailId, rev: seqRef.current });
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

  const handleGoToToday = useCallback(() => handleJumpToCalendar(todayIso()), [handleJumpToCalendar]);

  const handleExportIcs = useCallback(() => {
    const events = getState().events;
    downloadBlobFile(`folio-calendar-${todayIso()}.ics`, exportEventsToIcs(events), "text/calendar;charset=utf-8");
    showToast(`Exported ${events.length} ${events.length === 1 ? "event" : "events"} (.ics)`, { tone: "accent" });
  }, [showToast]);

  const handleExportWorkspace = useCallback(() => {
    downloadBlobFile(`folio-backup-${todayIso()}.json`, serializeWorkspaceBackup(getState()), "application/json;charset=utf-8");
    showToast("Workspace backup exported", { tone: "accent" });
  }, [showToast]);

  const showUndoRestore = useCallback((message: string, snapshot: ReturnType<typeof captureWorkspaceSnapshot>, removedPdfIds: string[] = []) => {
    const scheduledIds = removedPdfIds.length > 0 ? schedulePdfBlobPrune(removedPdfIds) : [];
    resetSelection();
    showToast(message, {
      tone: "accent",
      action: {
        label: "Undo",
        onClick: () => {
          if (workspaceActions.restoreWorkspaceSnapshot(snapshot)) {
            for (const timer of scheduledIds) window.clearTimeout(timer);
            for (const id of removedPdfIds) blobTimersRef.current.delete(id);
            showToast("Workspace restored", { tone: "neutral" });
          }
        },
      },
    });
  }, [resetSelection, schedulePdfBlobPrune, showToast]);

  const handleResetDemoData = useCallback((): boolean => {
    const snapshot = captureWorkspaceSnapshot(getState());
    const pdfIds = snapshot.resources.filter((r) => r.hasLocalPdfBlob).map((r) => r.id);
    if (!workspaceActions.resetDemoData()) return false;
    showUndoRestore("Demo workspace restored", snapshot, pdfIds);
    return true;
  }, [showUndoRestore]);

  const handleStartBlankWorkspace = useCallback((): boolean => {
    const snapshot = captureWorkspaceSnapshot(getState());
    const pdfIds = snapshot.resources.filter((r) => r.hasLocalPdfBlob).map((r) => r.id);
    if (!workspaceActions.startBlankWorkspace()) return false;
    showUndoRestore("Started blank workspace", snapshot, pdfIds);
    return true;
  }, [showUndoRestore]);

  const handleImportWorkspace = useCallback((file: File) => {
    void file.text().then((raw) => {
      const parsed = parseWorkspaceBackup(raw);
      if (!parsed) {
        const pack = parseFolderPack(raw);
        if (!pack) { showToast("Invalid backup or folder-pack JSON file", { tone: "danger" }); return; }
        if (pack.resources.length === 0 && pack.events.length === 0) {
          showToast("This folder pack is empty — nothing to import.", { tone: "neutral" });
          return;
        }
        const snapshot = captureWorkspaceSnapshot(getState());
        if (!workspaceActions.importFolderPack(pack)) return;
        showUndoRestore(
          `Imported "${pack.folder}" (${pack.resources.length} ${pack.resources.length === 1 ? "resource" : "resources"}, ${pack.events.length} ${pack.events.length === 1 ? "event" : "events"})`,
          snapshot,
        );
        return;
      }
      const snapshot = captureWorkspaceSnapshot(getState());
      const keptPdfIds = new Set(parsed.resources.filter((r) => r.hasLocalPdfBlob).map((r) => r.id));
      const removedPdfIds = snapshot.resources.filter((r) => r.hasLocalPdfBlob && !keptPdfIds.has(r.id)).map((r) => r.id);
      if (!workspaceActions.importWorkspaceState(parsed)) return;
      showUndoRestore(`Imported backup (${parsed.resources.length} resources, ${parsed.events.length} events)`, snapshot, removedPdfIds);
    }).catch(() => showToast("Unable to read backup file", { tone: "danger" }));
  }, [showUndoRestore, showToast]);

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
    if (actionId === "new-note") { handleNavigateTab("resources"); setNewModalTab("resources"); }
    else if (actionId === "new-event") { handleNavigateTab("calendar"); setNewModalTab("calendar"); }
    else if (actionId === "compose-mail") { handleNavigateTab("mail"); setNewModalTab("mail"); }
    else if (actionId === "import-mail") handleOpenMailImport();
    else if (actionId === "toggle-theme") toggleTheme();
    else if (actionId === "go-today") handleGoToToday();
    else if (actionId === "export-ics") handleExportIcs();
    else if (actionId === "export-backup") handleExportWorkspace();
  }, [handleNavigateTab, handleOpenMailImport, toggleTheme, handleGoToToday, handleExportIcs, handleExportWorkspace]);

  return (
    <MotionConfig reducedMotion="user">
      <ErrorBoundary variant="app">
        <div className="js-atmosphere flex h-full w-full flex-col overflow-hidden bg-[var(--bg)] text-[var(--fg)]">
          <AppTopBar
            activeTab={activeTab} unreadMailCount={unreadMailCount} theme={theme} userProfile={state.userProfile}
            onNavigateTab={handleNavigateTab} onOpenSearch={handleOpenSearch} onToggleTheme={toggleTheme}
            onThemeChange={setTheme} onExportWorkspace={handleExportWorkspace} onImportWorkspace={handleImportWorkspace}
            onStartBlankWorkspace={handleStartBlankWorkspace} onResetDemoData={handleResetDemoData} onPrimaryNew={handlePrimaryNew}
          />
          <WorkspaceTabHost
            activeTab={activeTab} leavingTab={leavingTab} animateEnter={animateEnter} viewDir={viewDir} state={state}
            activeResourceId={activeResourceId} openResourceInEdit={openResourceInEdit} calendarFocus={calendarFocus}
            mailFocus={mailFocus} newModalTab={newModalTab} onCloseNewModal={handleCloseNewModal}
            onSelectResource={handleSelectResource} onOpenResourceById={handleOpenResourceById}
            onOpenMailById={handleSelectMessageFromPalette} onJumpToCalendar={handleJumpToCalendar}
            onOpenEventDraft={handleOpenEventDraft} onOpenComposeDraft={handleOpenComposeDraft} onNotify={handleNotify}
          />
          <CommandPalette
            open={searchOpen} onClose={handleCloseSearch} theme={theme}
            resources={state.resources} events={state.events} messages={state.messages}
            onNavigateTab={handleNavigateTab} onRunAction={handleRunPaletteAction}
            onQuickCreateEvent={handleQuickCreateEvent} onSelectResource={handleOpenResourceById}
            onSelectEvent={handleSelectEventFromPalette} onSelectMessage={handleSelectMessageFromPalette}
          />
          <ToastBanner toast={toast} onDismiss={dismissToast} onPause={pauseToast} onResume={resumeToast} />
        </div>
      </ErrorBoundary>
    </MotionConfig>
  );
}

export default App;
