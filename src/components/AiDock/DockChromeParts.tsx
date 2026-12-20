import type { KeyboardEvent, PointerEvent } from "react";
import { ChevronLeft } from "lucide-react";
import { FolioAiGlyph } from "../shared/FolioAiGlyph";

export function DockResizeHandle({
  visible, resizing, minWidth, maxWidth, currentWidth,
  onPointerDown, onPointerMove, onPointerUp, onPointerCancel, onReset, onNudge, onExtreme,
}: {
  visible: boolean;
  resizing: boolean;
  minWidth: number;
  maxWidth: number;
  currentWidth: number;
  onPointerDown: (e: PointerEvent<HTMLDivElement>) => void;
  onPointerMove: (e: PointerEvent<HTMLDivElement>) => void;
  onPointerUp: (e: PointerEvent<HTMLDivElement>) => void;
  onPointerCancel: (e: PointerEvent<HTMLDivElement>) => void;
  onReset: () => void;
  onNudge: (deltaPx: number) => void;
  onExtreme: (edge: "min" | "max") => void;
}) {
  const handleKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (!visible) return;
    if (e.key === "ArrowLeft") { e.preventDefault(); onNudge(e.shiftKey ? 32 : 16); }
    else if (e.key === "ArrowRight") { e.preventDefault(); onNudge(e.shiftKey ? -32 : -16); }
    else if (e.key === "Home") { e.preventDefault(); onExtreme("min"); }
    else if (e.key === "End") { e.preventDefault(); onExtreme("max"); }
    else if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onReset(); }
  };

  return (
    <div
      role="separator"
      aria-orientation="vertical"
      aria-label="Resize AI side panel"
      aria-valuemin={minWidth}
      aria-valuemax={maxWidth}
      aria-valuenow={Math.round(currentWidth)}
      aria-hidden={!visible || undefined}
      tabIndex={visible ? 0 : -1}
      data-dock-resize-handle="true"
      data-resizing={resizing ? "true" : "false"}
      title="Drag to resize · Double-click to reset"
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerCancel}
      onDoubleClick={(e) => { e.stopPropagation(); onReset(); }}
      onKeyDown={handleKeyDown}
      className={`group/resize absolute inset-y-4 -left-[6px] z-30 flex w-[12px] cursor-col-resize touch-none items-center justify-center rounded-full focus:outline-none ${
        visible ? "pointer-events-auto" : "pointer-events-none"
      }`}
    >
      <span
        aria-hidden="true"
        className={`h-11 w-[3px] rounded-full transition-[opacity,transform,background-color] duration-200 ease-[var(--ease-out)] motion-reduce:transition-none ${
          resizing
            ? "scale-y-110 bg-[var(--accent)] opacity-100"
            : "scale-y-90 bg-[var(--line-strong)] opacity-0 group-hover/resize:scale-y-100 group-hover/resize:opacity-90 group-focus-visible/resize:scale-y-100 group-focus-visible/resize:bg-[var(--focus-ring-edge)] group-focus-visible/resize:opacity-100"
        }`}
      />
    </div>
  );
}

export function DockRetractedTab({
  visible,
  busy,
  onReopen,
}: {
  visible: boolean;
  busy: boolean;
  onReopen: () => void;
}) {
  return (
    <button
      type="button"
      data-dock-retracted-tab="true"
      data-open={visible ? "true" : "false"}
      aria-hidden={!visible || undefined}
      inert={!visible || undefined}
      tabIndex={visible ? 0 : -1}
      onClick={onReopen}
      title="Reopen Folio AI panel (⌘J)"
      aria-label="Reopen Folio AI panel"
      className="no-print js-dock-retracted-tab js-press fixed right-0 top-1/2 z-30 flex h-12 w-9 items-center justify-center gap-0.5 rounded-l-[14px] rounded-r-none ps-1.5 pe-1 text-[var(--fg)] focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[var(--focus-ring-edge)]"
    >
      <ChevronLeft className="js-dock-retracted-chevron h-3 w-3 shrink-0 text-[var(--muted)]" strokeWidth={2} />
      <FolioAiGlyph className={`h-3.5 w-3.5 shrink-0 ${busy ? "text-[var(--accent)]" : "text-[var(--fg)]"}`} />
    </button>
  );
}
