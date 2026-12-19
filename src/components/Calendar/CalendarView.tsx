import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { exportEventsToIcs, parseIcsToEvents } from "../../lib/ics";
import type { CalendarEvent, CalendarPrefs, CalendarViewMode, MailMessage, ResourceItem } from "../../types";
import { AnimatedTabPanel } from "../shared/AnimatedTabPanel";
import { hasFloatingOverlay } from "../shared/ModalShell";
import { CalendarAgendaList } from "./CalendarAgendaList";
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

export interface CalendarViewProps {
  events: CalendarEvent[];
  resources: ResourceItem[];
  messages: MailMessage[];
  prefs: CalendarPrefs;
  isActive: boolean;
  focusRequest: { eventId?: string; date: string; rev: number } | null;
  newModalOpen: boolean;
  onCloseNewModal: () => void;
  onUpsertEvent: (ev: CalendarEvent) => void;
  onUpsertEventsBatch: (batch: CalendarEvent[]) => void;
  onMoveEventDate: (id: string, targetIso: string) => void;
  onMoveTimedEvent: (id: string, targetIso: string, startTime: string, endTime: string) => void;
  onToggleDone: (id: string) => void;
  onDeleteEvent: (ev: CalendarEvent) => void;
  onUpdatePrefs: (next: CalendarPrefs) => void;
  onOpenResource: (resourceId: string) => void;
  onOpenMail: (mailId: string) => void;
  onNotify: (msg: string, tone?: "neutral" | "accent" | "danger") => void;
}

interface EditorState {
  open: boolean;
  event: CalendarEvent | null;
  defaultDate: string;
  defaultStartTime?: string;
  defaultEndTime?: string;
}

const EMPTY_DAY_EVENTS: CalendarEvent[] = [];
const VIEW_ORDER: Record<CalendarViewMode, number> = { month: 0, week: 1, agenda: 2 };

function isEditableTarget(el: HTMLElement | null): boolean {
  return Boolean(el && (el.isContentEditable || el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.tagName === "SELECT"));
}

export const CalendarView = memo(function CalendarView({
  events, resources, messages, prefs, isActive, focusRequest, newModalOpen, onCloseNewModal,
  onUpsertEvent, onUpsertEventsBatch, onMoveEventDate, onMoveTimedEvent, onToggleDone,
  onDeleteEvent, onUpdatePrefs, onOpenResource, onOpenMail, onNotify,
}: CalendarViewProps) {
  const [viewMode, setViewMode] = useState<CalendarViewMode>("month");
  const [viewDir, setViewDir] = useState(0);
  const [cursorYear, setCursorYear] = useState(() => new Date().getFullYear());
  const [cursorMonth, setCursorMonth] = useState(() => new Date().getMonth());
  const [selectedDate, setSelectedDate] = useState(() => todayIso());
  const [navDir, setNavDir] = useState(0);
  const [lastDropped, setLastDropped] = useState<{ eventId: string; targetIso: string } | null>(null);
  const [detailEventId, setDetailEventId] = useState<string | null>(null);
  const [editorState, setEditorState] = useState<EditorState>(() => ({ open: false, event: null, defaultDate: todayIso() }));

  const lastFocusRevRef = useRef<number | null>(null);
  const dropTimerRef = useRef<number | null>(null);
  const selectedDateRef = useRef(selectedDate);
  selectedDateRef.current = selectedDate;

  useEffect(() => () => { if (dropTimerRef.current !== null) window.clearTimeout(dropTimerRef.current); }, []);

  const jumpToIso = useCallback((iso: string) => {
    setSelectedDate(iso);
    const [y, m] = iso.split("-").map(Number);
    if (y && m) { setNavDir(0); setCursorYear(y); setCursorMonth(m - 1); }
  }, []);

  useEffect(() => {
    if (!focusRequest || focusRequest.rev === lastFocusRevRef.current) return;
    lastFocusRevRef.current = focusRequest.rev;
    const matched = focusRequest.eventId ? events.find((e) => e.id === focusRequest.eventId) : undefined;
    const targetDate = focusRequest.date || matched?.date;
    if (targetDate) jumpToIso(targetDate);
    setDetailEventId(focusRequest.eventId ?? null);
  }, [focusRequest, events, jumpToIso]);

  useEffect(() => {
    if (!newModalOpen) return;
    setDetailEventId(null);
    setEditorState({ open: true, event: null, defaultDate: selectedDateRef.current });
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
  const weekStartIso = useMemo(() => buildWeekDays(selectedDate, prefs.weekStartsOn, prefs.showWeekends)[0]?.iso ?? selectedDate, [selectedDate, prefs.weekStartsOn, prefs.showWeekends]);
  const toolbarTitle = viewMode === "week" ? formatWeekRangeTitle(selectedDate, prefs.weekStartsOn, prefs.showWeekends) : formatMonthTitle(cursorYear, cursorMonth);
  const toolbarKey = viewMode === "week" ? `week-${weekStartIso}-${prefs.showWeekends ? "7" : "5"}` : `month-${cursorYear}-${cursorMonth}`;

  const stepPeriod = useCallback((delta: number) => {
    setNavDir(delta > 0 ? 1 : -1);
    if (viewMode === "week") {
      const nextIso = shiftIsoDate(selectedDate, delta * 7);
      setSelectedDate(nextIso);
      const [y, m] = nextIso.split("-").map(Number);
      if (y && m) { setCursorYear(y); setCursorMonth(m - 1); }
      return;
    }
    const next = new Date(cursorYear, cursorMonth + delta, 1);
    setCursorYear(next.getFullYear());
    setCursorMonth(next.getMonth());
  }, [viewMode, selectedDate, cursorYear, cursorMonth]);

  const jumpToday = useCallback(() => {
    const now = new Date();
    const today = todayIso();
    if (viewMode === "week") {
      setNavDir(today === selectedDate ? 0 : today > selectedDate ? 1 : -1);
    } else {
      const diff = (now.getFullYear() * 12 + now.getMonth()) - (cursorYear * 12 + cursorMonth);
      setNavDir(diff === 0 ? 0 : diff > 0 ? 1 : -1);
    }
    setCursorYear(now.getFullYear());
    setCursorMonth(now.getMonth());
    setSelectedDate(today);
  }, [viewMode, selectedDate, cursorYear, cursorMonth]);

  const handleViewModeChange = useCallback((mode: CalendarViewMode) => {
    if (mode === viewMode) return;
    setViewDir(VIEW_ORDER[mode] > VIEW_ORDER[viewMode] ? 1 : -1);
    if (mode === "week") {
      const prefix = `${cursorYear}-${String(cursorMonth + 1).padStart(2, "0")}`;
      if (!selectedDate.startsWith(prefix)) {
        const today = todayIso();
        setSelectedDate(today.startsWith(prefix) ? today : `${prefix}-01`);
      }
    }
    setViewMode(mode);
  }, [viewMode, cursorYear, cursorMonth, selectedDate]);

  const openQuickAdd = useCallback((iso: string, startTime?: string, endTime?: string) => {
    setDetailEventId(null);
    setEditorState({ open: true, event: null, defaultDate: iso, defaultStartTime: startTime, defaultEndTime: endTime });
  }, []);

  const closeEditor = useCallback(() => {
    setEditorState((prev) => ({ ...prev, open: false }));
    if (newModalOpen) onCloseNewModal();
  }, [newModalOpen, onCloseNewModal]);

  const handleSaveEvent = useCallback((ev: CalendarEvent) => {
    const isEdit = Boolean(editorState.event);
    onUpsertEvent(ev);
    closeEditor();
    jumpToIso(ev.date);
    onNotify(isEdit ? "Event updated" : "Event added", "accent");
  }, [editorState.event, onUpsertEvent, closeEditor, jumpToIso, onNotify]);

  const handleDeleteEvent = useCallback((ev: CalendarEvent) => {
    onDeleteEvent(ev);
    setDetailEventId((cur) => (cur === ev.id ? null : cur));
    if (editorState.event?.id === ev.id) closeEditor();
  }, [onDeleteEvent, editorState.event, closeEditor]);

  const handleMoveEvent = useCallback((ev: CalendarEvent, _fromIso: string, targetIso: string) => {
    onMoveEventDate(ev.id, targetIso);
    setSelectedDate(targetIso);
    setLastDropped({ eventId: ev.id, targetIso });
    if (dropTimerRef.current !== null) window.clearTimeout(dropTimerRef.current);
    dropTimerRef.current = window.setTimeout(() => { setLastDropped(null); dropTimerRef.current = null; }, 1200);
    onNotify(`Moved "${compactEventTitle(ev.title)}" to ${formatShortDate(targetIso)}`, "neutral");
  }, [onMoveEventDate, onNotify]);

  const handleMoveTimedEvent = useCallback((ev: CalendarEvent, targetIso: string, startTime: string, endTime: string) => {
    onMoveTimedEvent(ev.id, targetIso, startTime, endTime);
    onNotify(`Updated "${compactEventTitle(ev.title)}" · ${startTime}–${endTime}`, "neutral");
  }, [onMoveTimedEvent, onNotify]);

  const handleExportIcs = useCallback(() => {
    const url = URL.createObjectURL(new Blob([exportEventsToIcs(events)], { type: "text/calendar;charset=utf-8" }));
    const link = Object.assign(document.createElement("a"), { href: url, download: "folio-calendar.ics" });
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    onNotify(`Exported ${events.length} event${events.length === 1 ? "" : "s"} to .ics`, "accent");
  }, [events, onNotify]);

  const handleImportIcs = useCallback(async (file: File) => {
    try {
      const imported = parseIcsToEvents(await file.text());
      if (imported.length === 0) { onNotify("No valid events found in this .ics file", "danger"); return; }
      onUpsertEventsBatch(imported);
      onNotify(`Imported ${imported.length} event${imported.length === 1 ? "" : "s"} from .ics`, "accent");
    } catch { onNotify("Unable to read .ics file", "danger"); }
  }, [onUpsertEventsBatch, onNotify]);

  useEffect(() => {
    if (!isActive) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || e.defaultPrevented || editorState.open || detailEvent || hasFloatingOverlay()) return;
      const target = e.target as HTMLElement | null;
      if (isEditableTarget(target)) return;
      const key = e.key.toLowerCase();
      if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
        if (target?.closest('[role="tablist"]')) return;
        e.preventDefault();
        stepPeriod(e.key === "ArrowRight" ? 1 : -1);
      } else if (key === "t") { e.preventDefault(); jumpToday(); }
      else if (key === "n") { e.preventDefault(); openQuickAdd(selectedDate); }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isActive, editorState.open, detailEvent, stepPeriod, jumpToday, openQuickAdd, selectedDate]);

  const handleSelectEvent = useCallback((ev: CalendarEvent) => setDetailEventId(ev.id), []);
  const handleImportIcsSync = useCallback((f: File) => { void handleImportIcs(f); }, [handleImportIcs]);

  return (
    <section className="js-scroll-page h-full w-full px-3 py-4 pb-10 sm:px-6">
      <div className="mx-auto w-full max-w-[1280px] space-y-4">
        <CalendarToolbar
          title={toolbarTitle} titleKey={toolbarKey} navDir={navDir} viewMode={viewMode} prefs={prefs}
          onViewModeChange={handleViewModeChange} onStepPeriod={stepPeriod} onJumpToday={jumpToday}
          onUpdatePrefs={onUpdatePrefs} onImportIcs={handleImportIcsSync} onExportIcs={handleExportIcs}
        />
        <AnimatedTabPanel panelKey={viewMode} direction={viewDir}>
          <div className="space-y-4">
            {viewMode === "month" && (
              <CalendarMonthGrid
                year={cursorYear} monthIndex={cursorMonth} monthDir={navDir} selectedDate={selectedDate}
                lastDropped={lastDropped} events={events} eventsByDate={eventsByDate} prefs={prefs}
                onSelectDate={setSelectedDate} onQuickAdd={openQuickAdd}
                onSelectEvent={handleSelectEvent} onMoveEvent={handleMoveEvent}
              />
            )}
            {viewMode === "week" && (
              <CalendarWeekGrid
                anchorDate={selectedDate} selectedDate={selectedDate} weekDir={navDir}
                events={events} eventsByDate={eventsByDate} prefs={prefs}
                onSelectDate={jumpToIso} onQuickAdd={openQuickAdd}
                onSelectEvent={handleSelectEvent} onMoveTimedEvent={handleMoveTimedEvent}
              />
            )}
            {viewMode !== "agenda" && (
              <CalendarSidePanel
                selectedDate={selectedDate} selectedDayEvents={selectedDayEvents}
                upcomingEvents={upcomingEvents} resources={resources} onQuickAdd={openQuickAdd}
                onToggleDone={onToggleDone} onSelectEvent={handleSelectEvent}
                onOpenResource={onOpenResource}
              />
            )}
            {viewMode === "agenda" && (
              <CalendarAgendaList
                events={events} resources={resources} selectedDate={selectedDate}
                cursorYear={cursorYear} cursorMonth={cursorMonth} onToggleDone={onToggleDone}
                onSelectEvent={handleSelectEvent} onOpenResource={onOpenResource}
                onQuickAdd={openQuickAdd}
              />
            )}
          </div>
        </AnimatedTabPanel>
      </div>
      <EventDetailModal
        event={detailEvent} resources={resources} messages={messages} onToggleDone={onToggleDone}
        onEdit={(ev) => { setDetailEventId(null); setEditorState({ open: true, event: ev, defaultDate: ev.date }); }}
        onDelete={handleDeleteEvent} onOpenResource={onOpenResource} onOpenMail={onOpenMail} onClose={() => setDetailEventId(null)}
      />
      <EventEditorModal
        open={editorState.open} mode={editorState.event ? "edit" : "create"}
        initialEvent={editorState.event} defaultDate={editorState.defaultDate}
        defaultStartTime={editorState.defaultStartTime} defaultEndTime={editorState.defaultEndTime}
        resources={resources} weekStartsOn={prefs.weekStartsOn} onSave={handleSaveEvent}
        onDelete={editorState.event ? handleDeleteEvent : undefined} onClose={closeEditor}
      />
    </section>
  );
});
