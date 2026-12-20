import { useCallback, useEffect, useRef, useState } from "react";
import type { DockSizeMode } from "./dockState";

const VIEWPORT_MARGIN = 10;
const TOP_SAFE_MARGIN = 58;

export function useDockDrag(sizeMode: DockSizeMode) {
  const dockRef = useRef<HTMLDivElement | null>(null);
  const [anchor, setAnchor] = useState<{ cx: number; bottom: number }>(() => {
    if (typeof window === "undefined") return { cx: 640, bottom: 12 };
    return { cx: Math.round(window.innerWidth / 2), bottom: 12 };
  });
  const [dragging, setDragging] = useState(false);
  const anchorRef = useRef(anchor);
  anchorRef.current = anchor;
  const customPosRef = useRef(false);

  const expectedDimsForMode = useCallback((mode: DockSizeMode) => {
    if (typeof window === "undefined") return { w: 540, h: 48 };
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    if (mode === "full") {
      return { w: Math.min(680, vw - VIEWPORT_MARGIN * 2), h: Math.min(520, Math.max(220, vh - 160)) + 80 };
    }
    if (mode === "compact") {
      return { w: Math.min(600, vw - VIEWPORT_MARGIN * 2), h: Math.min(390, Math.max(200, vh - 180)) + 80 };
    }
    return { w: Math.min(540, vw - VIEWPORT_MARGIN * 2), h: 50 };
  }, []);

  const clampAnchor = useCallback((cx: number, bottom: number, width: number, height: number) => {
    if (typeof window === "undefined") return { cx, bottom };
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const safeW = Math.min(width, Math.max(240, vw - VIEWPORT_MARGIN * 2));
    const safeH = Math.min(height, Math.max(44, vh - TOP_SAFE_MARGIN - VIEWPORT_MARGIN));
    const minCx = VIEWPORT_MARGIN + safeW / 2;
    const maxCx = Math.max(minCx, vw - VIEWPORT_MARGIN - safeW / 2);
    const minBottom = VIEWPORT_MARGIN;
    const maxBottom = Math.max(minBottom, vh - TOP_SAFE_MARGIN - safeH);
    return {
      cx: Math.round(Math.max(minCx, Math.min(maxCx, cx))),
      bottom: Math.round(Math.max(minBottom, Math.min(maxBottom, bottom))),
    };
  }, []);

  const recenterDock = useCallback(() => {
    if (typeof window === "undefined") return;
    customPosRef.current = false;
    const { w, h } = expectedDimsForMode(sizeMode);
    setAnchor(clampAnchor(window.innerWidth / 2, 12, w, h));
  }, [clampAnchor, expectedDimsForMode, sizeMode]);

  const startDrag = useCallback((e: React.PointerEvent) => {
    if (e.button !== 0) return;
    const target = e.target as Element | null;
    if (
      target?.closest("button, a, input, textarea, select, [role='button'], [data-no-drag='true']") &&
      !target.closest('[data-dock-drag-handle="true"]')
    ) {
      return;
    }
    e.preventDefault();
    const el = dockRef.current;
    const rect = el?.getBoundingClientRect();
    const start = {
      pointerX: e.clientX,
      pointerY: e.clientY,
      originCx: rect ? Math.round(rect.left + rect.width / 2) : anchorRef.current.cx,
      originBottom: rect ? Math.max(VIEWPORT_MARGIN, Math.round(window.innerHeight - rect.bottom)) : anchorRef.current.bottom,
      width: el?.offsetWidth ?? 540,
      height: el?.offsetHeight ?? 48,
    };
    let active = false;
    const onMove = (me: PointerEvent) => {
      if (!active) {
        if (Math.hypot(me.clientX - start.pointerX, me.clientY - start.pointerY) < 3) return;
        active = true;
        customPosRef.current = true;
        setDragging(true);
      }
      const node = dockRef.current;
      if (!node) return;
      const next = clampAnchor(
        start.originCx + (me.clientX - start.pointerX),
        start.originBottom - (me.clientY - start.pointerY),
        node.offsetWidth || start.width,
        node.offsetHeight || start.height,
      );
      anchorRef.current = next;
      node.style.transform = `translate3d(${next.cx}px, ${-next.bottom}px, 0) translateX(-50%)`;
    };
    const cleanup = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
      window.removeEventListener("blur", onUp);
    };
    const onUp = () => {
      cleanup();
      if (active) {
        setAnchor(anchorRef.current);
        setDragging(false);
      }
    };
    window.addEventListener("pointermove", onMove, { passive: true });
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
    window.addEventListener("blur", onUp);
  }, [clampAnchor]);

  useEffect(() => {
    if (dragging || typeof window === "undefined") return;
    const clampCurrent = () => {
      const { w, h } = expectedDimsForMode(sizeMode);
      setAnchor((cur) => {
        const targetCx = customPosRef.current ? cur.cx : Math.round(window.innerWidth / 2);
        const clamped = clampAnchor(targetCx, cur.bottom, w, h);
        return clamped.cx === cur.cx && clamped.bottom === cur.bottom ? cur : clamped;
      });
    };
    clampCurrent();
    window.addEventListener("resize", clampCurrent);
    return () => window.removeEventListener("resize", clampCurrent);
  }, [dragging, sizeMode, expectedDimsForMode, clampAnchor]);

  return { dockRef, anchor, anchorRef, dragging, startDrag, recenterDock };
}
