import type { PointerEvent as ReactPointerEvent, RefObject } from "react";
import type { CalendarEvent } from "../../types";
import { resolveEventSwatch } from "./calendarUtils";

export interface CalendarWeekEventChipProps {
  dayIso: string;
  ev: CalendarEvent;
  sourceEv: CalendarEvent;
  top: number;
  height: number;
  col: number;
  cols: number;
  canDrag: boolean;
  isBeingDragged: boolean;
  isJustDropped: boolean;
  justDraggedRef: RefObject<boolean>;
  onSelectEvent: (ev: CalendarEvent) => void;
  onBeginPointer: (
    e: ReactPointerEvent<HTMLElement>,
    ev: CalendarEvent,
    mode: "move" | "resize",
  ) => void;
}

export function CalendarWeekEventChip({
  dayIso,
  ev,
  sourceEv,
  top,
  height,
  col,
  cols,
  canDrag,
  isBeingDragged,
  isJustDropped,
  justDraggedRef,
  onSelectEvent,
  onBeginPointer,
}: CalendarWeekEventChipProps) {
  const sw = resolveEventSwatch(sourceEv.color);
  const isDone = sourceEv.status === "done";
  const isSplit = cols >= 2;
  const timeRange = ev.endTime ? `${ev.startTime}–${ev.endTime}` : (ev.startTime ?? "");
  const titleSizeCls = isSplit ? "text-[11.5px] leading-[1.2]" : "text-[12px] leading-[1.25]";
  const resizeHeightCls = height >= 44 ? "h-4" : "h-3";

  return (
    <div
      key={`${dayIso}-${ev.id}`}
      style={{
        top,
        height,
        left: `calc(${(col / cols) * 100}% + 3px)`,
        width: `calc(${100 / cols}% - 6px)`,
      }}
      className={`group/wev absolute z-10 overflow-hidden rounded-[8px] transition-colors ${sw.pill} ${
        sourceEv.status === "provisional" ? `border border-dashed ${sw.border}` : ""
      } ${isBeingDragged ? "opacity-40" : ""} ${isJustDropped ? "cal-drop-settle" : ""}`}
    >
      <button
        type="button"
        onPointerDown={(e) => {
          if (canDrag) onBeginPointer(e, sourceEv, "move");
        }}
        onClick={(e) => {
          e.stopPropagation();
          if (!justDraggedRef.current) onSelectEvent(sourceEv);
        }}
        onDoubleClick={(e) => e.stopPropagation()}
        title={`${sourceEv.title} (${timeRange})${canDrag ? " — drag to move" : ""}`}
        className={`flex h-full w-full flex-col text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--focus-ring-edge)] ${
          isSplit ? "px-1.5 py-0.5" : "px-2 py-1"
        } ${canDrag ? "cursor-grab active:cursor-grabbing" : ""}`}
      >
        <div className="flex items-start gap-1.5">
          <span className={`mt-[3px] h-2.5 w-[3px] shrink-0 rounded-full ${sw.dot}`} />
          {height >= 54 && !isDone ? (
            <span className={`min-w-0 flex-1 line-clamp-2 font-medium text-[var(--fg)] ${titleSizeCls}`}>
              {sourceEv.title}
            </span>
          ) : (
            <span className="flex min-w-0 flex-1 items-center overflow-hidden">
              <span
                data-done={isDone ? "true" : "false"}
                className={`js-strikethrough-line max-w-full truncate font-medium ${titleSizeCls} ${
                  isDone ? "text-[var(--muted)]" : "text-[var(--fg)]"
                }`}
              >
                {sourceEv.title}
              </span>
            </span>
          )}
        </div>
        {height >= 40 && (
          <span
            className={`mt-0.5 truncate leading-tight tabular-nums text-[var(--muted)] ${
              isSplit ? "pl-0 text-[11.5px]" : "pl-2 text-[11.5px]"
            }`}
          >
            {isSplit ? (ev.startTime ?? timeRange) : timeRange}
            {!isSplit && sourceEv.location ? ` · ${sourceEv.location}` : ""}
          </span>
        )}
      </button>
      {canDrag && (
        <div
          aria-hidden="true"
          data-week-resize-handle="true"
          onPointerDown={(e) => onBeginPointer(e, sourceEv, "resize")}
          onDoubleClick={(e) => e.stopPropagation()}
          title="Drag to resize duration"
          className={`absolute inset-x-1 bottom-0 flex ${resizeHeightCls} cursor-ns-resize items-end justify-center rounded-b-[7px] pb-1 opacity-0 transition-opacity group-hover/wev:opacity-100 group-focus-within/wev:opacity-100`}
        >
          <span className="h-0.5 w-6 rounded-full bg-current/40" />
        </div>
      )}
    </div>
  );
}
