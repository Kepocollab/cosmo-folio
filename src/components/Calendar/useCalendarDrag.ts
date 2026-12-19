import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import type { PointerEvent as ReactPointerEvent } from "react";
import type { CalendarEvent } from "../../types";

export interface ActiveDragState {
  event: CalendarEvent;
  fromIso: string;
  hoverIso: string | null;
  initialX: number;
  initialY: number;
  offsetX: number;
  offsetY: number;
  width: number;
}

const HOLD_DELAY_MS = 180;
const MOVE_THRESHOLD_PX = 6;

function findDateUnderPoint(x: number, y: number): string | null {
  const els = document.elementsFromPoint(x, y);
  for (const el of els) {
    const cell = (el as HTMLElement).closest?.("[data-calendar-date]") as HTMLElement | null;
    const iso = cell?.dataset?.calendarDate;
    if (iso) return iso;
  }
  return null;
}

function applyGhostTransform(
  el: HTMLDivElement | null,
  x: number,
  y: number,
  offsetX: number,
  offsetY: number,
): void {
  if (!el) return;
  el.style.transform = `translate3d(${x - offsetX}px, ${y - offsetY}px, 0) scale(1.03)`;
}

export function useCalendarDrag({
  onDropEvent,
}: {
  onDropEvent: (ev: CalendarEvent, fromIso: string, targetIso: string) => void;
}) {
  const [drag, setDrag] = useState<ActiveDragState | null>(null);
  const dragRef = useRef<ActiveDragState | null>(null);
  const ghostRef = useRef<HTMLDivElement | null>(null);
  const pointerPosRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const captureRef = useRef<{ el: HTMLElement; pointerId: number } | null>(null);
  const justDraggedTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const onDropEventRef = useRef(onDropEvent);
  onDropEventRef.current = onDropEvent;

  const pendingRef = useRef<{
    event: CalendarEvent;
    fromIso: string;
    startX: number;
    startY: number;
    offsetX: number;
    offsetY: number;
    width: number;
    timer: ReturnType<typeof setTimeout> | null;
  } | null>(null);
  const justDraggedRef = useRef(false);
  const movedRef = useRef(false);

  const releaseCapture = useCallback(() => {
    const cap = captureRef.current;
    if (!cap) return;
    captureRef.current = null;
    try {
      if (cap.el.hasPointerCapture?.(cap.pointerId)) {
        cap.el.releasePointerCapture(cap.pointerId);
      }
    } catch {
      /* ignore if element already detached */
    }
  }, []);

  const cancelPending = useCallback(() => {
    if (pendingRef.current?.timer) clearTimeout(pendingRef.current.timer);
    pendingRef.current = null;
  }, []);

  const cancelAll = useCallback(() => {
    cancelPending();
    releaseCapture();
    dragRef.current = null;
    movedRef.current = false;
    setDrag(null);
  }, [cancelPending, releaseCapture]);

  const activateGrab = useCallback((x: number, y: number, fromMove = false) => {
    const p = pendingRef.current;
    if (!p) return;
    if (p.timer) clearTimeout(p.timer);
    pointerPosRef.current = { x, y };
    movedRef.current = fromMove;
    const next: ActiveDragState = {
      event: p.event,
      fromIso: p.fromIso,
      hoverIso: findDateUnderPoint(x, y) ?? p.fromIso,
      initialX: x,
      initialY: y,
      offsetX: p.offsetX,
      offsetY: p.offsetY,
      width: Math.max(150, Math.min(240, p.width)),
    };
    pendingRef.current = null;
    dragRef.current = next;
    setDrag(next);
  }, []);

  useLayoutEffect(() => {
    if (!drag) return;
    const { x, y } = pointerPosRef.current;
    applyGhostTransform(ghostRef.current, x, y, drag.offsetX, drag.offsetY);
  }, [drag]);

  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      const p = pendingRef.current;
      if (p) {
        if (Math.hypot(e.clientX - p.startX, e.clientY - p.startY) >= MOVE_THRESHOLD_PX) {
          activateGrab(e.clientX, e.clientY, true);
        }
        return;
      }
      const cur = dragRef.current;
      if (!cur) return;

      if (
        !movedRef.current &&
        Math.hypot(e.clientX - cur.initialX, e.clientY - cur.initialY) >= MOVE_THRESHOLD_PX
      ) {
        movedRef.current = true;
      }
      pointerPosRef.current = { x: e.clientX, y: e.clientY };
      applyGhostTransform(ghostRef.current, e.clientX, e.clientY, cur.offsetX, cur.offsetY);

      const hoverIso = findDateUnderPoint(e.clientX, e.clientY);
      if (hoverIso !== cur.hoverIso) {
        const updated: ActiveDragState = { ...cur, hoverIso };
        dragRef.current = updated;
        setDrag(updated);
      }
    };

    const onUp = () => {
      releaseCapture();
      if (pendingRef.current) {
        cancelPending();
        return;
      }
      const cur = dragRef.current;
      if (!cur) return;
      dragRef.current = null;
      setDrag(null);
      const didMove = movedRef.current || Boolean(cur.hoverIso && cur.hoverIso !== cur.fromIso);
      movedRef.current = false;
      if (didMove) {
        justDraggedRef.current = true;
        if (justDraggedTimerRef.current) clearTimeout(justDraggedTimerRef.current);
        justDraggedTimerRef.current = setTimeout(() => {
          justDraggedRef.current = false;
          justDraggedTimerRef.current = null;
        }, 160);
      }
      if (cur.hoverIso && cur.hoverIso !== cur.fromIso) {
        onDropEventRef.current(cur.event, cur.fromIso, cur.hoverIso);
      }
    };

    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      if (!pendingRef.current && !dragRef.current) return;
      e.preventDefault();
      e.stopPropagation();
      cancelAll();
    };

    const onBlur = () => {
      if (!pendingRef.current && !dragRef.current) return;
      cancelAll();
    };

    window.addEventListener("pointermove", onMove, { passive: true });
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onBlur);
    window.addEventListener("blur", onBlur);
    window.addEventListener("keydown", onKey, true);
    return () => {
      cancelAll();
      if (justDraggedTimerRef.current) {
        clearTimeout(justDraggedTimerRef.current);
        justDraggedTimerRef.current = null;
      }
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onBlur);
      window.removeEventListener("blur", onBlur);
      window.removeEventListener("keydown", onKey, true);
    };
  }, [activateGrab, cancelAll, cancelPending, releaseCapture]);

  const startEventPointerDown = useCallback(
    (e: ReactPointerEvent<HTMLButtonElement>, event: CalendarEvent, fromIso: string) => {
      if (e.button !== 0) return;
      e.stopPropagation();
      cancelPending();
      releaseCapture();

      const target = e.currentTarget;
      try {
        target.setPointerCapture(e.pointerId);
        captureRef.current = { el: target, pointerId: e.pointerId };
      } catch {
        captureRef.current = null;
      }

      const rect = target.getBoundingClientRect();
      const startX = e.clientX;
      const startY = e.clientY;
      const ghostWidth = Math.max(150, Math.min(240, rect.width));
      const offsetX = Math.max(0, Math.min(ghostWidth, startX - rect.left));
      const offsetY = Math.max(0, Math.min(rect.height, startY - rect.top));
      const timer = setTimeout(() => {
        activateGrab(startX, startY);
      }, HOLD_DELAY_MS);
      pendingRef.current = {
        event,
        fromIso,
        startX,
        startY,
        offsetX,
        offsetY,
        width: rect.width,
        timer,
      };
    },
    [activateGrab, cancelPending, releaseCapture],
  );

  return { drag, ghostRef, startEventPointerDown, justDraggedRef };
}
