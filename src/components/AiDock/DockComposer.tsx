import { useEffect, useRef, useState, type RefObject } from "react";
import { ArrowUp, ChevronUp, CloudDownload, FileText, GripVertical, Mail, PanelRight, Paperclip, X } from "lucide-react";
import type { ResourceItem } from "../../types";
import { CollapsibleRegion } from "../shared/CollapsibleRegion";
import type { DockPlacement } from "./dockState";
import { DockAttachPopover } from "./DockPopovers";

const ICON_BTN = "js-press inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-transparent transition-colors";
const ICON_IDLE = "text-[var(--muted)] hover:bg-[var(--surface-hover)] hover:text-[var(--fg)]";

export interface DockComposerProps {
  inputRef: RefObject<HTMLTextAreaElement | null>;
  placement: DockPlacement;
  canDock: boolean;
  expanded: boolean;
  draft: string;
  busy: boolean;
  includeMail: boolean;
  activeResource: ResourceItem | null;
  activeMailSubject: string | null;
  resources: ReadonlyArray<ResourceItem>;
  pinnedIds: ReadonlyArray<string>;
  onDraftChange: (next: string) => void;
  onToggleIncludeMail: () => void;
  onTogglePinResource: (id: string) => void;
  onRemovePinned: (id: string) => void;
  onExpandCompact: () => void;
  onTogglePlacement: () => void;
  onFetchAllMail: () => void;
  onStartDrag: (e: React.PointerEvent) => void;
  onRecenter: () => void;
  onSend: () => void;
}

export function DockComposer({
  inputRef, placement, canDock, expanded, draft, busy, includeMail,
  activeResource, activeMailSubject, resources, pinnedIds,
  onDraftChange, onToggleIncludeMail, onTogglePinResource, onRemovePinned,
  onExpandCompact, onTogglePlacement, onFetchAllMail, onStartDrag, onRecenter, onSend,
}: DockComposerProps) {
  const isDocked = placement === "docked";
  const [attachOpen, setAttachOpen] = useState(false);
  const attachBtnRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (!expanded && !isDocked) setAttachOpen(false);
  }, [expanded, isDocked]);

  useEffect(() => {
    const el = inputRef.current;
    if (!el) return;
    if (!draft) {
      el.style.height = isDocked ? "40px" : "28px";
      return;
    }
    el.style.height = "auto";
    el.style.height = `${Math.min(110, Math.max(28, el.scrollHeight))}px`;
  }, [draft, isDocked, inputRef]);

  const pinnedResources = resources.filter((r) => pinnedIds.includes(r.id));
  const showChips = (expanded || isDocked) && (includeMail || Boolean(activeResource) || pinnedResources.length > 0);
  const placeholder = activeResource
    ? `Ask about ${activeResource.title}…`
    : activeMailSubject
      ? "Ask about your emails or PDFs…"
      : "Ask Folio AI or fetch all mail & PDFs…";

  return (
    <div className={isDocked ? "relative shrink-0 p-2 pt-0" : "relative shrink-0"}>
      <DockAttachPopover
        open={attachOpen} triggerRef={attachBtnRef} resources={resources} pinnedIds={pinnedIds}
        onClose={() => setAttachOpen(false)} onTogglePin={onTogglePinResource}
      />

      <div className={isDocked ? "js-dock-tray flex flex-col overflow-hidden rounded-[14px]" : expanded ? "js-dock-floating-composer flex flex-col" : "flex flex-col"}>
        {(expanded || isDocked) && (
          <CollapsibleRegion open={showChips}>
            <div className="flex flex-wrap items-center gap-1.5 px-2.5 pt-2 pb-0.5">
              {includeMail && (
                <span className="js-dock-chip inline-flex h-7 max-w-[175px] items-center gap-1 rounded-[9px] ps-2 pe-0.5 text-[11.5px] font-medium text-[var(--fg)]">
                  <Mail className="h-3 w-3 shrink-0 text-[var(--accent)]" strokeWidth={1.85} />
                  <span className="truncate">{activeMailSubject ?? "All mail & PDFs"}</span>
                  <button
                    type="button"
                    onClick={onToggleIncludeMail}
                    aria-label="Remove mail context"
                    className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[var(--muted)] hover:bg-[var(--surface-hover)] hover:text-[var(--fg)]"
                  >
                    <X className="h-3 w-3" strokeWidth={1.9} />
                  </button>
                </span>
              )}
              {activeResource && (
                <span className="js-dock-chip inline-flex h-7 max-w-[165px] items-center gap-1.5 rounded-[9px] px-2 text-[11.5px] font-medium text-[var(--fg)]">
                  <FileText className="h-3 w-3 shrink-0 text-[var(--muted)]" strokeWidth={1.8} />
                  <span className="truncate">{activeResource.title}</span>
                </span>
              )}
              {pinnedResources.map((r) => (
                <span key={r.id} className="js-dock-chip inline-flex h-7 max-w-[160px] items-center gap-1 rounded-[9px] ps-2 pe-0.5 text-[11.5px] font-medium text-[var(--fg)]">
                  <span className="truncate">{r.title}</span>
                  <button
                    type="button"
                    onClick={() => onRemovePinned(r.id)}
                    aria-label={`Unpin ${r.title}`}
                    className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[var(--muted)] hover:bg-[var(--surface-hover)] hover:text-[var(--fg)]"
                  >
                    <X className="h-3 w-3" strokeWidth={1.9} />
                  </button>
                </span>
              ))}
            </div>
          </CollapsibleRegion>
        )}

        <form
          onSubmit={(e) => { e.preventDefault(); onSend(); }}
          className={isDocked ? "flex flex-col gap-1.5 px-2.5 py-2" : `flex ${!draft ? "items-center" : "items-end"} gap-1 px-2 py-1.5`}
        >
          <div className={isDocked ? "flex w-full items-center" : `flex min-w-0 flex-1 ${!draft ? "items-center" : "items-end"} gap-1`}>
            {!isDocked && !expanded && (
              <button
                type="button"
                data-dock-drag-handle="true"
                onPointerDown={onStartDrag}
                onDoubleClick={onRecenter}
                aria-label="Drag floating AI bar"
                title="Drag to move (double-click to recenter)"
                className="inline-flex h-7 w-7 shrink-0 cursor-grab touch-none items-center justify-center rounded-full text-[var(--muted)] hover:bg-[var(--surface-hover)] hover:text-[var(--fg)] active:cursor-grabbing"
              >
                <GripVertical className="h-3.5 w-3.5" strokeWidth={1.85} />
              </button>
            )}
            <textarea
              ref={inputRef}
              rows={isDocked ? 2 : 1}
              value={draft}
              onChange={(e) => onDraftChange(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                  e.preventDefault();
                  if (!busy && draft.trim()) onSend();
                }
              }}
              placeholder={placeholder}
              aria-label="Ask Folio AI"
              className={`w-full min-w-0 max-h-[110px] flex-1 resize-none overscroll-contain bg-transparent px-1.5 py-1 text-[13.5px] text-[var(--fg)] placeholder:text-[var(--muted)] outline-none focus:outline-none focus:[box-shadow:none] focus-visible:[box-shadow:none] ${
                !isDocked && !draft ? "h-7 overflow-hidden whitespace-nowrap leading-[20px]" : "overflow-y-auto leading-[1.45]"
              }`}
            />
          </div>

          <div className={isDocked ? "flex items-center justify-between gap-1" : "flex shrink-0 items-center gap-0.5"}>
            <div className="flex items-center gap-0.5">
              <button
                type="button"
                onClick={onFetchAllMail}
                disabled={busy}
                aria-label="Fetch all mail and PDFs"
                title="Fetch all mail & PDFs into Resources"
                className={`${ICON_BTN} ${ICON_IDLE}`}
              >
                <CloudDownload className="h-3.5 w-3.5" strokeWidth={1.85} />
              </button>

              <button
                type="button"
                onClick={onToggleIncludeMail}
                aria-pressed={includeMail}
                aria-label={includeMail ? "Mail context enabled" : "Enable mail context"}
                title={includeMail ? "All mail & PDFs in context" : "Include mail & PDFs in context"}
                className={`${ICON_BTN} ${includeMail ? "bg-[var(--accent-tint)] text-[var(--accent)]" : ICON_IDLE}`}
              >
                <Mail className="h-3.5 w-3.5" strokeWidth={1.85} />
              </button>

              {(expanded || isDocked) && (
                <button
                  ref={attachBtnRef}
                  type="button"
                  onClick={() => setAttachOpen((v) => !v)}
                  aria-expanded={attachOpen}
                  aria-label="Pin resources to context"
                  title="Pin PDFs or resources"
                  className={`${ICON_BTN} ${attachOpen ? "bg-[var(--surface-hover)] text-[var(--fg)]" : ICON_IDLE}`}
                >
                  <Paperclip className="h-3.5 w-3.5" strokeWidth={1.85} />
                </button>
              )}

              {!isDocked && !expanded && canDock && (
                <button
                  type="button"
                  onClick={onTogglePlacement}
                  aria-label="Dock to right side panel"
                  title="Dock to right side panel"
                  className={`${ICON_BTN} ${ICON_IDLE}`}
                >
                  <PanelRight className="h-3.5 w-3.5" strokeWidth={1.85} />
                </button>
              )}

              {!isDocked && !expanded && (
                <button
                  type="button"
                  onClick={onExpandCompact}
                  aria-label="Expand AI panel"
                  title="Expand AI panel"
                  className={`${ICON_BTN} ${ICON_IDLE}`}
                >
                  <ChevronUp className="h-3.5 w-3.5" strokeWidth={1.9} />
                </button>
              )}
            </div>

            <button
              type="submit"
              disabled={busy || !draft.trim()}
              aria-label="Send prompt"
              title="Send"
              className="js-btn-primary js-press inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full"
            >
              <ArrowUp className="h-3.5 w-3.5" strokeWidth={2.2} />
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
