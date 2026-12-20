import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion, useReducedMotion, type Variants } from "motion/react";
import { Download, RotateCcw, Settings, Upload } from "lucide-react";
import { EASE_OUT, POPOVER_VARIANTS } from "../../lib/motion";
import type { ThemeMode } from "../../types";
import { SlidingSegmentedControl } from "../shared/SlidingSegmentedControl";

export interface SettingsPopoverProps {
  theme: ThemeMode;
  onThemeChange: (theme: ThemeMode) => void;
  onExportWorkspace: () => void;
  onImportWorkspace: (file: File) => void;
  onResetDemoData: () => void;
}

const POPOVER_WIDTH = 264;
const VIEWPORT_MARGIN = 12;

const REDUCED_FADE: Variants = {
  initial: { opacity: 0 },
  animate: { opacity: 1, transition: { duration: 0.12 } },
  exit: { opacity: 0, transition: { duration: 0.1 } },
};

const RESET_SWAP_VARIANTS: Variants = {
  initial: { opacity: 0, y: 3 },
  animate: { opacity: 1, y: 0, transition: { duration: 0.16, ease: EASE_OUT } },
  exit: { opacity: 0, y: -3, transition: { duration: 0.16, ease: EASE_OUT } },
};

const THEME_OPTIONS: ReadonlyArray<{ id: ThemeMode; label: string }> = [
  { id: "light", label: "Light" },
  { id: "dark", label: "Dark" },
];

export function SettingsPopover({
  theme,
  onThemeChange,
  onExportWorkspace,
  onImportWorkspace,
  onResetDemoData,
}: SettingsPopoverProps) {
  const reduced = useReducedMotion();
  const [open, setOpen] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const [pos, setPos] = useState<{ top: number; left: number }>({ top: 56, left: 12 });
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const popoverRef = useRef<HTMLDivElement | null>(null);
  const importInputRef = useRef<HTMLInputElement | null>(null);

  const close = useCallback((restoreFocus = false) => {
    setOpen(false);
    setConfirmReset(false);
    if (restoreFocus) {
      window.requestAnimationFrame(() => triggerRef.current?.focus());
    }
  }, []);

  const updatePosition = useCallback(() => {
    const rect = triggerRef.current?.getBoundingClientRect();
    if (!rect) return;
    const maxLeft = Math.max(VIEWPORT_MARGIN, window.innerWidth - POPOVER_WIDTH - VIEWPORT_MARGIN);
    const left = Math.max(VIEWPORT_MARGIN, Math.min(rect.right - POPOVER_WIDTH, maxLeft));
    const maxTop = Math.max(VIEWPORT_MARGIN, window.innerHeight - 252);
    const top = Math.max(VIEWPORT_MARGIN, Math.min(rect.bottom + 8, maxTop));
    setPos({ top, left });
  }, []);

  useLayoutEffect(() => {
    if (!open) return;
    updatePosition();
  }, [open, updatePosition]);

  useEffect(() => {
    if (!open) return;
    const raf = window.requestAnimationFrame(() => {
      popoverRef.current?.querySelector<HTMLElement>("button:not(:disabled)")?.focus({ preventScroll: true });
    });
    return () => window.cancelAnimationFrame(raf);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onResize = () => updatePosition();
    const onMouseDown = (event: MouseEvent) => {
      const target = event.target as HTMLElement | null;
      if (!target) return;
      if (popoverRef.current?.contains(target) || triggerRef.current?.contains(target)) return;
      close(false);
    };
    const onFocusIn = (event: FocusEvent) => {
      const target = event.target as HTMLElement | null;
      if (target && !popoverRef.current?.contains(target) && !triggerRef.current?.contains(target)) close(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      close(true);
    };
    window.addEventListener("resize", onResize);
    document.addEventListener("mousedown", onMouseDown);
    document.addEventListener("focusin", onFocusIn);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("resize", onResize);
      document.removeEventListener("mousedown", onMouseDown);
      document.removeEventListener("focusin", onFocusIn);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [open, close, updatePosition]);

  const handleConfirmReset = () => {
    onResetDemoData();
    close(true);
  };

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        onClick={() => {
          if (open) {
            close(false);
          } else {
            updatePosition();
            setOpen(true);
          }
        }}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label="Settings"
        title="Settings"
        className={`js-btn-ghost inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${
          open ? "bg-[var(--surface-hover)] text-[var(--fg)]" : ""
        }`}
      >
        <Settings
          className={`h-4 w-4 transition-transform duration-200 ease-[var(--ease-out)] motion-reduce:transition-none ${
            open ? "rotate-[25deg] motion-reduce:rotate-0" : "rotate-0"
          }`}
          strokeWidth={1.75}
        />
      </button>

      {typeof document !== "undefined" &&
        createPortal(
          <AnimatePresence>
            {open && (
              <motion.div
                key="settings-popover"
                ref={popoverRef}
                role="dialog"
                aria-label="Settings"
                data-floating-overlay="true"
                variants={reduced ? REDUCED_FADE : POPOVER_VARIANTS}
                initial="initial"
                animate="animate"
                exit="exit"
                style={{ top: pos.top, left: pos.left, width: POPOVER_WIDTH }}
                className="js-glass-popover js-origin-tr fixed z-[130] rounded-[16px] p-1.5 text-[var(--fg)]"
              >
                <div className="px-2.5 pb-1.5 pt-1 text-[12px] font-semibold tracking-[-0.01em] text-[var(--muted)]">
                  Settings
                </div>

                {/* Theme */}
                <div className="flex min-h-[38px] items-center justify-between gap-3 rounded-[10px] px-2.5 py-1">
                  <span className="text-[13px] font-medium text-[var(--fg)]">Theme</span>
                  <SlidingSegmentedControl
                    options={THEME_OPTIONS}
                    value={theme}
                    onChange={onThemeChange}
                    ariaLabel="Theme"
                    className="h-7 px-[2px] py-[1px]"
                    buttonClassName="h-6 px-2.5 py-0 text-[12px]"
                  />
                </div>

                <div className="my-1.5 border-t border-[var(--line)]/80" />

                <input
                  ref={importInputRef}
                  type="file"
                  accept="application/json,.json"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    e.target.value = "";
                    if (file) {
                      onImportWorkspace(file);
                      close(false);
                    }
                  }}
                />
                <button
                  type="button"
                  onClick={() => { onExportWorkspace(); close(false); }}
                  className="js-press flex h-8 w-full items-center justify-between rounded-[10px] px-2.5 text-[13px] font-medium text-[var(--fg)] hover:bg-[var(--surface-hover)]"
                >
                  <span>Export workspace (.json)</span>
                  <Download className="h-3.5 w-3.5 shrink-0 text-[var(--muted)]" strokeWidth={1.8} />
                </button>
                <button
                  type="button"
                  onClick={() => importInputRef.current?.click()}
                  className="js-press flex h-8 w-full items-center justify-between rounded-[10px] px-2.5 text-[13px] font-medium text-[var(--fg)] hover:bg-[var(--surface-hover)]"
                >
                  <span>Import backup (.json)</span>
                  <Upload className="h-3.5 w-3.5 shrink-0 text-[var(--muted)]" strokeWidth={1.8} />
                </button>

                <div className="my-1.5 border-t border-[var(--line)]/80" />

                <div className="grid items-center">
                  <AnimatePresence initial={false}>
                    {confirmReset ? (
                      <motion.div
                        key="confirm-reset"
                        variants={reduced ? REDUCED_FADE : RESET_SWAP_VARIANTS}
                        initial="initial"
                        animate="animate"
                        exit="exit"
                        className="[grid-area:1/1] flex min-h-8 items-center justify-between gap-2 rounded-[10px] bg-[var(--danger-tint)] px-2.5 py-0.5"
                      >
                        <span className="text-[12.5px] font-medium text-[var(--danger)]">Reset demo data?</span>
                        <div className="flex items-center gap-1">
                          <button type="button" onClick={() => setConfirmReset(false)} className="js-btn-subtle inline-flex h-7 items-center justify-center rounded-[8px] px-2.5 text-[12px] font-medium">
                            Cancel
                          </button>
                          <button type="button" onClick={handleConfirmReset} className="js-btn-danger inline-flex h-7 items-center justify-center rounded-[8px] px-2.5 text-[12px] font-medium">
                            Reset
                          </button>
                        </div>
                      </motion.div>
                    ) : (
                      <motion.button
                        key="trigger-reset"
                        type="button"
                        variants={reduced ? REDUCED_FADE : RESET_SWAP_VARIANTS}
                        initial="initial"
                        animate="animate"
                        exit="exit"
                        onClick={() => setConfirmReset(true)}
                        className="js-press [grid-area:1/1] flex h-8 w-full items-center justify-between rounded-[10px] px-2.5 text-[13px] font-medium text-[var(--danger)] hover:bg-[var(--danger-tint)]"
                      >
                        <span>Reset demo data</span>
                        <RotateCcw className="h-3.5 w-3.5 shrink-0" strokeWidth={1.8} />
                      </motion.button>
                    )}
                  </AnimatePresence>
                </div>
              </motion.div>
            )}
          </AnimatePresence>,
          document.body
        )}
    </>
  );
}
