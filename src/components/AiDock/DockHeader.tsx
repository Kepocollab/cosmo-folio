import { useRef, useState } from "react";
import { ChevronDown, History, Maximize2, Minimize2, PanelRight, PanelRightClose, PictureInPicture2, Plus } from "lucide-react";
import type { AiChatThread, AiEngineMode } from "../../lib/aiAssistantTypes";
import { FolioAiGlyph } from "../shared/FolioAiGlyph";
import type { DockPlacement } from "./dockState";
import { DockEnginePopover, DockHistoryPopover } from "./DockPopovers";

const GHOST_BTN = "js-press flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-full border border-transparent text-[var(--muted)] hover:bg-[var(--surface-hover)] hover:text-[var(--fg)]";

export interface DockHeaderProps {
  placement: DockPlacement;
  canDock: boolean;
  isFull: boolean;
  engineMode: AiEngineMode;
  geminiApiKey: string;
  activeThreadId: string | null;
  threads: ReadonlyArray<AiChatThread>;
  onChangeMode: (mode: AiEngineMode) => void;
  onChangeKey: (key: string) => void;
  onSelectThread: (threadId: string) => void;
  onDeleteThread: (threadId: string) => void;
  onNewChat: () => void;
  onTogglePlacement: () => void;
  onRetractDocked: () => void;
  onToggleFull: () => void;
  onCollapsePill: () => void;
  onStartDrag: (e: React.PointerEvent) => void;
  onRecenter: () => void;
}

export function DockHeader({
  placement, canDock, isFull, engineMode, geminiApiKey, activeThreadId, threads,
  onChangeMode, onChangeKey, onSelectThread, onDeleteThread, onNewChat,
  onTogglePlacement, onRetractDocked, onToggleFull, onCollapsePill, onStartDrag, onRecenter,
}: DockHeaderProps) {
  const isDocked = placement === "docked";
  const [historyOpen, setHistoryOpen] = useState(false);
  const [engineOpen, setEngineOpen] = useState(false);
  const historyBtnRef = useRef<HTMLButtonElement | null>(null);
  const engineBtnRef = useRef<HTMLButtonElement | null>(null);

  return (
    <div
      onPointerDown={isDocked ? undefined : onStartDrag}
      onDoubleClick={isDocked ? undefined : onRecenter}
      className={`js-dock-header relative flex h-11 shrink-0 items-center justify-between gap-2 px-3 select-none ${
        isDocked ? "" : "cursor-grab touch-none active:cursor-grabbing"
      }`}
    >
      <div
        className="flex min-w-0 items-center gap-1"
        onPointerDown={(e) => e.stopPropagation()}
        onDoubleClick={(e) => e.stopPropagation()}
      >
        <button
          ref={engineBtnRef}
          type="button"
          onClick={() => { setHistoryOpen(false); setEngineOpen((v) => !v); }}
          aria-expanded={engineOpen}
          aria-label="Choose AI engine"
          className="js-press inline-flex h-7 cursor-pointer items-center gap-1.5 rounded-full ps-2 pe-2.5 text-[12.5px] font-semibold text-[var(--fg)] hover:bg-[var(--surface-hover)]"
        >
          <FolioAiGlyph className="pointer-events-none h-3.5 w-3.5 shrink-0" />
          <span className="truncate">{engineMode === "gemini" && geminiApiKey.trim() ? "Gemini 2.5" : "Folio AI"}</span>
          <ChevronDown className="pointer-events-none h-3 w-3 shrink-0 text-[var(--muted)]" strokeWidth={2} />
        </button>
      </div>

      <div
        className="flex shrink-0 items-center gap-0.5"
        onPointerDown={(e) => e.stopPropagation()}
        onDoubleClick={(e) => e.stopPropagation()}
      >
        <button
          ref={historyBtnRef}
          type="button"
          onClick={() => { setEngineOpen(false); setHistoryOpen((v) => !v); }}
          aria-expanded={historyOpen}
          aria-label="Recent conversations"
          title="Recent conversations"
          className={`${GHOST_BTN} ${historyOpen ? "bg-[var(--surface-hover)] text-[var(--fg)]" : ""}`}
        >
          <History className="pointer-events-none h-3.5 w-3.5" strokeWidth={1.85} />
        </button>

        <button
          type="button"
          onClick={onNewChat}
          aria-label="New conversation"
          title="New conversation"
          className={GHOST_BTN}
        >
          <Plus className="pointer-events-none h-3.5 w-3.5" strokeWidth={1.9} />
        </button>

        {canDock && (
          <button
            type="button"
            onClick={onTogglePlacement}
            data-dock-placement-toggle="true"
            aria-label={isDocked ? "Detach to floating bar" : "Dock to right side panel"}
            title={isDocked ? "Detach to floating bar" : "Dock to right side panel"}
            className={GHOST_BTN}
          >
            {isDocked ? <PictureInPicture2 className="pointer-events-none h-3.5 w-3.5" strokeWidth={1.8} /> : <PanelRight className="pointer-events-none h-3.5 w-3.5" strokeWidth={1.8} />}
          </button>
        )}

        {isDocked ? (
          <button
            type="button"
            onClick={onRetractDocked}
            data-dock-retract="true"
            aria-label="Retract side panel"
            title="Retract side panel (⌘J)"
            className={GHOST_BTN}
          >
            <PanelRightClose className="pointer-events-none h-3.5 w-3.5" strokeWidth={1.8} />
          </button>
        ) : (
          <>
            <button
              type="button"
              onClick={onToggleFull}
              aria-label={isFull ? "Compact floating panel" : "Expand floating panel"}
              title={isFull ? "Compact floating panel" : "Expand floating panel"}
              className={GHOST_BTN}
            >
              {isFull ? <Minimize2 className="pointer-events-none h-3.5 w-3.5" strokeWidth={1.85} /> : <Maximize2 className="pointer-events-none h-3.5 w-3.5" strokeWidth={1.85} />}
            </button>
            <button
              type="button"
              data-dock-collapse-pill="true"
              onClick={() => {
                setHistoryOpen(false);
                setEngineOpen(false);
                onCollapsePill();
              }}
              aria-label="Collapse to floating bar"
              title="Collapse to floating bar"
              className={GHOST_BTN}
            >
              <ChevronDown className="pointer-events-none h-3.5 w-3.5" strokeWidth={1.9} />
            </button>
          </>
        )}
      </div>

      <DockHistoryPopover
        open={historyOpen} triggerRef={historyBtnRef} activeThreadId={activeThreadId} threads={threads}
        onClose={() => setHistoryOpen(false)} onSelectThread={onSelectThread} onDeleteThread={onDeleteThread}
      />
      <DockEnginePopover
        open={engineOpen} triggerRef={engineBtnRef} engineMode={engineMode} geminiApiKey={geminiApiKey}
        onClose={() => setEngineOpen(false)} onChangeMode={onChangeMode} onChangeKey={onChangeKey}
      />
    </div>
  );
}
