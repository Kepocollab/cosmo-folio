import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion, useReducedMotion, type Variants } from "motion/react";
import { Download, RotateCcw, Settings, Trash2, Upload } from "lucide-react";
import { EASE_OUT, POPOVER_VARIANTS, REDUCED_POPOVER } from "../../lib/motion";
import { workspaceActions } from "../../store/workspaceStore";
import type { ThemeMode, UserProfile } from "../../types";
import { SlidingSegmentedControl } from "../shared/SlidingSegmentedControl";

export interface SettingsPopoverProps {
  theme: ThemeMode;
  userProfile?: UserProfile;
  onThemeChange: (theme: ThemeMode) => void;
  onExportWorkspace: () => void;
  onImportWorkspace: (file: File) => void;
  onStartBlankWorkspace: () => boolean | void;
  onResetDemoData: () => boolean | void;
}

type ConfirmAction = "blank" | "reset" | null;
const POPOVER_WIDTH = 276;
const VIEWPORT_MARGIN = 12;
const RESET_SWAP_VARIANTS: Variants = {
  initial: { opacity: 0, y: 3 },
  animate: { opacity: 1, y: 0, transition: { duration: 0.16, ease: EASE_OUT } },
  exit: { opacity: 0, y: -3, transition: { duration: 0.16, ease: EASE_OUT } },
};
const THEME_OPTIONS: ReadonlyArray<{ id: ThemeMode; label: string }> = [
  { id: "light", label: "Light" },
  { id: "dark", label: "Dark" },
];
const INPUT_CLASS =
  "h-7 w-full rounded-[8px] border border-[var(--line)] bg-[var(--bg)] px-2 text-[12.5px] text-[var(--fg)] placeholder:text-[var(--muted)] transition-colors focus:border-[var(--line-strong)] focus:outline-none";

interface ConfirmRowProps {
  active: boolean; variants: Variants; idleKey: string; confirmKey: string;
  idleLabel: string; confirmPrompt: string; confirmLabel: string;
  tone: "neutral" | "danger"; icon: ReactNode;
  onRequest: () => void; onCancel: () => void; onConfirm: () => void;
}

function ConfirmRow({
  active, variants, idleKey, confirmKey, idleLabel, confirmPrompt, confirmLabel, tone, icon, onRequest, onCancel, onConfirm,
}: ConfirmRowProps) {
  return (
    <div className="grid items-center">
      <AnimatePresence initial={false}>
        {active ? (
          <motion.div
            key={confirmKey} variants={variants} initial="initial" animate="animate" exit="exit"
            className="[grid-area:1/1] flex min-h-8 items-center justify-between gap-2 rounded-[10px] bg-[var(--danger-tint)] px-2.5 py-0.5"
          >
            <span className="text-[12.5px] font-medium text-[var(--danger)]">{confirmPrompt}</span>
            <div className="flex items-center gap-1">
              <button type="button" onClick={onCancel} className="js-btn-subtle inline-flex h-7 items-center justify-center rounded-[8px] px-2 text-[12px] font-medium">Cancel</button>
              <button type="button" onClick={onConfirm} className="js-btn-danger inline-flex h-7 items-center justify-center rounded-[8px] px-2 text-[12px] font-medium">{confirmLabel}</button>
            </div>
          </motion.div>
        ) : (
          <motion.button
            key={idleKey} type="button" variants={variants} initial="initial" animate="animate" exit="exit" onClick={onRequest}
            className={`js-press [grid-area:1/1] flex h-8 w-full items-center justify-between rounded-[10px] px-2.5 text-[13px] font-medium ${
              tone === "danger" ? "text-[var(--danger)] hover:bg-[var(--danger-tint)]" : "text-[var(--fg)] hover:bg-[var(--surface-hover)]"
            }`}
          >
            <span>{idleLabel}</span>
            {icon}
          </motion.button>
        )}
      </AnimatePresence>
    </div>
  );
}

export function SettingsPopover({
  theme, userProfile, onThemeChange, onExportWorkspace, onImportWorkspace, onStartBlankWorkspace, onResetDemoData,
}: SettingsPopoverProps) {
  const reduced = useReducedMotion();
  const [open, setOpen] = useState(false);
  const [confirmAction, setConfirmAction] = useState<ConfirmAction>(null);
  const [nameDraft, setNameDraft] = useState(userProfile?.name ?? "");
  const [emailDraft, setEmailDraft] = useState(userProfile?.email ?? "");
  const [pos, setPos] = useState<{ top: number; left: number }>({ top: 56, left: 12 });

  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const popoverRef = useRef<HTMLDivElement | null>(null);
  const importInputRef = useRef<HTMLInputElement | null>(null);
  const draftRef = useRef({ name: nameDraft, email: emailDraft });
  draftRef.current = { name: nameDraft, email: emailDraft };

  const commitProfile = useCallback((): boolean => {
    const nextName = draftRef.current.name.trim();
    const nextEmail = draftRef.current.email.trim();
    const prevName = userProfile?.name ?? "";
    const prevEmail = userProfile?.email ?? "";
    if (nextName === prevName && nextEmail === prevEmail) return true;
    const saved = workspaceActions.updateUserProfile({ name: nextName, email: nextEmail });
    if (!saved) {
      draftRef.current = { name: prevName, email: prevEmail };
      setNameDraft(prevName);
      setEmailDraft(prevEmail);
    }
    return saved;
  }, [userProfile?.name, userProfile?.email]);

  const close = useCallback((restoreFocus = false, saveProfile = true) => {
    if (saveProfile) commitProfile();
    setOpen(false);
    setConfirmAction(null);
    if (restoreFocus) window.requestAnimationFrame(() => triggerRef.current?.focus());
  }, [commitProfile]);

  const updatePosition = useCallback(() => {
    const rect = triggerRef.current?.getBoundingClientRect();
    if (!rect) return;
    const height = popoverRef.current?.offsetHeight ?? 390;
    const left = Math.max(VIEWPORT_MARGIN, Math.min(rect.right - POPOVER_WIDTH, Math.max(VIEWPORT_MARGIN, window.innerWidth - POPOVER_WIDTH - VIEWPORT_MARGIN)));
    const top = Math.max(VIEWPORT_MARGIN, Math.min(rect.bottom + 8, Math.max(VIEWPORT_MARGIN, window.innerHeight - height - VIEWPORT_MARGIN)));
    setPos({ top, left });
  }, []);

  useEffect(() => {
    if (!open) return;
    setNameDraft(userProfile?.name ?? "");
    setEmailDraft(userProfile?.email ?? "");
  }, [open, userProfile?.name, userProfile?.email]);

  useLayoutEffect(() => { if (open) updatePosition(); }, [open, confirmAction, updatePosition]);

  useEffect(() => {
    if (!open) return;
    const raf = window.requestAnimationFrame(() => {
      popoverRef.current?.querySelector<HTMLElement>("button:not(:disabled)")?.focus({ preventScroll: true });
    });
    return () => window.cancelAnimationFrame(raf);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onMouseDown = (event: MouseEvent) => {
      const target = event.target as HTMLElement | null;
      if (target && !popoverRef.current?.contains(target) && !triggerRef.current?.contains(target)) close(false, true);
    };
    const onFocusIn = (event: FocusEvent) => {
      const target = event.target as HTMLElement | null;
      if (target && !popoverRef.current?.contains(target) && !triggerRef.current?.contains(target)) close(false, true);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      close(true, false);
    };
    window.addEventListener("resize", updatePosition);
    document.addEventListener("mousedown", onMouseDown);
    document.addEventListener("focusin", onFocusIn);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("resize", updatePosition);
      document.removeEventListener("mousedown", onMouseDown);
      document.removeEventListener("focusin", onFocusIn);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [open, close, updatePosition]);

  const handleConfirm = (action: Exclude<ConfirmAction, null>) => {
    const ok = action === "blank" ? onStartBlankWorkspace() : onResetDemoData();
    if (ok !== false) close(true, false);
  };

  const swapVariants = reduced ? REDUCED_POPOVER : RESET_SWAP_VARIANTS;

  return (
    <>
      <button
        ref={triggerRef} type="button"
        onClick={() => (open ? close(false, true) : (updatePosition(), setOpen(true)))}
        aria-haspopup="dialog" aria-expanded={open} aria-label="Settings" title="Settings"
        className={`js-btn-ghost inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${open ? "bg-[var(--surface-hover)] text-[var(--fg)]" : ""}`}
      >
        <Settings className={`h-4 w-4 transition-transform duration-200 ease-[var(--ease-out)] motion-reduce:transition-none ${open ? "rotate-[25deg] motion-reduce:rotate-0" : "rotate-0"}`} strokeWidth={1.75} />
      </button>

      {typeof document !== "undefined" &&
        createPortal(
          <AnimatePresence>
            {open && (
              <motion.div
                key="settings-popover" ref={popoverRef} role="dialog" aria-label="Settings" data-floating-overlay="true"
                variants={reduced ? REDUCED_POPOVER : POPOVER_VARIANTS} initial="initial" animate="animate" exit="exit"
                style={{ top: pos.top, left: pos.left, width: POPOVER_WIDTH }}
                className="js-glass-popover js-origin-tr fixed z-[130] max-h-[calc(100dvh-24px)] overflow-y-auto rounded-[16px] p-1.5 text-[var(--fg)]"
              >
                <div className="px-2.5 pb-1 pt-1 text-[12px] font-semibold tracking-[-0.01em] text-[var(--muted)]">Settings</div>

                <div className="flex flex-col gap-1.5 px-2.5 py-1.5">
                  <span className="text-[12px] font-medium text-[var(--muted)]">Profile</span>
                  <input
                    type="text" value={nameDraft} onChange={(e) => setNameDraft(e.target.value)} onBlur={commitProfile}
                    onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); }}
                    placeholder="Alex Chen" aria-label="Profile name" className={INPUT_CLASS}
                  />
                  <input
                    type="email" value={emailDraft} onChange={(e) => setEmailDraft(e.target.value)} onBlur={commitProfile}
                    onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); }}
                    placeholder="alex.chen@oakridge.edu" aria-label="Profile email" className={INPUT_CLASS}
                  />
                </div>

                <div className="my-1.5 border-t border-[var(--line)]/80" />

                <div className="flex min-h-[38px] items-center justify-between gap-3 rounded-[10px] px-2.5 py-1">
                  <span className="text-[13px] font-medium text-[var(--fg)]">Theme</span>
                  <SlidingSegmentedControl
                    options={THEME_OPTIONS} value={theme} onChange={onThemeChange} ariaLabel="Theme"
                    className="h-7 px-[2px] py-[1px]" buttonClassName="h-6 px-2.5 py-0 text-[12px]"
                  />
                </div>

                <div className="my-1.5 border-t border-[var(--line)]/80" />

                <input
                  ref={importInputRef} type="file" accept="application/json,.json" className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    e.target.value = "";
                    if (file) { onImportWorkspace(file); close(false, true); }
                  }}
                />
                <button
                  type="button" onClick={() => { onExportWorkspace(); close(false, true); }}
                  className="js-press flex h-8 w-full items-center justify-between rounded-[10px] px-2.5 text-[13px] font-medium text-[var(--fg)] hover:bg-[var(--surface-hover)]"
                >
                  <span>Export workspace (.json)</span>
                  <Download className="h-3.5 w-3.5 shrink-0 text-[var(--muted)]" strokeWidth={1.8} />
                </button>
                <button
                  type="button" onClick={() => importInputRef.current?.click()}
                  className="js-press flex h-8 w-full items-center justify-between rounded-[10px] px-2.5 text-[13px] font-medium text-[var(--fg)] hover:bg-[var(--surface-hover)]"
                >
                  <span>Import backup / folder pack (.json)</span>
                  <Upload className="h-3.5 w-3.5 shrink-0 text-[var(--muted)]" strokeWidth={1.8} />
                </button>

                <div className="my-1.5 border-t border-[var(--line)]/80" />

                <div className="flex flex-col gap-0.5">
                  <ConfirmRow
                    active={confirmAction === "blank"} variants={swapVariants} idleKey="trigger-blank" confirmKey="confirm-blank"
                    idleLabel="Start blank workspace" confirmPrompt="Clear all items?" confirmLabel="Clear" tone="neutral"
                    icon={<Trash2 className="h-3.5 w-3.5 shrink-0 text-[var(--muted)]" strokeWidth={1.8} />}
                    onRequest={() => setConfirmAction("blank")} onCancel={() => setConfirmAction(null)} onConfirm={() => handleConfirm("blank")}
                  />
                  <ConfirmRow
                    active={confirmAction === "reset"} variants={swapVariants} idleKey="trigger-reset" confirmKey="confirm-reset"
                    idleLabel="Reset demo data" confirmPrompt="Reset demo data?" confirmLabel="Reset" tone="danger"
                    icon={<RotateCcw className="h-3.5 w-3.5 shrink-0" strokeWidth={1.8} />}
                    onRequest={() => setConfirmAction("reset")} onCancel={() => setConfirmAction(null)} onConfirm={() => handleConfirm("reset")}
                  />
                </div>
              </motion.div>
            )}
          </AnimatePresence>,
          document.body,
        )}
    </>
  );
}
