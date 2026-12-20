import type { CSSProperties } from "react";
import { createPortal } from "react-dom";
import type { CalendarEvent } from "../../types";
import { compactEventTitle, resolveEventSwatch, type CalendarWeekDay } from "./calendarUtils";
import { useCalendarDrag } from "./useCalendarDrag";

const EMPTY_DAY_EVENTS: CalendarEvent[] = [];

export interface CalendarWeekAllDayRowProps {
  days: CalendarWeekDay[];
  selectedDate: string;
  weekKey: string;
  rowTemplate: string;
  glideStyle: CSSProperties;
  eventsByDate: Map<string, CalendarEvent[]>;
  onSelectDate: (iso: string) => void;
  onQuickAdd: (iso: string) => void;
  onSelectEvent: (ev: CalendarEvent) => void;
  onMoveEvent?: (ev: CalendarEvent, fromIso: string, targetIso: string) => void;
}

export function CalendarWeekAllDayRow({
  days, selectedDate, weekKey, rowTemplate, glideStyle, eventsByDate,
  onSelectDate, onQuickAdd, onSelectEvent, onMoveEvent,
}: CalendarWeekAllDayRowProps) {
  const { drag, ghostRef, startEventPointerDown, justDraggedRef } = useCalendarDrag({
    onDropEvent: (ev, fromIso, targetIso) => { onMoveEvent?.(ev, fromIso, targetIso); },
  });
  const draggedSwatch = drag ? resolveEventSwatch(drag.event.color) : null;

  return (
    <>
      <div style={{ gridTemplateColumns: rowTemplate }} className="grid border-b border-[var(--hairline)] bg-[var(--surface)]">
        <div className="sticky left-0 z-20 flex items-center justify-end border-r border-[var(--hairline)] bg-[var(--surface)] px-1.5 py-2 text-[11.5px] font-medium text-[var(--muted)]">
          All day
        </div>
        <div className="min-w-0 overflow-x-clip">
          <div key={weekKey} style={glideStyle} className="cal-week-enter relative z-0 grid">
            {days.map((day) => {
              const isSelected = day.iso === selectedDate;
              const isDropTarget = Boolean(drag) && drag?.hoverIso === day.iso && drag?.fromIso !== day.iso;
              const allDay = (eventsByDate.get(day.iso) ?? EMPTY_DAY_EVENTS).filter((ev) => !ev.startTime);

              return (
                <div
                  key={day.iso}
                  data-calendar-date={day.iso}
                  onClick={() => { if (!justDraggedRef.current) onSelectDate(day.iso); }}
                  onDoubleClick={() => onQuickAdd(day.iso)}
                  className={`flex min-h-[38px] flex-col gap-1 border-r border-[var(--hairline)] p-1.5 transition-colors duration-150 last:border-r-0 ${
                    isDropTarget
                      ? "bg-[color-mix(in_srgb,var(--accent)_10%,var(--surface))] outline-1 -outline-offset-1 outline-dashed outline-[var(--accent)]"
                      : isSelected
                        ? "bg-[var(--accent-tint)]/10"
                        : ""
                  }`}
                >
                  {allDay.map((ev) => {
                    const sw = resolveEventSwatch(ev.color);
                    const isDone = ev.status === "done";
                    const isBeingDragged = drag?.event.id === ev.id;

                    return (
                      <button
                        key={ev.id}
                        type="button"
                        onPointerDown={(e) => {
                          if (onMoveEvent) startEventPointerDown(e, ev, day.iso);
                        }}
                        onClick={(e) => {
                          e.stopPropagation();
                          if (!justDraggedRef.current) onSelectEvent(ev);
                        }}
                        onDoubleClick={(e) => e.stopPropagation()}
                        title={onMoveEvent ? `${ev.title} — drag to move` : ev.title}
                        aria-label={ev.title}
                        className={`flex min-h-[24px] w-full items-center gap-1.5 rounded-[7px] px-2 py-1 text-left text-[11.5px] font-medium transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--focus-ring-edge)] ${sw.pill} ${
                          onMoveEvent ? "touch-none cursor-grab active:cursor-grabbing" : ""
                        } ${ev.status === "provisional" ? `border border-dashed ${sw.border}` : ""} ${
                          isBeingDragged ? "opacity-35 outline-1 outline-dashed outline-[var(--line-strong)]" : ""
                        }`}
                      >
                        <span className={`h-2.5 w-[3px] shrink-0 rounded-full ${sw.dot}`} />
                        <span className="flex min-w-0 flex-1 items-center overflow-hidden">
                          <span
                            data-done={isDone ? "true" : "false"}
                            className={`js-strikethrough-line max-w-full truncate ${isDone ? "text-[var(--muted)]" : "text-[var(--fg)]"}`}
                          >
                            {compactEventTitle(ev.title)}
                          </span>
                        </span>
                      </button>
                    );
                  })}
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
            <div className={`cal-ghost-lift flex items-center gap-2 rounded-[10px] border bg-[var(--surface)] px-3 py-1.5 text-[12px] font-semibold text-[var(--fg)] shadow-[var(--shadow-popover)] ${draggedSwatch.border}`}>
              <span className={`h-3 w-1.5 shrink-0 rounded-full ${draggedSwatch.dot}`} />
              <span className="min-w-0 flex-1 truncate">{drag.event.title}</span>
            </div>
          </div>,
          document.body,
        )}
    </>
  );
}
