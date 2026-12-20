import { useCallback, useEffect, useRef, useState, type RefObject } from "react";
import {
  clampDockWidth, clampPreferredDockWidth, computeMaxDockWidth,
  DEFAULT_DOCK_WIDTH, MIN_DOCK_WIDTH, persistDockWidth, readStoredDockWidth,
} from "./dockState";

export interface DockResizeControls {
  effectiveWidth: number;
  minWidth: number;
  maxWidth: number;
  resizing: boolean;
  onPointerDown: (e: React.PointerEvent<HTMLDivElement>) => void;
  onPointerMove: (e: React.PointerEvent<HTMLDivElement>) => void;
  onPointerUp: (e: React.PointerEvent<HTMLDivElement>) => void;
  onPointerCancel: (e: React.PointerEvent<HTMLDivElement>) => void;
  resetWidth: () => void;
  nudgeWidth: (deltaPx: number) => void;
  setExtreme: (edge: "min" | "max") => void;
}

export function useDockResize({
  active, reservedSiblingWidth = 0, shellRef, slotRef,
}: {
  active: boolean;
  reservedSiblingWidth?: number;
  shellRef: RefObject<HTMLDivElement | null>;
  slotRef: RefObject<HTMLDivElement | null>;
}): DockResizeControls {
  const [preferredWidth, setPreferredWidth] = useState<number>(() => readStoredDockWidth());
  const [containerWidth, setContainerWidth] = useState<number>(() => (typeof window !== "undefined" ? window.innerWidth : 1440));
  const [resizing, setResizing] = useState(false);

  const effectiveWidth = clampDockWidth(preferredWidth, containerWidth);
  const maxWidth = computeMaxDockWidth(containerWidth);

  const liveWidthRef = useRef(effectiveWidth);
  const containerWidthRef = useRef(containerWidth);
  const rafRef = useRef<number | null>(null);
  const resizingRef = useRef(false);
  containerWidthRef.current = containerWidth;
  if (!resizingRef.current) liveWidthRef.current = effectiveWidth;

  const applyCssWidth = useCallback((w: number) => {
    const px = `${w}px`;
    shellRef.current?.style.setProperty("--dock-w", px);
    slotRef.current?.style.setProperty("--dock-w", px);
  }, [shellRef, slotRef]);

  useEffect(() => {
    if (!resizing) applyCssWidth(effectiveWidth);
  }, [effectiveWidth, resizing, applyCssWidth]);

  useEffect(() => {
    if (!active || typeof window === "undefined") return;
    const parent = slotRef.current?.parentElement ?? null;
    const syncWidth = () => {
      const rawMeasured = parent?.clientWidth || window.innerWidth;
      const measured = Math.max(0, rawMeasured - reservedSiblingWidth);
      if (measured > 0) setContainerWidth((prev) => (prev === measured ? prev : measured));
    };
    syncWidth();
    let ro: ResizeObserver | null = null;
    if (parent && typeof ResizeObserver !== "undefined") {
      ro = new ResizeObserver(syncWidth);
      ro.observe(parent);
    }
    window.addEventListener("resize", syncWidth);
    return () => { ro?.disconnect(); window.removeEventListener("resize", syncWidth); };
  }, [active, reservedSiblingWidth, slotRef]);

  useEffect(() => () => {
    if (rafRef.current !== null) window.cancelAnimationFrame(rafRef.current);
    if (typeof document !== "undefined") { document.body.style.cursor = ""; document.body.style.userSelect = ""; }
  }, []);

  const dragSessionRef = useRef<{ startX: number; startWidth: number } | null>(null);

  const onPointerDown = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    if (!active || e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    const startW = shellRef.current?.getBoundingClientRect().width || liveWidthRef.current;
    dragSessionRef.current = { startX: e.clientX, startWidth: startW };
    resizingRef.current = true;
    setResizing(true);
    document.body.style.cursor = "col-resize";
    document.body.style.userSelect = "none";
  }, [active, shellRef]);

  const onPointerMove = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    const sess = dragSessionRef.current;
    if (!sess) return;
    const next = clampDockWidth(sess.startWidth + (sess.startX - e.clientX), containerWidthRef.current);
    if (next === liveWidthRef.current) return;
    liveWidthRef.current = next;
    if (rafRef.current !== null) return;
    rafRef.current = window.requestAnimationFrame(() => {
      rafRef.current = null;
      applyCssWidth(liveWidthRef.current);
    });
  }, [applyCssWidth]);

  const finishResize = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    const sess = dragSessionRef.current;
    if (!sess) return;
    dragSessionRef.current = null;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId);
    if (rafRef.current !== null) { window.cancelAnimationFrame(rafRef.current); rafRef.current = null; }
    const finalWidth = clampDockWidth(liveWidthRef.current, containerWidthRef.current);
    applyCssWidth(finalWidth);
    document.body.style.cursor = "";
    document.body.style.userSelect = "";
    resizingRef.current = false;
    setResizing(false);
    const nextPreferred = clampPreferredDockWidth(finalWidth);
    setPreferredWidth(nextPreferred);
    persistDockWidth(nextPreferred);
  }, [applyCssWidth]);

  const commitWidth = useCallback((raw: number) => {
    const nextPreferred = clampPreferredDockWidth(raw);
    const nextEffective = clampDockWidth(nextPreferred, containerWidthRef.current);
    liveWidthRef.current = nextEffective;
    applyCssWidth(nextEffective);
    setPreferredWidth(nextPreferred);
    persistDockWidth(nextPreferred);
  }, [applyCssWidth]);

  const resetWidth = useCallback(() => commitWidth(DEFAULT_DOCK_WIDTH), [commitWidth]);
  const nudgeWidth = useCallback((deltaPx: number) => commitWidth(liveWidthRef.current + deltaPx), [commitWidth]);
  const setExtreme = useCallback((edge: "min" | "max") => commitWidth(edge === "min" ? MIN_DOCK_WIDTH : computeMaxDockWidth(containerWidthRef.current)), [commitWidth]);

  return {
    effectiveWidth, minWidth: MIN_DOCK_WIDTH, maxWidth, resizing,
    onPointerDown, onPointerMove, onPointerUp: finishResize, onPointerCancel: finishResize,
    resetWidth, nudgeWidth, setExtreme,
  };
}
