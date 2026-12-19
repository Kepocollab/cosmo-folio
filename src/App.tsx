import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { MotionConfig } from "motion/react";
import { AppTopBar } from "./components/Layout/AppTopBar";
import { CommandPalette } from "./components/Layout/CommandPalette";
import { WorkspaceTabHost } from "./components/Layout/WorkspaceTabHost";
import { ErrorBoundary } from "./components/shared/ErrorBoundary";
import { hasFloatingOverlay } from "./components/shared/ModalShell";
import { ToastBanner } from "./components/shared/ToastBanner";
import { useTheme } from "./hooks/useTheme";
import { downloadBlobFile, parseWorkspaceBackup, serializeWorkspaceBackup } from "./lib/workspaceBackup";
import { useWorkspaceStore } from "./store/useWorkspaceStore";
import type { CalendarEvent, MailMessage, MainTab, ResourceItem, ToastItem } from "./types";

const TAB_ORDER: readonly MainTab[] = ["resources", "calendar", "mail"];
const VIEW_GLIDE_MS = 320;
const TOAST_AUTO_DISMISS_MS = 4500;

export function App() {
  const store = useWorkspaceStore();
  const { state } = store;
  const { theme, setTheme, toggleTheme } = useTheme();

  const [activeTab, setActiveTab] = useState<MainTab>("resources");
  const [viewDir, setViewDir] = useState(0);
  const [leavingTab, setLeavingTab] = useState<MainTab | null>(null);
  const [animateEnter, setAnimateEnter] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [newModalTab, setNewModalTab] = useState<MainTab | null>(null);
  const [activeResourceId, setActiveResourceId] = useState<string | null>(null);
  const [calendarFocus, setCalendarFocus] = useState<{ eventId?: string; date: string; rev: number } | null>(null);
  const [mailFocus, setMailFocus] = useState<{ mailId: string; rev: number } | null>(null);
  const [toast, setToast] = useState<ToastItem | null>(null);

  const activeTabRef = useRef<MainTab>(activeTab);
  activeTabRef.current = activeTab;
  const leaveTimerRef = useRef<number | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const seqRef = useRef(0);

  const dismissToast = useCallback(() => {
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
      toastTimerRef.current = null;
    }
    setToast(null);
  }, []);

  const showToast = useCallback((message: string, options?: Pick<ToastItem, "tone" | "action">) => {
    if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
    seqRef.current += 1;
    setToast({
      id: `toast-${seqRef.current}`,
      message,
      tone: options?.tone ?? "neutral",
      action: options?.action,
    });
    toastTimerRef.current = window.setTimeout(() => {
      toastTimerRef.current = null;
      setToast(null);
    }, TOAST_AUTO_DISMISS_MS);
  }, []);

  const handleNotify = useCallback(
    (msg: string, tone?: "neutral" | "accent" | "danger") => showToast(msg, { tone }),
    [showToast]
  );

  useEffect(() => () => {
    if (leaveTimerRef.current !== null) window.clearTimeout(leaveTimerRef.current);
    if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
  }, []);

  const handleNavigateTab = useCallback((next: MainTab) => {
    const prev = activeTabRef.current;
    if (prev === next) return;
    setViewDir(TAB_ORDER.indexOf(next) >= TAB_ORDER.indexOf(prev) ? 1 : -1);
    setLeavingTab(prev);
    setAnimateEnter(true);
    setActiveTab(next);
    if (leaveTimerRef.current !== null) window.clearTimeout(leaveTimerRef.current);
    leaveTimerRef.current = window.setTimeout(() => {
      leaveTimerRef.current = null;
      setLeavingTab(null);
    }, VIEW_GLIDE_MS);
  }, []);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (!(event.metaKey || event.ctrlKey) || event.altKey || event.shiftKey) return;
      const key = event.key.toLowerCase();

      if (key === "k") {
        if (!searchOpen && hasFloatingOverlay()) return;
        event.preventDefault();
        setSearchOpen((prev) => !prev);
        return;
      }

      const digit =
        /^Digit([1-3])$/.exec(event.code)?.[1] ??
        (key === "1" || key === "2" || key === "3" ? key : null);
      if (digit) {
        if (!searchOpen && hasFloatingOverlay()) return;
        const target = TAB_ORDER[Number(digit) - 1];
        if (target) {
          event.preventDefault();
          if (searchOpen) setSearchOpen(false);
          handleNavigateTab(target);
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [searchOpen, handleNavigateTab]);

  const unreadMailCount = useMemo(
    () => state.messages.filter((m) => !m.isArchived && m.isUnread).length,
    [state.messages]
  );

  const handleOpenResourceById = useCallback((resourceId: string) => {
    setActiveResourceId(resourceId);
    handleNavigateTab("resources");
  }, [handleNavigateTab]);

  const handleJumpToCalendar = useCallback((dateIso: string, eventId?: string) => {
    seqRef.current += 1;
    setCalendarFocus({ eventId, date: dateIso, rev: seqRef.current });
    handleNavigateTab("calendar");
  }, [handleNavigateTab]);

  const handleSelectEventFromPalette = useCallback((eventId: string) => {
    const target = state.events.find((ev) => ev.id === eventId);
    if (!target) {
      handleNavigateTab("calendar");
      return;
    }
    handleJumpToCalendar(target.date, target.id);
  }, [state.events, handleJumpToCalendar, handleNavigateTab]);

  const handleSelectMessageFromPalette = useCallback((mailId: string) => {
    seqRef.current += 1;
    setMailFocus({ mailId, rev: seqRef.current });
    handleNavigateTab("mail");
  }, [handleNavigateTab]);

  const handleDeleteResource = useCallback((resource: ResourceItem) => {
    const idx = state.resources.findIndex((r) => r.id === resource.id);
    const removed = store.deleteResource(resource.id);
    if (activeResourceId === resource.id) setActiveResourceId(null);
    if (removed) {
      showToast(`Deleted "${removed.title}"`, {
        action: {
          label: "Undo",
          onClick: () => { store.restoreResource(removed, idx >= 0 ? idx : undefined); dismissToast(); },
        },
      });
    }
  }, [state.resources, store, activeResourceId, showToast, dismissToast]);

  const handleDeleteEvent = useCallback((ev: CalendarEvent) => {
    const idx = state.events.findIndex((e) => e.id === ev.id);
    const removed = store.deleteEvent(ev.id);
    if (removed) {
      showToast(`Removed "${removed.title}"`, {
        action: {
          label: "Undo",
          onClick: () => { store.restoreEvent(removed, idx >= 0 ? idx : undefined); dismissToast(); },
        },
      });
    }
  }, [state.events, store, showToast, dismissToast]);

  const handleArchiveMail = useCallback((id: string) => {
    store.archiveMail(id);
    showToast("Message archived", {
      action: {
        label: "Undo",
        onClick: () => { store.unarchiveMail(id); dismissToast(); },
      },
    });
  }, [store, showToast, dismissToast]);

  const handleDeleteMail = useCallback((mail: MailMessage) => {
    const idx = state.messages.findIndex((m) => m.id === mail.id);
    const removed = store.deleteMail(mail.id);
    if (removed) {
      showToast(`Deleted "${removed.subject}"`, {
        action: {
          label: "Undo",
          onClick: () => { store.restoreMail(removed, idx >= 0 ? idx : undefined); dismissToast(); },
        },
      });
    }
  }, [state.messages, store, showToast, dismissToast]);

  const handleResetDemoData = useCallback(() => {
    store.resetDemoData();
    setActiveResourceId(null); setCalendarFocus(null); setMailFocus(null); setNewModalTab(null);
    showToast("Demo workspace restored", { tone: "accent" });
  }, [store, showToast]);
  const handleExportWorkspace = useCallback(() => {
    downloadBlobFile(`folio-backup-${new Date().toISOString().slice(0, 10)}.json`, serializeWorkspaceBackup(state), "application/json;charset=utf-8");
    showToast("Workspace backup exported", { tone: "accent" });
  }, [state, showToast]);
  const handleImportWorkspace = useCallback((file: File) => {
    void file.text().then((raw) => {
      const parsed = parseWorkspaceBackup(raw);
      if (!parsed || !store.importWorkspaceState(parsed)) { showToast("Invalid backup JSON file", { tone: "danger" }); return; }
      setActiveResourceId(null); setCalendarFocus(null); setMailFocus(null); setNewModalTab(null);
      showToast(`Imported backup (${parsed.resources.length} resources, ${parsed.events.length} events)`, { tone: "accent" });
    }).catch(() => showToast("Unable to read backup file", { tone: "danger" }));
  }, [store, showToast]);

  const handleOpenSearch = useCallback(() => setSearchOpen(true), []);
  const handleCloseSearch = useCallback(() => setSearchOpen(false), []);
  const handleCloseNewModal = useCallback(() => setNewModalTab(null), []);
  const handlePrimaryNew = useCallback(() => setNewModalTab(activeTab), [activeTab]);

  return (
    <MotionConfig reducedMotion="user">
      <ErrorBoundary variant="app">
        <div className="js-atmosphere flex h-full w-full flex-col overflow-hidden bg-[var(--bg)] text-[var(--fg)]">
          <AppTopBar
            activeTab={activeTab}
            unreadMailCount={unreadMailCount}
            theme={theme}
            onNavigateTab={handleNavigateTab}
            onOpenSearch={handleOpenSearch}
            onToggleTheme={toggleTheme}
            onThemeChange={setTheme}
            onExportWorkspace={handleExportWorkspace}
            onImportWorkspace={handleImportWorkspace}
            onResetDemoData={handleResetDemoData}
            onPrimaryNew={handlePrimaryNew}
          />

          <WorkspaceTabHost
            activeTab={activeTab}
            leavingTab={leavingTab}
            animateEnter={animateEnter}
            viewDir={viewDir}
            state={state}
            activeResourceId={activeResourceId}
            calendarFocus={calendarFocus}
            mailFocus={mailFocus}
            newModalTab={newModalTab}
            onCloseNewModal={handleCloseNewModal}
            onSelectResource={setActiveResourceId}
            onAddResource={store.addResource}
            onUpdateResource={store.updateResource}
            onToggleResourceFavorite={store.toggleResourceFavorite}
            onDeleteResource={handleDeleteResource}
            onUpsertEvent={store.upsertEvent}
            onUpsertEventsBatch={store.upsertEventsBatch}
            onMoveEventDate={store.moveEventDate}
            onMoveTimedEvent={store.moveTimedEvent}
            onToggleEventDone={store.toggleEventDone}
            onDeleteEvent={handleDeleteEvent}
            onUpdateCalendarPrefs={store.updateCalendarPrefs}
            onToggleMailRead={store.toggleMailRead}
            onToggleMailStar={store.toggleMailStar}
            onArchiveMail={handleArchiveMail}
            onUnarchiveMail={store.unarchiveMail}
            onDeleteMail={handleDeleteMail}
            onSendReply={store.sendReply}
            onSendNewMail={store.sendNewMail}
            onMarkAllRead={store.markAllRead}
            onSaveAttachmentToResources={store.saveAttachmentToResources}
            onBuildEventDraft={store.buildEventDraftFromMail}
            onOpenResourceById={handleOpenResourceById}
            onOpenMailById={handleSelectMessageFromPalette}
            onJumpToCalendar={handleJumpToCalendar}
            onNotify={handleNotify}
          />

          <CommandPalette
            open={searchOpen}
            onClose={handleCloseSearch}
            resources={state.resources}
            events={state.events}
            messages={state.messages}
            onNavigateTab={handleNavigateTab}
            onSelectResource={handleOpenResourceById}
            onSelectEvent={handleSelectEventFromPalette}
            onSelectMessage={handleSelectMessageFromPalette}
          />

          <ToastBanner toast={toast} onDismiss={dismissToast} />
        </div>
      </ErrorBoundary>
    </MotionConfig>
  );
}

export default App;
