import { AnimatePresence, motion, useReducedMotion, type Variants } from "motion/react";
import { AlertCircle, Check, X } from "lucide-react";
import { BANNER_VARIANTS } from "../../lib/motion";
import type { ToastItem } from "../../types";

export interface ToastBannerProps {
  toast: ToastItem | null;
  onDismiss: () => void;
  onPause?: () => void;
  onResume?: () => void;
}

const REDUCED_BANNER: Variants = {
  initial: { opacity: 0 },
  animate: { opacity: 1, transition: { duration: 0.12 } },
  exit: { opacity: 0, transition: { duration: 0.1 } },
};

const TONE_TEXT_CLASS: Record<NonNullable<ToastItem["tone"]>, string> = {
  neutral: "text-[var(--fg)]",
  accent: "text-[var(--accent)]",
  danger: "text-[var(--danger)]",
};

export function ToastBanner({ toast, onDismiss, onPause, onResume }: ToastBannerProps) {
  const reduced = useReducedMotion();

  const handleAction = () => {
    if (!toast?.action) return;
    const action = toast.action;
    onDismiss();
    action.onClick();
  };

  return (
    <div
      role="status"
      aria-live="polite"
      aria-atomic="true"
      className="no-print pointer-events-none fixed inset-x-0 bottom-5 z-[160] grid place-items-center px-4"
    >
      <AnimatePresence>
        {toast && (
          <motion.div
            key={toast.id}
            variants={reduced ? REDUCED_BANNER : BANNER_VARIANTS}
            initial="initial"
            animate="animate"
            exit="exit"
            onMouseEnter={onPause}
            onMouseLeave={onResume}
            onFocusCapture={onPause}
            onBlurCapture={(e) => {
              if (!e.currentTarget.contains(e.relatedTarget as Node | null)) onResume?.();
            }}
            className="js-glass-frosted pointer-events-auto [grid-area:1/1] flex max-w-[min(92vw,440px)] items-center gap-2 py-1.5 pl-3.5 pr-1.5 text-[13px] font-medium text-[var(--fg)]"
          >
            {toast.tone === "accent" && (
              <Check className="h-3.5 w-3.5 shrink-0 text-[var(--accent)]" strokeWidth={2.2} aria-hidden="true" />
            )}
            {toast.tone === "danger" && (
              <AlertCircle className="h-3.5 w-3.5 shrink-0 text-[var(--danger)]" strokeWidth={2} aria-hidden="true" />
            )}
            <span className={`min-w-0 truncate ${TONE_TEXT_CLASS[toast.tone ?? "neutral"]}`}>
              {toast.message}
            </span>
            {toast.action && (
              <button
                type="button"
                onClick={handleAction}
                className="js-press inline-flex h-7 shrink-0 items-center rounded-full px-2.5 text-[12.5px] font-semibold text-[var(--accent)] transition-colors hover:bg-[var(--accent-tint)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring-edge)]"
              >
                {toast.action.label}
              </button>
            )}
            <button
              type="button"
              onClick={onDismiss}
              aria-label="Dismiss notification"
              className="js-btn-ghost js-press flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[var(--muted)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring-edge)]"
            >
              <X className="h-3.5 w-3.5" strokeWidth={2} />
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
