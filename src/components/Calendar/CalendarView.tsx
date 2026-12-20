import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { captureWorkspaceSnapshot } from "../../store/undoHistory";
import { getState, workspaceActions } from "../../store/workspaceStore";
import type {
  CalendarEvent, CalendarPrefs, CalendarViewMode, MailAttachment, MailMessage, ResourceItem, ToastAction,
} from "../../types";
import { AnimatedTabPanel } from "../shared/AnimatedTabPanel";
import { CalendarAgendaList, type AgendaScope } from "./CalendarAgendaList";
import { CalendarMonthGrid } from "./CalendarMonthGrid";
import { CalendarSidePanel } from "./CalendarSidePanel";
import { CalendarToolbar } from "./CalendarToolbar";
import { CalendarWeekGrid } from "./CalendarWeekGrid";
import { EventDetailModal } from "./EventDetailModal";
import { EventEditorModal } from "./EventEditorModal";
import {
  buildWeekDays, compactEventTitle, formatMonthTitle, formatShortDate,
  formatWeekRangeTitle, indexEventsByDate, shiftIsoDate, todayIso,
} from "./calendarUtils";
import { useCalendarActions } from "./useCalendarActions";

type NotifyFn = (msg: string, tone?: "neutral" | "accent" | "danger", action?: ToastAction) => void;
type ComposeDraftRequest = { toEmail?: string; subject?: string; body?: string; attachments?: MailAttachment[] };
type CalendarFocusRequest = { eventId?: string; date: string; rev: number; draftEvent?: CalendarEvent };

export interface CalendarViewProps {
  events: CalendarEvent[];
  resources: ResourceItem[];
  messages: MailMessage[];
  prefs: CalendarPrefs;
  isActive: boolean;
  focusRequest: CalendarFocusRequest | null;
  newModalOpen: boolean;
  onCloseNewModal: () => void;
  onOpenResource: (resourceId: string, edit?: boolean) => void;
  onOpenMail: (mailId: string) => void;
  onOpenComposeDraft: (draft: ComposeDraftRequest) => void;
  onNotify: NotifyFn;
}

interface EditorState {
  open: boolean;
  mode: "create" | "edit";
  event: CalendarEvent | null;
  defaultDate: string;
  defaultStartTime?: string;
  defaultEndTime?: string;
}

const EMPTY_DAY_EVENTS: CalendarEvent[] = [];
const VIEW_ORDER: Record<CalendarViewMode, number> = { month: 0, week: 1, agenda: 2 };
const VIEW_STORAGE_KEY = "cosmo-folio.cal-view";

function loadInitialViewMode(): CalendarViewMode {
  try {
    const raw = typeof window !== "undefined" ? window.sessionStorage?.getItem(VIEW_STORAGE_KEY) : null;
    if (raw === "month" || raw === "week" || raw === "agenda") return raw;
  } catch { /* ignore storage restrictions */ }
  return "month";
}

export const CalendarView = memo(function CalendarView({
  events, resources, messages, prefs, isActive, focusRequest, newModalOpen, onCloseNewModal,
  onOpenResource, onOpenMail, onOpenComposeDraft, onNotify,
}: CalendarViewProps) {
  const [viewMode, setViewMode] = useState<CalendarViewMode>(loadInitialViewMode);
  const [agendaScope, setAgendaScope] = useState<AgendaScope>("upcoming");
  const [viewDir, setViewDir] = useState(0);
  const [cursorYear, setCursorYear] = useState(() => new Date().getFullYear());
  const [cursorMonth, setCursorMonth] = useState(() => new Date().getMonth());
  const [selectedDate, setSelectedDate] = useState(() => todayIso());
  const [navDir, setNavDir] = useState(0);
  const [detailEventId, setDetailEventId] = useState<string | null>(null);
  const [editorState, setEditorState] = useState<EditorState>(() => ({ open: false, mode: "create", event: null, defaultDate: todayIso() }));

  const lastFocusRevRef = useRef<number | null>(null);
  const stateRef = useRef({ selectedDate, cursorYear, cursorMonth, viewMode });
  stateRef.current = { selectedDate, cursorYear, cursorMonth, viewMode };

  useEffect(() => {
    try { window.sessionStorage?.setItem(VIEW_STORAGE_KEY, viewMode); } catch { /* ignore */ }
  }, [viewMode]);

  const jumpToIso = useCallback((iso: string) => {
    const cur = stateRef.current;
    const [y, m] = iso.split("-").map(Number);
    if (y && m) {
      const diff = cur.viewMode === "week"
        ? (iso === cur.selectedDate ? 0 : iso > cur.selectedDate ? 1 : -1)
        : (y * 12 + (m - 1) - (cur.cursorYear * 12 + cur.cursorMonth));
      setNavDir(diff === 0 ? 0 : diff > 0 ? 1 : -1);
      setCursorYear(y);
      setCursorMonth(m - 1);
    }
    setSelectedDate(iso);
  }, []);

  useEffect(() => {
    if (!focusRequest || focusRequest.rev === lastFocusRevRef.current) return;
    lastFocusRevRef.current = focusRequest.rev;
    if (focusRequest.draftEvent) {
      const draft = focusRequest.draftEvent;
      jumpToIso(draft.date || focusRequest.date || todayIso());
      setDetailEventId(null);
      setEditorState({ open: true, mode: "create", event: draft, defaultDate: draft.date || todayIso(), defaultStartTime: draft.startTime, defaultEndTime: draft.endTime });
      return;
    }
    const matched = focusRequest.eventId ? events.find((e) => e.id === focusRequest.eventId) : undefined;
    const targetDate = focusRequest.date || matched?.date;
    if (targetDate) jumpToIso(targetDate);
    setDetailEventId(focusRequest.eventId ?? null);
  }, [focusRequest, events, jumpToIso]);

  useEffect(() => {
    if (!newModalOpen) return;
    setDetailEventId(null);
    setEditorState({ open: true, mode: "create", event: null, defaultDate: stateRef.current.selectedDate });
  }, [newModalOpen]);

  const eventsByDate = useMemo(() => indexEventsByDate(events), [events]);
  const detailEvent = useMemo(() => (detailEventId ? events.find((e) => e.id === detailEventId) ?? null : null), [detailEventId, events]);
  const selectedDayEvents = useMemo(() => eventsByDate.get(selectedDate) ?? EMPTY_DAY_EVENTS, [eventsByDate, selectedDate]);
  const upcomingEvents = useMemo(() => {
    const today = todayIso();
    return events
      .filter((ev) => (ev.endDate ?? ev.date) >= today && ev.status !== "done")
      .sort((a, b) => a.date.localeCompare(b.date) || (a.startTime ?? "99:99").localeCompare(b.startTime ?? "99:99"))
      .slice(0, 6);
  }, [events]);
  const weekStartIso = useMemo(
    () => buildWeekDays(selectedDate, prefs.weekStartsOn, prefs.showWeekends)[0]?.iso ?? selectedDate,
    [selectedDate, prefs.weekStartsOn, prefs.showWeekends],
  );
  const toolbarTitle = viewMode === "week"
    ? formatWeekRangeTitle(selectedDate, prefs.weekStartsOn, prefs.showWeekends)
    : formatMonthTitle(cursorYear, cursorMonth);
  const toolbarKey = viewMode === "week" ? `week-${weekStartIso}-${prefs.showWeekends ? "7" : "5"}` : `month-${cursorYear}-${cursorMonth}`;
  const today = todayIso();
  const now = new Date();
  const sameMonth = cursorYear === now.getFullYear() && cursorMonth === now.getMonth();
  const isAtToday = viewMode === "week" ? selectedDate === today : viewMode === "agenda" ? sameMonth : sameMonth && selectedDate === today;

  const stepPeriod = useCallback((delta: number) => {
    setNavDir(delta > 0 ? 1 : -1);
    if (viewMode === "week") {
      const nextIso = shiftIsoDate(selectedDate, delta * 7);
      setSelectedDate(nextIso);
      const [y, m] = nextIso.split("-").map(Number);
      if (y && m) { setCursorYear(y); setCursorMonth(m - 1); }
      return;
    }
    if (viewMode === "agenda" && agendaScope !== "month") setAgendaScope("month");
    const next = new Date(cursorYear, cursorMonth + delta, 1);
    setCursorYear(next.getFullYear());
    setCursorMonth(next.getMonth());
  }, [viewMode, agendaScope, selectedDate, cursorYear, cursorMonth]);

  const jumpToday = useCallback(() => {
    const cur = new Date();
    const curToday = todayIso();
    const diff = viewMode === "week"
      ? (curToday === selectedDate ? 0 : curToday > selectedDate ? 1 : -1)
      : (cur.getFullYear() * 12 + cur.getMonth()) - (cursorYear * 12 + cursorMonth);
    setNavDir(diff === 0 ? 0 : diff > 0 ? 1 : -1);
    setCursorYear(cur.getFullYear());
    setCursorMonth(cur.getMonth());
    setSelectedDate(curToday);
  }, [viewMode, selectedDate, cursorYear, cursorMonth]);

  const handleViewModeChange = useCallback((mode: CalendarViewMode) => {
    if (mode === viewMode) return;
    const dir = VIEW_ORDER[mode] > VIEW_ORDER[viewMode] ? 1 : -1;
    setViewDir(dir);
    setNavDir(dir);
    if (mode === "week") {
      const prefix = `${cursorYear}-${String(cursorMonth + 1).padStart(2, "0")}`;
      if (!selectedDate.startsWith(prefix)) {
        const curToday = todayIso();
        setSelectedDate(curToday.startsWith(prefix) ? curToday : `${prefix}-01`);
      }
    }
    setViewMode(mode);
  }, [viewMode, cursorYear, cursorMonth, selectedDate]);

  const openQuickAdd = useCallback((iso: string, startTime?: string, endTime?: string) => {
    setDetailEventId(null);
    setEditorState({ open: true, mode: "create", event: null, defaultDate: iso, defaultStartTime: startTime, defaultEndTime: endTime });
  }, []);

  const closeEditor = useCallback(() => {
    setEditorState((prev) => ({ ...prev, open: false }));
    if (newModalOpen) onCloseNewModal();
  }, [newModalOpen, onCloseNewModal]);

  const { lastDropped, triggerDropSettle, handleExportIcs, handleImportIcsSync } = useCalendarActions({
    events, isActive, modalOpen: editorState.open || Boolean(detailEvent), selectedDate,
    stepPeriod, jumpToday, openQuickAdd, onViewModeChange: handleViewModeChange, onNotify,
  });

  const handleToggleDone = useCallback((id: string) => workspaceActions.toggleEventDone(id), []);
  const handleUpdatePrefs = useCallback((next: CalendarPrefs) => workspaceActions.updateCalendarPrefs(next), []);
  const handleSelectEvent = useCallback((ev: CalendarEvent) => setDetailEventId(ev.id), []);

  const handleSaveEvent = useCallback((ev: CalendarEvent): boolean => {
    const isEdit = editorState.mode === "edit";
    const snapshot = captureWorkspaceSnapshot(getState());
    const saved = workspaceActions.upsertEvent(ev);
    if (!saved) return false;
    closeEditor();
    jumpToIso(saved.date);
    onNotify(isEdit ? "Event updated" : "Event added", "accent", { label: "Undo", onClick: () => { if (workspaceActions.restoreWorkspaceSnapshot(snapshot)) onNotify("Event change undone", "neutral"); } });
    return true;
  }, [editorState.mode, closeEditor, jumpToIso, onNotify]);

  const handleDeleteEvent = useCallback((ev: CalendarEvent): boolean => {
    const snapshot = captureWorkspaceSnapshot(getState());
    if (!workspaceActions.deleteEvent(ev.id)) return false;
    setDetailEventId((cur) => (cur === ev.id ? null : cur));
    if (editorState.event?.id === ev.id) closeEditor();
    onNotify(`Deleted "${compactEventTitle(ev.title)}"`, "neutral", { label: "Undo", onClick: () => { if (workspaceActions.restoreWorkspaceSnapshot(snapshot)) onNotify("Event restored", "neutral"); } });
    return true;
  }, [editorState.event, closeEditor, onNotify]);

  const handleMoveEvent = useCallback((ev: CalendarEvent, fromIso: string, targetIso: string) => {
    const snapshot = captureWorkspaceSnapshot(getState());
    if (!workspaceActions.moveEventDate(ev.id, targetIso, fromIso)) return;
    setSelectedDate(targetIso);
    triggerDropSettle(ev.id, targetIso);
    onNotify(`Moved "${compactEventTitle(ev.title)}" to ${formatShortDate(targetIso)}`, "neutral", { label: "Undo", onClick: () => { if (workspaceActions.restoreWorkspaceSnapshot(snapshot)) onNotify("Event move undone", "neutral"); } });
  }, [triggerDropSettle, onNotify]);

  const handleMoveTimedEvent = useCallback((ev: CalendarEvent, targetIso: string, startTime: string, endTime: string, endDate?: string) => {
    const snapshot = captureWorkspaceSnapshot(getState());
    const ok = endDate !== undefined
      ? Boolean(workspaceActions.upsertEvent({ ...ev, date: targetIso, startTime, endTime, endDate: endDate > targetIso ? endDate : undefined }))
      : workspaceActions.moveTimedEvent(ev.id, targetIso, startTime, endTime);
    if (!ok) return;
    setSelectedDate(targetIso);
    triggerDropSettle(ev.id, targetIso);
    onNotify(`Updated "${compactEventTitle(ev.title)}" · ${startTime}–${endTime}`, "neutral", { label: "Undo", onClick: () => { if (workspaceActions.restoreWorkspaceSnapshot(snapshot)) onNotify("Event change undone", "neutral"); } });
  }, [triggerDropSettle, onNotify]);

  return (
    <section className="js-scroll-page h-full w-full px-3 py-4 pb-10 sm:px-6">
      <div className="mx-auto w-full max-w-[1280px] space-y-4">
        <CalendarToolbar
          title={toolbarTitle} titleKey={toolbarKey} navDir={navDir} isAtToday={isAtToday}
          viewMode={viewMode} prefs={prefs} onViewModeChange={handleViewModeChange}
          onStepPeriod={stepPeriod} onJumpToday={jumpToday} onUpdatePrefs={handleUpdatePrefs}
          onImportIcs={handleImportIcsSync} onExportIcs={handleExportIcs}
        />
        <AnimatedTabPanel panelKey={viewMode} direction={viewDir}>
          {viewMode === "month" && (
            <CalendarMonthGrid
              year={cursorYear} monthIndex={cursorMonth} monthDir={navDir} selectedDate={selectedDate}
              lastDropped={lastDropped} events={events} eventsByDate={eventsByDate} prefs={prefs}
              onSelectDate={setSelectedDate} onQuickAdd={openQuickAdd} onSelectEvent={handleSelectEvent} onMoveEvent={handleMoveEvent}
            />
          )}
          {viewMode === "week" && (
            <CalendarWeekGrid
              anchorDate={selectedDate} selectedDate={selectedDate} weekDir={navDir} lastDropped={lastDropped}
              events={events} eventsByDate={eventsByDate} prefs={prefs} onSelectDate={jumpToIso}
              onQuickAdd={openQuickAdd} onSelectEvent={handleSelectEvent} onMoveEvent={handleMoveEvent} onMoveTimedEvent={handleMoveTimedEvent}
            />
          )}
          {viewMode === "agenda" && (
            <CalendarAgendaList
              events={events} resources={resources} selectedDate={selectedDate} cursorYear={cursorYear}
              cursorMonth={cursorMonth} navDir={navDir} scope={agendaScope} onScopeChange={setAgendaScope}
              onToggleDone={handleToggleDone} onSelectEvent={handleSelectEvent} onOpenResource={onOpenResource} onQuickAdd={openQuickAdd}
            />
          )}
        </AnimatedTabPanel>
        {viewMode !== "agenda" && (
          <CalendarSidePanel
            selectedDate={selectedDate} selectedDayEvents={selectedDayEvents} upcomingEvents={upcomingEvents}
            resources={resources} onQuickAdd={openQuickAdd} onToggleDone={handleToggleDone} onSelectEvent={handleSelectEvent} onOpenResource={onOpenResource}
          />
        )}
      </div>
      <EventDetailModal
        event={detailEvent} resources={resources} messages={messages} onToggleDone={handleToggleDone}
        onEdit={(ev) => { setDetailEventId(null); setEditorState({ open: true, mode: "edit", event: ev, defaultDate: ev.date }); }}
        onDelete={handleDeleteEvent} onOpenResource={onOpenResource} onOpenMail={onOpenMail}
        onOpenComposeDraft={onOpenComposeDraft} onNotify={onNotify} onClose={() => setDetailEventId(null)}
      />
      <EventEditorModal
        open={editorState.open} mode={editorState.mode} initialEvent={editorState.event} defaultDate={editorState.defaultDate}
        defaultStartTime={editorState.defaultStartTime} defaultEndTime={editorState.defaultEndTime}
        resources={resources} weekStartsOn={prefs.weekStartsOn} onSave={handleSaveEvent}
        onDelete={editorState.mode === "edit" && editorState.event ? handleDeleteEvent : undefined} onClose={closeEditor}
      />
    </section>
  );
});
