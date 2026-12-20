import { useEffect, useLayoutEffect, useRef, type CSSProperties, type ReactNode, type RefObject } from "react";
import { prefersReducedMotion } from "../../lib/motion";
import { useCollapsibleMounted } from "../shared/useCollapsibleMounted";
import { DockResizeHandle, DockRetractedTab } from "./DockChromeParts";
import type { DockResizeControls } from "./useDockResize";

export interface DockMotionShellProps {
  dockRef: RefObject<HTMLDivElement | null>;
  surfaceRef: RefObject<HTMLDivElement | null>;
  slotRef: RefObject<HTMLDivElement | null>;
  hidden: boolean;
  isDocked: boolean;
  dockCollapsed: boolean;
  expanded: boolean;
  isFull: boolean;
  dragging: boolean;
  busy: boolean;
  anchor: { cx: number; bottom: number };
  anchorRef: RefObject<{ cx: number; bottom: number }>;
  resize: DockResizeControls;
  flipTick: number;
  flipOriginRectRef: RefObject<DOMRect | null>;
  onReopenDocked: () => void;
  children: ReactNode;
}

export function DockMotionShell({
  dockRef, surfaceRef, slotRef, hidden, isDocked, dockCollapsed, expanded, isFull,
  dragging, busy, anchor, anchorRef, resize, flipTick, flipOriginRectRef, onReopenDocked, children,
}: DockMotionShellProps) {
  const reduced = prefersReducedMotion();
  const activeVisible = isDocked ? !hidden && !dockCollapsed : !hidden;
  const shellMounted = useCollapsibleMounted(activeVisible, 440);

  const prevIsDockedRef = useRef(isDocked);
  const isPlacementSwitch = prevIsDockedRef.current !== isDocked;
  useEffect(() => { prevIsDockedRef.current = isDocked; }, [isDocked]);

  const flipTimerRef = useRef<number | null>(null);
  useEffect(() => () => { if (flipTimerRef.current !== null) window.clearTimeout(flipTimerRef.current); }, []);

  useLayoutEffect(() => {
    const prev = flipOriginRectRef.current;
    flipOriginRectRef.current = null;
    const el = surfaceRef.current;
    if (!prev || !el || prefersReducedMotion() || !activeVisible) return;
    const next = el.getBoundingClientRect();
    if (next.width < 10 || next.height < 10 || prev.width < 10 || prev.height < 10) return;
    const dx = prev.left + prev.width / 2 - (next.left + next.width / 2);
    const dy = prev.top + prev.height / 2 - (next.top + next.height / 2);
    const sx = Math.max(0.93, Math.min(1.07, prev.width / next.width));
    const sy = Math.max(0.93, Math.min(1.07, prev.height / next.height));
    if (Math.abs(dx) < 1 && Math.abs(dy) < 1) return;
    if (flipTimerRef.current !== null) { window.clearTimeout(flipTimerRef.current); flipTimerRef.current = null; }
    el.style.transition = "none";
    el.style.transform = `translate3d(${dx.toFixed(1)}px, ${dy.toFixed(1)}px, 0) scale(${sx.toFixed(4)}, ${sy.toFixed(4)})`;
    void el.getBoundingClientRect();
    el.style.transition = "transform 420ms var(--ease-out)";
    el.style.transform = "translate3d(0, 0, 0) scale(1)";
    flipTimerRef.current = window.setTimeout(() => {
      flipTimerRef.current = null;
      if (!surfaceRef.current) return;
      surfaceRef.current.style.transition = "";
      surfaceRef.current.style.transform = "";
    }, 440);
  }, [flipTick, isDocked, activeVisible, surfaceRef, flipOriginRectRef]);

  const spacerOpen = isDocked && !hidden && !dockCollapsed;
  const slotStyle = {
    "--dock-w": `${resize.effectiveWidth}px`,
    width: spacerOpen ? "calc(var(--dock-w, 368px) + 16px)" : "0px",
  } as CSSProperties;

  const dockedShellStyle = {
    "--dock-w": `${resize.effectiveWidth}px`,
    width: "var(--dock-w, 368px)",
    opacity: activeVisible ? 1 : 0,
    transform: activeVisible ? "translate3d(0, 0, 0)" : "translate3d(calc(100% + 18px), 0, 0)",
    transition: isPlacementSwitch || resize.resizing || reduced
      ? "none"
      : activeVisible
        ? "transform 380ms var(--ease-out), opacity 240ms var(--ease-out) 30ms"
        : "transform 320ms var(--ease-out), opacity 200ms var(--ease-out)",
  } as CSSProperties;

  const liveAnchor = dragging ? anchorRef.current : anchor;
  const floatingShellStyle: CSSProperties = {
    opacity: activeVisible ? 1 : 0,
    transform: `translate3d(${liveAnchor.cx}px, ${-(liveAnchor.bottom - (activeVisible ? 0 : 12))}px, 0) translateX(-50%)`,
    transition: isPlacementSwitch || dragging || reduced
      ? "none"
      : "transform 360ms var(--ease-out), opacity 220ms var(--ease-out)",
  };

  const floatingWidthClass = expanded && isFull
    ? "w-[min(680px,calc(100vw-20px))]"
    : expanded
      ? "w-[min(600px,calc(100vw-20px))]"
      : "w-[min(540px,calc(100vw-20px))]";

  const outerClass = isDocked
    ? `no-print absolute top-2 right-2 bottom-2 z-25 flex flex-col ${activeVisible ? "pointer-events-auto" : "pointer-events-none"} ${!shellMounted ? "invisible" : ""}`
    : `no-print fixed left-0 bottom-0 z-30 flex flex-col items-center ${activeVisible ? "pointer-events-auto" : "pointer-events-none"} ${!shellMounted ? "invisible" : ""}`;

  const surfaceClass = isDocked
    ? "js-dock-liquid relative flex h-full w-full flex-col overflow-hidden rounded-[20px]"
    : `js-dock-liquid relative flex flex-col overflow-hidden rounded-[22px] transition-[border-color] duration-[220ms] ease-[var(--ease-out)] motion-reduce:transition-none ${floatingWidthClass}`;

  return (
    <>
      <div ref={slotRef} aria-hidden="true" className="no-print h-full shrink-0" style={slotStyle} />
      <div
        ref={dockRef}
        data-dock-shell="true"
        data-dock-placement={isDocked ? "docked" : "floating"}
        data-dock-expanded={expanded ? "true" : "false"}
        data-dock-size={isDocked ? "docked" : isFull ? "full" : expanded ? "compact" : "pill"}
        data-dock-collapsed={isDocked && dockCollapsed ? "true" : "false"}
        data-dock-resizing={resize.resizing ? "true" : "false"}
        aria-hidden={!activeVisible || undefined}
        inert={!activeVisible || undefined}
        className={outerClass}
        style={isDocked ? dockedShellStyle : floatingShellStyle}
      >
        <div ref={surfaceRef} className={surfaceClass}>
          {children}
        </div>
        {isDocked && (
          <DockResizeHandle
            visible={activeVisible}
            resizing={resize.resizing}
            minWidth={resize.minWidth}
            maxWidth={resize.maxWidth}
            currentWidth={resize.effectiveWidth}
            onPointerDown={resize.onPointerDown}
            onPointerMove={resize.onPointerMove}
            onPointerUp={resize.onPointerUp}
            onPointerCancel={resize.onPointerCancel}
            onReset={resize.resetWidth}
            onNudge={resize.nudgeWidth}
            onExtreme={resize.setExtreme}
          />
        )}
      </div>

      {isDocked && !hidden && (
        <DockRetractedTab visible={dockCollapsed} busy={busy} onReopen={onReopenDocked} />
      )}
    </>
  );
}
