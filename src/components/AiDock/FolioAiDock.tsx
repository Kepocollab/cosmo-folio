import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import {
  AI_ENGINE_MODE_KEY, AI_GEMINI_KEY_STORAGE, persistAiThreads, readStoredAiThreads,
  type AiActionOffer, type AiChatMessage, type AiChatThread, type AiCitation, type AiEngineMode, type AiFetchSummary,
} from "../../lib/aiAssistantTypes";
import { EASE_OUT, REDUCED_FADE } from "../../lib/motion";
import type { WorkspaceState } from "../../types";
import type { ComposeDraftRequest } from "../Layout/WorkspaceTabHost";
import { DockComposer } from "./DockComposer";
import { DockHeader } from "./DockHeader";
import { DockMessages } from "./DockMessages";
import { DockMotionShell } from "./DockMotionShell";
import {
  persistDockCollapsed, persistDockPlacement, persistIncludeMail,
  readStoredIncludeMail, type DockPlacement, type DockSizeMode,
} from "./dockState";
import { useDockDrag } from "./useDockDrag";
import { useDockResize } from "./useDockResize";

export interface FolioAiDockProps {
  visible: boolean;
  placement: DockPlacement;
  collapsed: boolean;
  canDock: boolean;
  reservedSiblingWidth?: number;
  state: WorkspaceState;
  activeResourceId: string | null;
  activeMailId: string | null;
  onChangePlacement: (next: DockPlacement) => void;
  onChangeCollapsed: (next: boolean) => void;
  onOpenResource: (resourceId: string) => void;
  onOpenMail: (mailId: string) => void;
  onJumpToCalendar: (dateIso: string, eventId?: string) => void;
  onOpenComposeDraft: (draft: ComposeDraftRequest) => void;
  onFetchAllMail: () => Promise<AiFetchSummary | null>;
  onOpenDigest: () => void;
  onScheduleAllDigest: () => number;
  onFloatingExpandedChange?: (expanded: boolean) => void;
}

export const FolioAiDock = memo(function FolioAiDock({
  visible, placement, collapsed, canDock, reservedSiblingWidth = 0, state, activeResourceId, activeMailId,
  onChangePlacement, onChangeCollapsed, onOpenResource, onOpenMail, onJumpToCalendar,
  onOpenComposeDraft, onFetchAllMail, onOpenDigest, onScheduleAllDigest, onFloatingExpandedChange,
}: FolioAiDockProps) {
  const reduced = useReducedMotion();
  const effectivePlacement: DockPlacement = placement === "docked" && canDock ? "docked" : "floating";
  const isDocked = effectivePlacement === "docked";

  const [sizeMode, setSizeMode] = useState<DockSizeMode>("pill");
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [includeMail, setIncludeMail] = useState<boolean>(readStoredIncludeMail);
  const [pinnedIds, setPinnedIds] = useState<string[]>([]);
  const [threads, setThreads] = useState<AiChatThread[]>(readStoredAiThreads);
  const [activeThreadId, setActiveThreadId] = useState<string | null>(() => threads[0]?.id ?? null);
  const [flipTick, setFlipTick] = useState(0);
  const [engineMode, setEngineMode] = useState<AiEngineMode>(() => {
    try { return window.localStorage.getItem(AI_ENGINE_MODE_KEY) === "gemini" ? "gemini" : "local"; } catch { return "local"; }
  });
  const [geminiApiKey, setGeminiApiKey] = useState<string>(() => {
    try { return window.localStorage.getItem(AI_GEMINI_KEY_STORAGE) ?? ""; } catch { return ""; }
  });

  const inputRef = useRef<HTMLTextAreaElement | null>(null);
  const surfaceRef = useRef<HTMLDivElement | null>(null);
  const slotRef = useRef<HTMLDivElement | null>(null);
  const flipOriginRectRef = useRef<DOMRect | null>(null);

  const expanded = isDocked || sizeMode !== "pill";
  const isFull = sizeMode === "full";
  const { dockRef, anchor, anchorRef, dragging, startDrag, recenterDock } = useDockDrag(sizeMode);
  const resize = useDockResize({ active: isDocked && !collapsed && visible, reservedSiblingWidth, shellRef: dockRef, slotRef });

  const activeThread = useMemo(() => threads.find((t) => t.id === activeThreadId) ?? null, [threads, activeThreadId]);
  const messages = activeThread?.messages ?? [];
  const activeResource = useMemo(
    () => (activeResourceId ? state.resources.find((r) => r.id === activeResourceId) ?? null : null),
    [activeResourceId, state.resources],
  );
  const activeMailSubject = useMemo(() => {
    if (!includeMail || !activeMailId) return null;
    return state.messages.find((m) => m.id === activeMailId)?.subject ?? null;
  }, [includeMail, activeMailId, state.messages]);

  const activeMailCount = useMemo(
    () => (expanded ? state.messages.filter((m) => !m.isArchived).length : 0),
    [expanded, state.messages],
  );
  const attachmentCount = useMemo(
    () => (expanded ? state.messages.filter((m) => !m.isArchived).reduce((acc, m) => acc + m.attachments.length, 0) : 0),
    [expanded, state.messages],
  );

  useEffect(() => { persistAiThreads(threads); }, [threads]);
  useEffect(() => {
    onFloatingExpandedChange?.(visible && !isDocked && expanded);
  }, [visible, isDocked, expanded, onFloatingExpandedChange]);

  useEffect(() => {
    if (!visible || isDocked || !expanded) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      if (document.querySelector('[data-modal-overlay="true"], [data-floating-overlay="true"]')) return;
      e.preventDefault();
      setSizeMode("pill");
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [visible, isDocked, expanded]);

  const handleTogglePlacement = useCallback(() => {
    if (visible && !(isDocked && collapsed) && surfaceRef.current) {
      flipOriginRectRef.current = surfaceRef.current.getBoundingClientRect();
    }
    const next: DockPlacement = isDocked ? "floating" : "docked";
    persistDockPlacement(next);
    onChangePlacement(next);
    setFlipTick((t) => t + 1);
    if (next === "docked") {
      persistDockCollapsed(false);
      onChangeCollapsed(false);
      setSizeMode((m) => (m === "pill" ? "compact" : m));
    }
  }, [visible, isDocked, collapsed, onChangePlacement, onChangeCollapsed]);

  const handleRetractDocked = useCallback(() => {
    persistDockCollapsed(true);
    onChangeCollapsed(true);
    inputRef.current?.blur();
  }, [onChangeCollapsed]);

  const handleReopenDocked = useCallback(() => {
    persistDockCollapsed(false);
    onChangeCollapsed(false);
    window.requestAnimationFrame(() => inputRef.current?.focus());
  }, [onChangeCollapsed]);

  const handleToggleIncludeMail = useCallback(() => {
    setIncludeMail((prev) => {
      const next = !prev;
      persistIncludeMail(next);
      return next;
    });
  }, []);

  const handleSend = useCallback(async (overridePrompt?: string) => {
    const clean = (overridePrompt ?? draft).trim();
    if (!clean || busy) return;
    setDraft("");
    setSizeMode((m) => (m === "pill" ? "compact" : m));
    setBusy(true);

    const now = new Date().toISOString();
    const userMsg: AiChatMessage = { id: `u-${Date.now()}`, role: "user", content: clean, createdAt: now };
    const threadId = activeThreadId ?? `th-${Date.now()}`;
    setActiveThreadId(threadId);
    setThreads((prev) => {
      const existing = prev.find((t) => t.id === threadId);
      if (existing) {
        return prev.map((t) => (t.id === threadId ? { ...t, updatedAt: now, messages: [...t.messages, userMsg] } : t));
      }
      return [{ id: threadId, title: clean.slice(0, 42), updatedAt: now, messages: [userMsg] }, ...prev];
    });

    try {
      const { runAiAssistantTurn } = await import("../../lib/aiAssistantEngine");
      const reply = await runAiAssistantTurn({
        prompt: clean, state, includeMail, activeResourceId, activeMailId,
        pinnedResourceIds: pinnedIds, engineMode, geminiApiKey,
        callbacks: { onFetchAllMail, onScheduleAllDigest },
      });
      const aiMsg: AiChatMessage = {
        id: `a-${Date.now()}`, role: "assistant", content: reply.content, createdAt: new Date().toISOString(),
        citations: reply.citations, actions: reply.actions, steps: reply.steps, engineLabel: reply.engineLabel,
      };
      setThreads((prev) => prev.map((t) => (t.id === threadId ? { ...t, updatedAt: aiMsg.createdAt, messages: [...t.messages, aiMsg] } : t)));
    } finally {
      setBusy(false);
    }
  }, [
    draft, busy, activeThreadId, state, includeMail, activeResourceId, activeMailId,
    pinnedIds, engineMode, geminiApiKey, onFetchAllMail, onScheduleAllDigest,
  ]);

  const handleOpenCitation = useCallback((cite: AiCitation) => {
    if (cite.kind === "resource") onOpenResource(cite.id);
    else if (cite.kind === "mail") onOpenMail(cite.id);
    else {
      const ev = state.events.find((e) => e.id === cite.id);
      if (ev) onJumpToCalendar(ev.date, ev.id);
    }
  }, [onOpenResource, onOpenMail, onJumpToCalendar, state.events]);

  const handleRunAction = useCallback((action: AiActionOffer) => {
    if (action.kind === "fetch-mail") void handleSend("Fetch all emails & PDFs");
    else if (action.kind === "open-digest") onOpenDigest();
    else if (action.kind === "schedule-all") void handleSend("Schedule all deadlines from mail");
    else if (action.kind === "compose-reply" && action.composeDraft) onOpenComposeDraft(action.composeDraft);
  }, [handleSend, onOpenDigest, onOpenComposeDraft]);

  const sheetClass = isDocked
    ? "flex min-h-0 flex-1 flex-col"
    : `flex flex-col ${isFull ? "h-[min(520px,calc(100vh-140px))] min-h-[300px]" : "h-[min(390px,calc(100vh-180px))] min-h-[240px]"}`;

  return (
    <DockMotionShell
      dockRef={dockRef} surfaceRef={surfaceRef} slotRef={slotRef}
      hidden={!visible} isDocked={isDocked} dockCollapsed={collapsed} expanded={expanded} isFull={isFull}
      dragging={dragging} busy={busy} anchor={anchor} anchorRef={anchorRef} resize={resize}
      flipTick={flipTick} flipOriginRectRef={flipOriginRectRef} onReopenDocked={handleReopenDocked}
    >
      <AnimatePresence initial={false}>
        {expanded && (
          <motion.div
            key="folio-ai-sheet"
            variants={reduced ? REDUCED_FADE : undefined}
            initial={reduced ? "initial" : { opacity: 0, y: 10 }}
            animate={reduced ? "animate" : { opacity: 1, y: 0 }}
            exit={reduced ? "exit" : { opacity: 0, y: 8 }}
            transition={{ duration: reduced ? 0.15 : 0.22, ease: EASE_OUT }}
            className={sheetClass}
          >
            <DockHeader
              placement={effectivePlacement} canDock={canDock} isFull={isFull}
              engineMode={engineMode} geminiApiKey={geminiApiKey}
              activeThreadId={activeThreadId} threads={threads}
              onChangeMode={(m) => { setEngineMode(m); try { window.localStorage.setItem(AI_ENGINE_MODE_KEY, m); } catch { /* ignore */ } }}
              onChangeKey={(k) => { setGeminiApiKey(k); try { window.localStorage.setItem(AI_GEMINI_KEY_STORAGE, k); } catch { /* ignore */ } }}
              onSelectThread={setActiveThreadId}
              onDeleteThread={(id) => {
                setThreads((prev) => prev.filter((t) => t.id !== id));
                setActiveThreadId((cur) => (cur === id ? null : cur));
              }}
              onNewChat={() => { setActiveThreadId(null); window.requestAnimationFrame(() => inputRef.current?.focus()); }}
              onTogglePlacement={handleTogglePlacement}
              onRetractDocked={handleRetractDocked}
              onToggleFull={() => setSizeMode((m) => (m === "full" ? "compact" : "full"))}
              onCollapsePill={() => setSizeMode("pill")}
              onStartDrag={startDrag}
              onRecenter={recenterDock}
            />
            <DockMessages
              messages={messages} busy={busy} activeMailCount={activeMailCount} attachmentCount={attachmentCount}
              onSendPrompt={(p) => void handleSend(p)} onOpenCitation={handleOpenCitation} onRunAction={handleRunAction}
            />
          </motion.div>
        )}
      </AnimatePresence>

      <DockComposer
        inputRef={inputRef} placement={effectivePlacement} canDock={canDock} expanded={expanded}
        draft={draft} busy={busy} includeMail={includeMail} activeResource={activeResource}
        activeMailSubject={activeMailSubject} resources={state.resources} pinnedIds={pinnedIds}
        onDraftChange={setDraft} onToggleIncludeMail={handleToggleIncludeMail}
        onTogglePinResource={(id) => setPinnedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]))}
        onRemovePinned={(id) => setPinnedIds((prev) => prev.filter((x) => x !== id))}
        onExpandCompact={() => setSizeMode("compact")}
        onTogglePlacement={handleTogglePlacement}
        onFetchAllMail={() => void handleSend("Fetch all emails & PDFs")}
        onStartDrag={startDrag} onRecenter={recenterDock}
        onSend={() => void handleSend()}
      />
    </DockMotionShell>
  );
});
