import { memo, useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { computeConflictIdsByDate } from "../../lib/scheduleConflicts";
import type { CalendarEvent, CalendarPrefs } from "../../types";
import { CalendarWeekAllDayRow } from "./CalendarWeekAllDayRow";
import { CalendarWeekEventChip } from "./CalendarWeekEventChip";
import { buildWeekDays, formatAriaDate, indexEventsByDate, shiftIsoDate, todayIso } from "./calendarUtils";
import {
  ROW_HEIGHT, computeWeekHourBounds, formatMinutesHm, hourFromColumnClick,
  layoutWeekDayEvents, pad2, parseMinutes, resolveDayTimedSlices,
} from "./calendarWeekHelpers";
import { useWeekEventDrag } from "./useWeekEventDrag";
import "./calendar-week.css";

const EMPTY_DAY_EVENTS: CalendarEvent[] = [];

export interface CalendarWeekGridProps {
  anchorDate: string;
  selectedDate: string;
  weekDir: number;
  lastDropped?: { eventId: string; targetIso: string } | null;
  events: CalendarEvent[];
  eventsByDate?: Map<string, CalendarEvent[]>;
  prefs: CalendarPrefs;
  onSelectDate: (iso: string) => void;
  onQuickAdd: (iso: string, startTime?: string, endTime?: string) => void;
  onSelectEvent: (ev: CalendarEvent) => void;
  onMoveEvent?: (ev: CalendarEvent, fromIso: string, targetIso: string) => void;
  onMoveTimedEvent?: (ev: CalendarEvent, targetIso: string, startTime: string, endTime: string, endDate?: string) => void;
}

export const CalendarWeekGrid = memo(function CalendarWeekGrid({
  anchorDate, selectedDate, weekDir, lastDropped, events, eventsByDate, prefs,
  onSelectDate, onQuickAdd, onSelectEvent, onMoveEvent, onMoveTimedEvent,
}: CalendarWeekGridProps) {
  const today = todayIso();
  const [nowMinutes, setNowMinutes] = useState(() => { const d = new Date(); return d.getHours() * 60 + d.getMinutes(); });
  const gridBodyRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const tick = () => { const d = new Date(); setNowMinutes(d.getHours() * 60 + d.getMinutes()); };
    let timer: number | null = null;
    const sync = () => {
      if (document.hidden) { if (timer !== null) { window.clearInterval(timer); timer = null; } return; }
      tick();
      if (timer === null) timer = window.setInterval(tick, 60_000);
    };
    sync();
    document.addEventListener("visibilitychange", sync);
    return () => { document.removeEventListener("visibilitychange", sync); if (timer !== null) window.clearInterval(timer); };
  }, []);

  const days = useMemo(() => buildWeekDays(anchorDate, prefs.weekStartsOn, prefs.showWeekends), [anchorDate, prefs.weekStartsOn, prefs.showWeekends]);
  const resolvedByDate = useMemo(() => eventsByDate ?? indexEventsByDate(events), [eventsByDate, events]);
  const conflictIdsByDate = useMemo(() => computeConflictIdsByDate(events), [events]);

  const { startHour: baseStartHour, endHour: baseEndHour } = useMemo(() => {
    const weekTimed: CalendarEvent[] = [];
    for (const day of days) {
      for (const item of resolveDayTimedSlices(day.iso, resolvedByDate.get(day.iso) ?? EMPTY_DAY_EVENTS)) weekTimed.push(item.slice);
    }
    return computeWeekHourBounds(weekTimed);
  }, [days, resolvedByDate]);

  const { dragState, justDraggedRef, beginPointer, effectiveStartHour: startHour, effectiveEndHour: endHour } = useWeekEventDrag({
    gridBodyRef, startHour: baseStartHour, endHour: baseEndHour, onMoveTimedEvent,
  });

  const handleResizeByMinutes = useCallback((ev: CalendarEvent, deltaMinutes: number) => {
    if (!onMoveTimedEvent) return;
    if (ev.endDate && ev.endDate > shiftIsoDate(ev.date, 1)) return;
    const startMin = parseMinutes(ev.startTime);
    if (startMin === null) return;
    const rawEnd = parseMinutes(ev.endTime);
    const hasEndDate = Boolean(ev.endDate && ev.endDate > ev.date);
    const isOvernight = hasEndDate || (rawEnd !== null && rawEnd < startMin);
    const curEndAbs = rawEnd !== null ? (isOvernight ? rawEnd + 1440 : rawEnd) : startMin + 60;
    const curDur = Math.max(15, curEndAbs - startMin);
    const nextDur = Math.max(isOvernight ? 30 : 15, Math.min(isOvernight ? 1440 : 1439 - startMin, curDur + deltaMinutes));
    if (nextDur === curDur) return;
    const nextEndAbs = startMin + nextDur;
    const crossesMidnight = nextEndAbs > 1440;
    const nextEndTime = nextEndAbs === 1440 ? "23:59" : formatMinutesHm(crossesMidnight ? nextEndAbs - 1440 : nextEndAbs);
    const nextEndDate = crossesMidnight ? (shiftIsoDate(ev.date, 1) ?? ev.endDate) : ev.date;
    if (isOvernight) onMoveTimedEvent(ev, ev.date, formatMinutesHm(startMin), nextEndTime, nextEndDate);
    else onMoveTimedEvent(ev, ev.date, formatMinutesHm(startMin), nextEndTime);
  }, [onMoveTimedEvent]);

  const hours = useMemo(() => Array.from({ length: Math.max(1, endHour - startHour) }, (_, i) => startHour + i), [startHour, endHour]);
  const hasTodayInWeek = days.some((d) => d.iso === today);
  const showNowLine = nowMinutes >= startHour * 60 && nowMinutes <= endHour * 60;
  const nowTop = ((nowMinutes - startHour * 60) / 60) * ROW_HEIGHT;

  const rowTemplate = "58px minmax(0, 1fr)";
  const dayColTemplate = `repeat(${days.length}, minmax(0, 1fr))`;
  const weekKey = `${days[0]?.iso ?? anchorDate}-${days.length}`;
  const shiftPx = weekDir === 0 ? "0px" : weekDir > 0 ? "12px" : "-12px";
  const glideStyle = { gridTemplateColumns: dayColTemplate, "--week-shift": shiftPx } as CSSProperties;

  return (
    <div className="js-card cal-week-shell overflow-x-auto overscroll-x-contain rounded-[16px] select-none">
      <div className={days.length > 5 ? "min-w-[580px]" : "min-w-[440px]"}>
        <div style={{ gridTemplateColumns: rowTemplate }} className="grid border-b border-[var(--hairline)] bg-[var(--surface-alt)]">
          <div className="sticky left-0 z-20 border-r border-[var(--hairline)] bg-[var(--surface-alt)] px-2 py-2.5" />
          <div className="min-w-0 overflow-x-clip">
            <div key={weekKey} style={glideStyle} className="cal-week-enter relative z-0 grid">
              {days.map((day) => {
                const isToday = day.iso === today;
                const isSelected = day.iso === selectedDate;
                return (
                  <button
                    key={day.iso}
                    type="button"
                    aria-label={`Select ${formatAriaDate(day.iso)}`}
                    aria-pressed={isSelected}
                    onClick={() => onSelectDate(day.iso)}
                    className={`flex flex-col items-center gap-1 border-r border-[var(--hairline)] px-2 py-2.5 transition-colors duration-150 last:border-r-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--focus-ring-edge)] ${
                      isSelected ? "bg-[var(--accent-tint)]/25" : "hover:bg-[var(--surface)]/60"
                    }`}
                  >
                    <span className="text-[11.5px] font-semibold tracking-[0.04em] text-[var(--muted)] uppercase">{day.weekday}</span>
                    <span
                      className={`inline-flex h-7 w-7 items-center justify-center rounded-full text-[13.5px] font-semibold tabular-nums transition-colors duration-150 ${
                        isToday ? "bg-[var(--accent)] text-[var(--accent-fg)]" : isSelected ? "border border-[var(--accent)] text-[var(--accent)]" : "text-[var(--fg)]"
                      }`}
                    >
                      {day.dayNum}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        <CalendarWeekAllDayRow
          days={days} selectedDate={selectedDate} weekKey={weekKey}
          rowTemplate={rowTemplate} glideStyle={glideStyle} eventsByDate={resolvedByDate}
          onSelectDate={onSelectDate} onQuickAdd={onQuickAdd} onSelectEvent={onSelectEvent} onMoveEvent={onMoveEvent}
        />

        <div ref={gridBodyRef} style={{ gridTemplateColumns: rowTemplate }} className="relative grid bg-[var(--surface)]">
          <div className="sticky left-0 z-20 border-r border-[var(--hairline)] bg-[var(--surface)]">
            {hours.map((h, idx) => {
              const labelCenter = idx === 0 ? 10 : idx * ROW_HEIGHT;
              const hideForNow = hasTodayInWeek && showNowLine && Math.abs(labelCenter - nowTop) < 16;
              return (
                <div
                  key={h}
                  style={{ height: ROW_HEIGHT }}
                  className="flex items-start justify-end pr-2 text-[11.5px] leading-none font-medium tabular-nums text-[var(--muted)]"
                >
                  <span
                    className={`${idx === 0 ? "pt-1" : "-translate-y-1/2 bg-[var(--surface)] px-0.5"}${
                      hideForNow ? " opacity-0" : ""
                    }`}
                  >
                    {pad2(h)}:00
                  </span>
                </div>
              );
            })}
            {hasTodayInWeek && showNowLine && (
              <span
                aria-hidden="true"
                style={{ top: nowTop }}
                className="pointer-events-none absolute right-1 z-30 -translate-y-1/2 rounded-full bg-[var(--accent)] px-1 py-[1px] text-[11.5px] font-semibold leading-tight tabular-nums text-[var(--accent-fg)]"
              >
                {formatMinutesHm(nowMinutes)}
              </span>
            )}
          </div>

          <div className="min-w-0 overflow-x-clip">
            <div key={weekKey} style={glideStyle} className="cal-week-enter relative z-0 grid">
              {days.map((day) => {
                const isToday = day.iso === today;
                const isSelected = day.iso === selectedDate;
                const dayConflicts = conflictIdsByDate.get(day.iso);
                const slices = resolveDayTimedSlices(day.iso, resolvedByDate.get(day.iso) ?? EMPTY_DAY_EVENTS);
                const sliceMetaById = new Map(slices.map((s) => [s.slice.id, s]));
                const laidOut = layoutWeekDayEvents(slices.map((s) => s.slice), startHour, endHour);

                return (
                  <div
                    key={day.iso}
                    data-week-day-col={day.iso}
                    onClick={() => onSelectDate(day.iso)}
                    onDoubleClick={(e) => {
                      const h = hourFromColumnClick(e.clientY, e.currentTarget.getBoundingClientRect().top, startHour, endHour);
                      onSelectDate(day.iso);
                      onQuickAdd(day.iso, `${pad2(h)}:00`, h >= 23 ? "23:59" : `${pad2(h + 1)}:00`);
                    }}
                    title="Double-click to add an event in this slot"
                    className={`cal-week-hour-bg relative cursor-pointer border-r border-[var(--hairline)] transition-colors duration-150 last:border-r-0 ${
                      isSelected ? "bg-[var(--accent-tint)]/10" : ""
                    }`}
                    style={{ height: hours.length * ROW_HEIGHT }}
                  >
                    {dragState && dragState.iso === day.iso && (
                      <div
                        style={{
                          top: ((dragState.startMin - startHour * 60) / 60) * ROW_HEIGHT + 2,
                          height: Math.max(24, (dragState.durMin / 60) * ROW_HEIGHT - 4),
                        }}
                        className="pointer-events-none absolute inset-x-1 z-20 rounded-[8px] border border-dashed border-[var(--accent)] bg-[var(--accent-tint)]/45 px-2 py-0.5 text-[11.5px] font-medium tabular-nums text-[var(--accent)]"
                      >
                        {formatMinutesHm(dragState.startMin)} –{" "}
                        {formatMinutesHm(Math.min(23 * 60 + 59, dragState.startMin + dragState.durMin))}
                      </div>
                    )}

                    {isToday && showNowLine && (
                      <div
                        aria-hidden="true"
                        style={{ top: nowTop }}
                        className="pointer-events-none absolute inset-x-0 z-20 flex -translate-y-1/2 items-center"
                      >
                        <span className="h-2.5 w-[3px] shrink-0 rounded-full bg-[var(--accent)]" />
                        <span className="h-[1.5px] flex-1 bg-[var(--accent)]" />
                      </div>
                    )}

                    {laidOut.map(({ event: ev, top, height, col, cols }) => {
                      const meta = sliceMetaById.get(ev.id);
                      const sourceEv = meta?.source ?? ev;
                      const isSingleNight = !sourceEv.endDate || sourceEv.endDate <= sourceEv.date || shiftIsoDate(sourceEv.date, 1) === sourceEv.endDate;
                      const canDrag = Boolean(onMoveTimedEvent && !meta?.isOvernight);
                      const canResize = Boolean(onMoveTimedEvent && sourceEv.date === day.iso && isSingleNight);
                      return (
                        <CalendarWeekEventChip
                          key={`${day.iso}-${ev.id}`}
                          dayIso={day.iso}
                          ev={ev}
                          sourceEv={sourceEv}
                          top={top}
                          height={height}
                          col={col}
                          cols={cols}
                          canDrag={canDrag}
                          canResize={canResize}
                          hasConflict={Boolean(dayConflicts?.has(sourceEv.id) || cols >= 2)}
                          isBeingDragged={dragState?.ev.id === sourceEv.id}
                          isJustDropped={Boolean(lastDropped && lastDropped.eventId === sourceEv.id && lastDropped.targetIso === day.iso)}
                          justDraggedRef={justDraggedRef}
                          onSelectEvent={onSelectEvent}
                          onBeginPointer={beginPointer}
                          onResizeByMinutes={onMoveTimedEvent ? handleResizeByMinutes : undefined}
                        />
                      );
                    })}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
});
