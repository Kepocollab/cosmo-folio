import { useEffect, useLayoutEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type RefObject } from "react";
import type { CalendarEvent } from "../../types";
import { ROW_HEIGHT, formatMinutesHm, parseMinutes, snapQuarterMinutes } from "./calendarWeekHelpers";

export interface WeekDragState {
  mode: "move" | "resize";
  ev: CalendarEvent;
  iso: string;
  startMin: number;
  durMin: number;
}

function findWeekDayColAt(x: number, y: number): HTMLElement | null {
  const els = document.elementsFromPoint(x, y);
  for (const el of els) {
    const col = (el as HTMLElement).closest?.<HTMLElement>("[data-week-day-col]");
    if (col) return col;
  }
  return null;
}

export function useWeekEventDrag({
  gridBodyRef,
  startHour,
  endHour,
  onMoveTimedEvent,
}: {
  gridBodyRef: RefObject<HTMLDivElement | null>;
  startHour: number;
  endHour: number;
  onMoveTimedEvent?: (
    ev: CalendarEvent,
    targetIso: string,
    startTime: string,
    endTime: string,
  ) => void;
}) {
  const [dragState, setDragState] = useState<WeekDragState | null>(null);
  const justDraggedRef = useRef(false);
  const justDraggedTimerRef = useRef<number | null>(null);
  const dragCleanupRef = useRef<(() => void) | null>(null);

  const effectiveStartHour = dragState
    ? Math.min(startHour, Math.max(0, Math.floor(dragState.startMin / 60)))
    : startHour;
  const effectiveEndHour = dragState
    ? Math.max(endHour, Math.min(24, Math.ceil((dragState.startMin + dragState.durMin) / 60) + 1))
    : endHour;

  const renderedStartHourRef = useRef(effectiveStartHour);
  useLayoutEffect(() => {
    renderedStartHourRef.current = effectiveStartHour;
  }, [effectiveStartHour]);

  useEffect(
    () => () => {
      dragCleanupRef.current?.();
      if (justDraggedTimerRef.current !== null) {
        window.clearTimeout(justDraggedTimerRef.current);
      }
    },
    [],
  );

  const beginPointer = (e: ReactPointerEvent<HTMLElement>, ev: CalendarEvent, mode: "move" | "resize") => {
    if (!onMoveTimedEvent || e.button !== 0) return;
    e.stopPropagation();

    const captureTarget = e.currentTarget;
    const pointerId = e.pointerId;
    try {
      captureTarget.setPointerCapture(pointerId);
    } catch {
      /* ignore unsupported capture */
    }

    const startX = e.clientX;
    const startY = e.clientY;
    const baseStartHour = renderedStartHourRef.current;
    const oldStart = parseMinutes(ev.startTime) ?? baseStartHour * 60;
    const oldEndRaw = parseMinutes(ev.endTime);
    const oldEnd = oldEndRaw === 23 * 60 + 59 ? 24 * 60 : oldEndRaw;
    const rawDur = oldEnd && oldEnd > oldStart ? oldEnd - oldStart : 60;
    const baseDur = Math.max(15, Math.min(rawDur, 24 * 60 - oldStart));
    const origColEl = gridBodyRef.current?.querySelector<HTMLElement>(`[data-week-day-col="${ev.date}"]`);
    const initialCursorMin = origColEl
      ? baseStartHour * 60 + ((startY - origColEl.getBoundingClientRect().top) / ROW_HEIGHT) * 60
      : oldStart;
    const grabOffsetMin =
      mode === "move"
        ? Math.max(0, Math.min(Math.max(0, baseDur - 15), initialCursorMin - oldStart))
        : 0;

    let moved = false;
    let cancelled = false;
    let latest: WeekDragState | null = null;

    const onMove = (me: PointerEvent) => {
      if (!moved && Math.hypot(me.clientX - startX, me.clientY - startY) < 6) return;
      moved = true;
      const gridRect = gridBodyRef.current?.getBoundingClientRect();
      const probeX = gridRect
        ? Math.max(gridRect.left + 60, Math.min(gridRect.right - 4, me.clientX))
        : me.clientX;
      const probeY = gridRect
        ? Math.max(gridRect.top + 2, Math.min(gridRect.bottom - 2, me.clientY))
        : me.clientY;
      const colEl =
        mode === "resize"
          ? gridBodyRef.current?.querySelector<HTMLElement>(`[data-week-day-col="${ev.date}"]`) ?? null
          : findWeekDayColAt(probeX, probeY);
      if (!colEl) return;
      const iso = mode === "resize" ? ev.date : colEl.dataset.weekDayCol;
      if (!iso) return;

      const curStartHour = renderedStartHourRef.current;
      const maxEndHour = 24;
      const colTop = colEl.getBoundingClientRect().top;
      let next: WeekDragState;
      if (mode === "resize") {
        const rawMin = snapQuarterMinutes(me.clientY, colTop, curStartHour, maxEndHour, true);
        const nextEnd = Math.max(oldStart + 15, Math.min(maxEndHour * 60, rawMin));
        next = { mode, ev, iso, startMin: oldStart, durMin: nextEnd - oldStart };
      } else {
        const pointerMin = curStartHour * 60 + ((me.clientY - colTop) / ROW_HEIGHT) * 60 - grabOffsetMin;
        const snappedStart = Math.round(pointerMin / 15) * 15;
        const maxStart = Math.max(0, Math.floor((maxEndHour * 60 - baseDur) / 15) * 15);
        const startMin = Math.min(Math.max(0, snappedStart), maxStart);
        next = { mode, ev, iso, startMin, durMin: baseDur };
      }
      if (
        latest &&
        latest.mode === next.mode &&
        latest.ev.id === next.ev.id &&
        latest.iso === next.iso &&
        latest.startMin === next.startMin &&
        latest.durMin === next.durMin
      ) {
        return;
      }
      latest = next;
      setDragState((prev) =>
        prev &&
        prev.mode === next.mode &&
        prev.ev.id === next.ev.id &&
        prev.iso === next.iso &&
        prev.startMin === next.startMin &&
        prev.durMin === next.durMin
          ? prev
          : next,
      );
    };

    const cleanup = () => {
      try {
        if (captureTarget.hasPointerCapture?.(pointerId)) {
          captureTarget.releasePointerCapture(pointerId);
        }
      } catch {
        /* ignore if detached */
      }
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onCancel);
      window.removeEventListener("blur", onCancel);
      window.removeEventListener("keydown", onKey, true);
      if (dragCleanupRef.current === cleanup) dragCleanupRef.current = null;
    };

    const onCancel = () => {
      cancelled = true;
      cleanup();
      setDragState(null);
    };

    const onKey = (ke: KeyboardEvent) => {
      if (ke.key !== "Escape") return;
      ke.preventDefault();
      ke.stopPropagation();
      onCancel();
    };

    const onUp = () => {
      cleanup();
      setDragState(null);
      if (!cancelled && moved && latest) {
        justDraggedRef.current = true;
        if (justDraggedTimerRef.current !== null) window.clearTimeout(justDraggedTimerRef.current);
        justDraggedTimerRef.current = window.setTimeout(() => {
          justDraggedRef.current = false;
          justDraggedTimerRef.current = null;
        }, 140);
        const nextStart = formatMinutesHm(latest.startMin);
        const nextEnd = formatMinutesHm(Math.min(23 * 60 + 59, latest.startMin + latest.durMin));
        const origEnd =
          latest.ev.endTime || formatMinutesHm(Math.min(23 * 60 + 59, oldStart + baseDur));
        if (
          latest.iso === latest.ev.date &&
          nextStart === (latest.ev.startTime ?? "") &&
          nextEnd === origEnd
        ) {
          return;
        }
        onMoveTimedEvent(latest.ev, latest.iso, nextStart, nextEnd);
      }
    };

    dragCleanupRef.current?.();
    dragCleanupRef.current = cleanup;
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onCancel);
    window.addEventListener("blur", onCancel);
    window.addEventListener("keydown", onKey, true);
  };

  return { dragState, justDraggedRef, beginPointer, effectiveStartHour, effectiveEndHour };
}
