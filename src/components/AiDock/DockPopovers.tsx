import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { Check, KeyRound, Trash2 } from "lucide-react";
import type { AiChatThread, AiEngineMode } from "../../lib/aiAssistantTypes";
import { POPOVER_VARIANTS, REDUCED_POPOVER } from "../../lib/motion";
import type { ResourceItem } from "../../types";
import { ResourceKindIcon } from "../Resources/ResourceCardMedia";

function computeAnchoredPos(trigger: HTMLElement | null, width: number, height: number, align: "left" | "right"): { top: number; left: number } {
  if (!trigger || typeof window === "undefined") return { top: 64, left: 16 };
  const rect = trigger.getBoundingClientRect();
  const margin = 12;
  const rawLeft = align === "right" ? rect.right - width : rect.left;
  const left = Math.max(margin, Math.min(rawLeft, window.innerWidth - width - margin));
  const openAbove = rect.bottom + height + 10 > window.innerHeight && rect.top - height - 10 > margin;
  const top = openAbove ? Math.max(margin, rect.top - height - 8) : Math.min(rect.bottom + 6, window.innerHeight - height - margin);
  return { top, left };
}

export function DockHistoryPopover({
  open, triggerRef, activeThreadId, threads, onClose, onSelectThread, onDeleteThread,
}: {
  open: boolean;
  triggerRef: RefObject<HTMLButtonElement | null>;
  activeThreadId: string | null;
  threads: ReadonlyArray<AiChatThread>;
  onClose: () => void;
  onSelectThread: (threadId: string) => void;
  onDeleteThread: (threadId: string) => void;
}) {
  const reduced = useReducedMotion();
  const popRef = useRef<HTMLDivElement | null>(null);
  const [pos, setPos] = useState({ top: 64, left: 16 });

  useLayoutEffect(() => {
    if (open) setPos(computeAnchoredPos(triggerRef.current, 260, 260, "right"));
  }, [open, triggerRef]);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      const t = e.target as Node | null;
      if (t && (popRef.current?.contains(t) || triggerRef.current?.contains(t))) return;
      onClose();
    };
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); onClose(); } };
    window.addEventListener("pointerdown", onDown, true);
    window.addEventListener("keydown", onKey, true);
    return () => { window.removeEventListener("pointerdown", onDown, true); window.removeEventListener("keydown", onKey, true); };
  }, [open, onClose, triggerRef]);

  if (typeof document === "undefined") return null;
  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div
          ref={popRef}
          key="dock-history-pop"
          role="dialog"
          aria-label="Recent AI conversations"
          data-floating-overlay="true"
          variants={reduced ? REDUCED_POPOVER : POPOVER_VARIANTS}
          initial="initial" animate="animate" exit="exit"
          style={{ top: pos.top, left: pos.left, width: 260 }}
          className="js-dock-glass-popover fixed z-[140] max-h-[268px] overflow-y-auto overscroll-contain rounded-[14px] p-1.5 text-[var(--fg)]"
        >
          <div className="px-2 py-1 text-[11.5px] font-semibold text-[var(--muted)]">Recent threads</div>
          {threads.length === 0 ? (
            <p className="px-2 py-3 text-[12.5px] text-[var(--muted)]">No saved conversations yet.</p>
          ) : (
            <div className="space-y-0.5">
              {threads.map((th) => (
                <div key={th.id} className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => { onSelectThread(th.id); onClose(); }}
                    className={`js-press flex h-8 min-w-0 flex-1 items-center justify-between gap-2 rounded-[9px] px-2 text-left text-[12.5px] ${
                      th.id === activeThreadId ? "bg-[var(--surface-hover)] font-semibold text-[var(--fg)]" : "font-medium text-[var(--fg)] hover:bg-[var(--surface-hover)]"
                    }`}
                  >
                    <span className="truncate">{th.title}</span>
                    <span className="shrink-0 tabular-nums text-[11.5px] text-[var(--muted)]">{th.messages.length}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteThread(th.id)}
                    aria-label={`Delete ${th.title}`}
                    className="js-press inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-[var(--muted)] hover:bg-[var(--surface-hover)] hover:text-[var(--danger)]"
                  >
                    <Trash2 className="h-3.5 w-3.5" strokeWidth={1.8} />
                  </button>
                </div>
              ))}
            </div>
          )}
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  );
}

export function DockEnginePopover({
  open, triggerRef, engineMode, geminiApiKey, onClose, onChangeMode, onChangeKey,
}: {
  open: boolean;
  triggerRef: RefObject<HTMLButtonElement | null>;
  engineMode: AiEngineMode;
  geminiApiKey: string;
  onClose: () => void;
  onChangeMode: (mode: AiEngineMode) => void;
  onChangeKey: (key: string) => void;
}) {
  const reduced = useReducedMotion();
  const popRef = useRef<HTMLDivElement | null>(null);
  const [pos, setPos] = useState({ top: 64, left: 16 });

  useLayoutEffect(() => {
    if (open) setPos(computeAnchoredPos(triggerRef.current, 276, engineMode === "gemini" ? 286 : 168, "left"));
  }, [open, engineMode, triggerRef]);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      const t = e.target as Node | null;
      if (t && (popRef.current?.contains(t) || triggerRef.current?.contains(t))) return;
      onClose();
    };
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); onClose(); } };
    window.addEventListener("pointerdown", onDown, true);
    window.addEventListener("keydown", onKey, true);
    return () => { window.removeEventListener("pointerdown", onDown, true); window.removeEventListener("keydown", onKey, true); };
  }, [open, onClose, triggerRef]);

  if (typeof document === "undefined") return null;
  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div
          ref={popRef}
          key="dock-engine-pop"
          role="dialog"
          aria-label="AI engine settings"
          data-floating-overlay="true"
          variants={reduced ? REDUCED_POPOVER : POPOVER_VARIANTS}
          initial="initial" animate="animate" exit="exit"
          style={{ top: pos.top, left: pos.left, width: 276 }}
          className="js-dock-glass-popover fixed z-[140] rounded-[14px] p-1.5 text-[var(--fg)]"
        >
          <div className="px-2 py-1 text-[11.5px] font-semibold text-[var(--muted)]">Assistant engine</div>
          <button
            type="button"
            onClick={() => { onChangeMode("local"); onClose(); }}
            className="js-press flex h-9 w-full items-center justify-between rounded-[9px] px-2.5 text-left text-[13px] font-medium hover:bg-[var(--surface-hover)]"
          >
            <span>Folio Local AI (offline)</span>
            {engineMode === "local" && <Check className="h-3.5 w-3.5 text-[var(--accent)]" strokeWidth={2.2} />}
          </button>
          <button
            type="button"
            onClick={() => onChangeMode("gemini")}
            className="js-press flex h-9 w-full items-center justify-between rounded-[9px] px-2.5 text-left text-[13px] font-medium hover:bg-[var(--surface-hover)]"
          >
            <span>Gemini 2.5 Flash (BYOK)</span>
            {engineMode === "gemini" && <Check className="h-3.5 w-3.5 text-[var(--accent)]" strokeWidth={2.2} />}
          </button>
          {engineMode === "gemini" && (
            <div className="mt-1.5 border-t border-[var(--line)] px-2 pt-2 pb-1">
              <label className="mb-1 flex items-center gap-1.5 text-[11.5px] font-medium text-[var(--muted)]">
                <KeyRound className="h-3 w-3" strokeWidth={1.8} />
                <span>Gemini API key (local browser only)</span>
              </label>
              <input
                type="password"
                value={geminiApiKey}
                onChange={(e) => onChangeKey(e.target.value)}
                placeholder="Paste key or leave blank for local AI"
                aria-label="Gemini API key"
                className="js-field h-8 w-full rounded-[8px] px-2.5 text-[12.5px] text-[var(--fg)] placeholder:text-[var(--muted)]"
              />
            </div>
          )}
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  );
}

export function DockAttachPopover({
  open, triggerRef, resources, pinnedIds, onClose, onTogglePin,
}: {
  open: boolean;
  triggerRef: RefObject<HTMLButtonElement | null>;
  resources: ReadonlyArray<ResourceItem>;
  pinnedIds: ReadonlyArray<string>;
  onClose: () => void;
  onTogglePin: (resourceId: string) => void;
}) {
  const reduced = useReducedMotion();
  const popRef = useRef<HTMLDivElement | null>(null);
  const [pos, setPos] = useState({ top: 64, left: 16 });

  useLayoutEffect(() => {
    if (open) setPos(computeAnchoredPos(triggerRef.current, 260, 260, "left"));
  }, [open, triggerRef]);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      const t = e.target as Node | null;
      if (t && (popRef.current?.contains(t) || triggerRef.current?.contains(t))) return;
      onClose();
    };
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); onClose(); } };
    window.addEventListener("pointerdown", onDown, true);
    window.addEventListener("keydown", onKey, true);
    return () => { window.removeEventListener("pointerdown", onDown, true); window.removeEventListener("keydown", onKey, true); };
  }, [open, onClose, triggerRef]);

  if (typeof document === "undefined") return null;
  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div
          ref={popRef}
          key="dock-attach-pop"
          role="dialog"
          aria-label="Pin resources to AI context"
          data-floating-overlay="true"
          variants={reduced ? REDUCED_POPOVER : POPOVER_VARIANTS}
          initial="initial" animate="animate" exit="exit"
          style={{ top: pos.top, left: pos.left, width: 260 }}
          className="js-dock-glass-popover fixed z-[140] max-h-[268px] overflow-y-auto overscroll-contain rounded-[14px] p-1.5 text-[var(--fg)]"
        >
          <div className="px-2 py-1 text-[11.5px] font-semibold text-[var(--muted)]">Pin PDFs &amp; resources</div>
          {resources.length === 0 ? (
            <p className="px-2 py-3 text-[12.5px] text-[var(--muted)]">No saved resources yet.</p>
          ) : (
            <div className="space-y-0.5">
              {resources.slice(0, 14).map((r) => {
                const pinned = pinnedIds.includes(r.id);
                return (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => onTogglePin(r.id)}
                    className="js-press flex h-8 w-full items-center justify-between gap-2 rounded-[9px] px-2 text-left text-[12.5px] font-medium hover:bg-[var(--surface-hover)]"
                  >
                    <span className="flex min-w-0 items-center gap-2">
                      <ResourceKindIcon kind={r.kind} className="h-3.5 w-3.5 shrink-0 text-[var(--muted)]" />
                      <span className="truncate">{r.title}</span>
                    </span>
                    {pinned && <Check className="h-3.5 w-3.5 shrink-0 text-[var(--accent)]" strokeWidth={2.2} />}
                  </button>
                );
              })}
            </div>
          )}
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  );
}
