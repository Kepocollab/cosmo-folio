import { memo, useMemo, type CSSProperties } from "react";
import { createPortal } from "react-dom";
import { AlertTriangle, GripVertical, Plus } from "lucide-react";
import { useMediaQuery } from "../../hooks/useMediaQuery";
import { computeConflictIdsByDate } from "../../lib/scheduleConflicts";
import type { CalendarEvent, CalendarPrefs } from "../../types";
import { CalendarDayOverflowPopover } from "./CalendarDayOverflowPopover";
import {
  CATEGORY_LABELS, buildMonthGrid, compactEventTitle, formatAriaDate,
  indexEventsByDate, resolveEventSwatch, todayIso,
} from "./calendarUtils";
import { useCalendarDrag } from "./useCalendarDrag";
import "./calendar-week.css";

const EMPTY_CELL_EVENTS: CalendarEvent[] = [];

export interface CalendarMonthGridProps {
  year: number;
  monthIndex: number;
  monthDir: number;
  selectedDate: string;
  lastDropped: { eventId: string; targetIso: string } | null;
  events: CalendarEvent[];
  eventsByDate?: Map<string, CalendarEvent[]>;
  prefs: CalendarPrefs;
  onSelectDate: (iso: string) => void;
  onQuickAdd: (iso: string) => void;
  onSelectEvent: (ev: CalendarEvent) => void;
  onMoveEvent: (ev: CalendarEvent, fromIso: string, targetIso: string) => void;
}

export const CalendarMonthGrid = memo(function CalendarMonthGrid({
  year, monthIndex, monthDir, selectedDate, lastDropped, events, eventsByDate,
  prefs, onSelectDate, onQuickAdd, onSelectEvent, onMoveEvent,
}: CalendarMonthGridProps) {
  const today = todayIso();
  const isCompactViewport = useMediaQuery("(max-width: 639px)");
  const maxSlots = isCompactViewport ? 2 : 3;
  const { headers, cells } = useMemo(
    () => buildMonthGrid(year, monthIndex, prefs.weekStartsOn, prefs.showWeekends),
    [year, monthIndex, prefs.weekStartsOn, prefs.showWeekends],
  );
  const resolvedEventsByDate = useMemo(() => eventsByDate ?? indexEventsByDate(events), [eventsByDate, events]);
  const conflictIdsByDate = useMemo(() => computeConflictIdsByDate(events), [events]);
  const gridColsClass = prefs.showWeekends ? "grid-cols-7" : "grid-cols-5";
  const monthKey = `${year}-${monthIndex}-${prefs.weekStartsOn}-${prefs.showWeekends ? "7" : "5"}`;
  const shiftPx = monthDir === 0 ? "0px" : monthDir > 0 ? "14px" : "-14px";
  const { drag, ghostRef, startEventPointerDown, justDraggedRef } = useCalendarDrag({ onDropEvent: onMoveEvent });
  const draggedSwatch = drag ? resolveEventSwatch(drag.event.color) : null;

  return (
    <div className={`js-card cal-week-shell overflow-x-auto overscroll-x-contain rounded-[16px] select-none ${drag ? "cursor-grabbing" : ""}`}>
      <div className="min-w-[350px]">
        <div className={`grid ${gridColsClass} border-b border-[var(--hairline)] bg-[var(--surface-alt)]`}>
          {headers.map((header) => (
            <div key={header} className="px-1.5 py-2 text-center text-[11.5px] font-semibold tracking-[0.04em] text-[var(--muted)] uppercase sm:px-2">
              {header}
            </div>
          ))}
        </div>

        <div className="relative overflow-hidden bg-[var(--hairline)]">
          <div
            key={monthKey}
            style={{ "--cal-shift": shiftPx } as CSSProperties}
            className={`cal-month-enter grid ${gridColsClass} gap-px bg-[var(--hairline)]`}
          >
            {cells.map((cell) => {
              const dayEvents = resolvedEventsByDate.get(cell.iso) ?? EMPTY_CELL_EVENTS;
              const dayConflicts = conflictIdsByDate.get(cell.iso);
              const isToday = cell.iso === today;
              const isSelected = cell.iso === selectedDate;
              const isDropTarget = Boolean(drag) && drag?.hoverIso === cell.iso && drag?.fromIso !== cell.iso;
              const hasOverflow = dayEvents.length > maxSlots;
              const visibleEvents = hasOverflow ? dayEvents.slice(0, maxSlots - 1) : dayEvents;
              const overflowCount = hasOverflow ? dayEvents.length - (maxSlots - 1) : 0;
              const ariaDate = formatAriaDate(cell.iso);

              return (
                <div
                  key={cell.iso}
                  data-calendar-date={cell.iso}
                  onClick={() => { if (!justDraggedRef.current) onSelectDate(cell.iso); }}
                  onDoubleClick={() => onQuickAdd(cell.iso)}
                  className={`group relative flex h-[90px] cursor-pointer flex-col overflow-hidden p-1 transition-colors duration-150 sm:h-[112px] lg:h-[118px] lg:p-1.5 ${
                    isDropTarget
                      ? "z-10 bg-[color-mix(in_srgb,var(--accent)_10%,var(--surface))]"
                      : isSelected
                        ? "z-[1] bg-[color-mix(in_srgb,var(--accent)_5%,var(--surface))]"
                        : !cell.inCurrentMonth
                          ? "bg-[color-mix(in_srgb,var(--bg)_58%,var(--surface))] text-[var(--muted)] hover:bg-[var(--surface-alt)]"
                          : "bg-[var(--surface)] hover:bg-[var(--surface-alt)]"
                  }`}
                >
                  <span
                    aria-hidden="true"
                    className={`pointer-events-none absolute inset-0 border-[1.5px] transition-opacity duration-150 ${
                      isDropTarget
                        ? "border-dashed border-[var(--accent)] opacity-100"
                        : isSelected
                          ? "border-[var(--accent)] opacity-100"
                          : "border-transparent opacity-0"
                    }`}
                  />

                  <div className="mb-0.5 flex shrink-0 items-center justify-between">
                    <button
                      type="button"
                      onClick={(e) => { e.stopPropagation(); if (!justDraggedRef.current) onSelectDate(cell.iso); }}
                      aria-label={`Select ${ariaDate}`}
                      aria-pressed={isSelected}
                      className={`js-press inline-flex h-6 min-w-6 items-center justify-center rounded-full px-1 text-[12px] font-medium tabular-nums transition-colors duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring-edge)] sm:px-1.5 sm:text-[13px] ${
                        isToday
                          ? "bg-[var(--accent)] font-semibold text-[var(--accent-fg)]"
                          : isDropTarget || isSelected
                            ? "bg-[var(--accent-tint)] font-semibold text-[var(--accent)]"
                            : cell.inCurrentMonth
                              ? "text-[var(--fg)] hover:bg-[var(--surface-hover)]"
                              : "text-[var(--muted)] hover:bg-[var(--surface-hover)]"
                      }`}
                    >
                      {cell.day}
                    </button>

                    <div className="flex items-center gap-0.5">
                      {dayConflicts && dayConflicts.size > 0 && (
                        <span title="Overlapping timed events" aria-label="Overlapping timed events" className="inline-flex text-[var(--warn)]">
                          <AlertTriangle className="h-3 w-3" strokeWidth={2} />
                        </span>
                      )}
                      {!drag && (
                        <button
                          type="button"
                          onClick={(e) => { e.stopPropagation(); onQuickAdd(cell.iso); }}
                          title="Add event"
                          aria-label={`Add event on ${ariaDate}`}
                          className="js-press pointer-events-none hidden h-6 w-6 shrink-0 items-center justify-center rounded-full text-[var(--muted)] opacity-0 transition-opacity duration-150 group-hover:pointer-events-auto group-hover:opacity-100 focus-visible:pointer-events-auto focus-visible:opacity-100 hover:bg-[var(--surface-hover)] hover:text-[var(--fg)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring-edge)] sm:inline-flex"
                        >
                          <Plus className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="flex min-h-0 flex-1 flex-col gap-[2px] overflow-hidden">
                    {visibleEvents.map((ev) => {
                      const sw = resolveEventSwatch(ev.color);
                      const isDone = ev.status === "done";
                      const isProvisional = ev.status === "provisional";
                      const hasConflict = Boolean(dayConflicts?.has(ev.id));
                      const isBeingDragged = drag?.event.id === ev.id;
                      const isJustDropped = lastDropped?.eventId === ev.id && lastDropped.targetIso === cell.iso;
                      const cellTitle = compactEventTitle(ev.title);
                      const catInitial = CATEGORY_LABELS[ev.category][0] ?? "E";

                      return (
                        <button
                          key={`${cell.iso}-${ev.id}`}
                          type="button"
                          onPointerDown={(e) => startEventPointerDown(e, ev, cell.iso)}
                          onClick={(e) => { e.stopPropagation(); if (!justDraggedRef.current) onSelectEvent(ev); }}
                          onDoubleClick={(e) => e.stopPropagation()}
                          title={`${ev.title}${hasConflict ? " · Overlaps another event" : ""} — click to inspect, drag to move`}
                          aria-label={`${ev.title}${ev.startTime ? `, ${ev.startTime}` : ""}${hasConflict ? ", overlapping" : ""}`}
                          className={`group/ev relative flex min-h-[24px] w-full min-w-0 shrink-0 touch-none cursor-grab items-center rounded-[6px] text-left transition-[background-color,opacity] duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--focus-ring-edge)] active:cursor-grabbing sm:rounded-[7px] ${
                            isBeingDragged ? "opacity-30 outline-1 outline-dashed outline-[var(--line-strong)]" : ""
                          } ${isJustDropped ? "cal-drop-settle" : ""}`}
                        >
                          {isCompactViewport ? (
                            <span
                              className={`flex min-h-[24px] w-full min-w-0 items-center gap-0.5 rounded-[5px] px-1 py-0.5 text-[11.5px] leading-none font-medium ${sw.pill} ${
                                isProvisional ? `border border-dashed ${sw.border}` : ""
                              } ${hasConflict ? "ring-1 ring-inset ring-[var(--warn)]/60" : ""}`}
                            >
                              <span className={`shrink-0 font-semibold ${sw.text}`}>{catInitial}</span>
                              <span
                                data-done={isDone ? "true" : "false"}
                                className={`js-strikethrough-line min-w-0 flex-1 truncate ${isDone ? "text-[var(--muted)]" : "text-[var(--fg)]"}`}
                              >
                                {cellTitle}
                              </span>
                            </span>
                          ) : (
                            <span
                              className={`flex min-h-[24px] w-full min-w-0 items-center gap-1.5 rounded-[7px] px-1.5 py-[2px] text-[11.5px] leading-[16px] font-medium tracking-[-0.01em] transition-colors duration-150 lg:px-2 ${sw.pill} ${
                                isProvisional ? `border border-dashed ${sw.border}` : ""
                              } ${hasConflict ? "ring-1 ring-inset ring-[var(--warn)]/60" : ""}`}
                            >
                              <span className={`h-2.5 w-[3px] shrink-0 rounded-full ${sw.dot}`} />
                              <span className={`flex min-w-0 flex-1 items-center overflow-hidden ${!ev.startTime ? "md:group-hover/ev:pr-3.5" : ""}`}>
                                <span
                                  data-done={isDone ? "true" : "false"}
                                  className={`js-strikethrough-line max-w-full truncate ${isDone ? "text-[var(--muted)]" : "text-[var(--fg)]"}`}
                                >
                                  {cellTitle}
                                </span>
                              </span>
                              {hasConflict && (
                                <AlertTriangle className="hidden h-3 w-3 shrink-0 text-[var(--warn)] md:inline" strokeWidth={2} />
                              )}
                              {ev.startTime && (
                                <span className="hidden shrink-0 tabular-nums text-[11.5px] font-normal text-[var(--muted)] transition-opacity duration-150 group-hover/ev:opacity-0 md:inline">
                                  {ev.startTime}
                                </span>
                              )}
                              <GripVertical className="pointer-events-none absolute top-1/2 right-1 hidden h-3 w-3 -translate-y-1/2 text-[var(--muted)] opacity-0 transition-opacity duration-150 group-hover/ev:opacity-65 md:block" />
                            </span>
                          )}
                        </button>
                      );
                    })}

                    {overflowCount > 0 && (
                      <div className="shrink-0 [&>button]:px-1 [&>button]:text-[11.5px] [&>button]:leading-[1.15]">
                        <CalendarDayOverflowPopover
                          iso={cell.iso} dayEvents={dayEvents} overflowCount={overflowCount} onSelectEvent={onSelectEvent}
                        />
                      </div>
                    )}
                  </div>

                  {isDropTarget && drag && draggedSwatch && (
                    <div
                      aria-hidden="true"
                      className={`cal-drop-preview pointer-events-none absolute inset-x-1 bottom-1 z-20 flex items-center gap-1.5 truncate rounded-[6px] border border-dashed bg-[var(--surface)] px-1.5 py-[2px] text-[11.5px] font-medium shadow-[var(--shadow-card)] ${draggedSwatch.border} text-[var(--fg)]`}
                    >
                      <span className={`h-2.5 w-[3px] shrink-0 rounded-full ${draggedSwatch.dot}`} />
                      <span className="truncate">{compactEventTitle(drag.event.title)}</span>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {drag && draggedSwatch && typeof document !== "undefined" &&
        createPortal(
          <div
            ref={ghostRef}
            style={{
              position: "fixed", left: 0, top: 0, width: drag.width, pointerEvents: "none", zIndex: 90, willChange: "transform",
              transform: `translate3d(${drag.initialX - drag.offsetX}px, ${drag.initialY - drag.offsetY}px, 0)`,
            }}
          >
            <div className={`cal-ghost-lift flex items-center gap-2 rounded-[10px] border bg-[var(--surface)] px-3 py-2 text-[12.5px] font-semibold text-[var(--fg)] shadow-[var(--shadow-popover)] ${draggedSwatch.border}`}>
              <span className={`h-3.5 w-1.5 shrink-0 rounded-full ${draggedSwatch.dot}`} />
              <span className="min-w-0 flex-1 truncate">{drag.event.title}</span>
            </div>
          </div>,
          document.body,
        )}
    </div>
  );
});
