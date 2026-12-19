import type { Transition, Variants } from "motion/react";

/** Unified calm, damped, 100% interruptible Apple Editorial deceleration curve. */
export const EASE_OUT = [0.22, 0.61, 0.36, 1] as const;

/** Smooth S-curve suited for conversational bubbles and calm inline reveals. */
export const CHAT_EASE = [0.25, 0.1, 0.25, 1] as const;

export const TWEEN_SHEET: Transition = {
  duration: 0.44,
  ease: EASE_OUT,
};

export const TWEEN_MODAL: Transition = {
  duration: 0.28,
  ease: EASE_OUT,
};

export const TWEEN_SCRIM: Transition = {
  duration: 0.24,
  ease: EASE_OUT,
};

export const TWEEN_POPOVER: Transition = {
  duration: 0.22,
  ease: EASE_OUT,
};

export const TWEEN_DRAWER_EXIT: Transition = {
  duration: 0.26,
  ease: EASE_OUT,
};

export const TWEEN_PILL: Transition = {
  duration: 0.22,
  ease: EASE_OUT,
};

const TWEEN_TAP: Transition = {
  duration: 0.16,
  ease: EASE_OUT,
};

/** Damped tactile press target for interactive motion buttons (160ms, zero bounce). */
export const TAP_SPRING: {
  readonly scale: number;
  readonly transition: Transition;
} = {
  scale: 0.96,
  transition: TWEEN_TAP,
};

export const POPOVER_VARIANTS: Variants = {
  initial: { opacity: 0, scale: 0.96, y: -4 },
  animate: {
    opacity: 1,
    scale: 1,
    y: 0,
    transition: TWEEN_POPOVER,
  },
  exit: {
    opacity: 0,
    scale: 0.97,
    y: -3,
    transition: { duration: 0.18, ease: EASE_OUT },
  },
};

export const DIALOG_VARIANTS: Variants = {
  initial: { opacity: 0, scale: 0.965, y: 8 },
  animate: {
    opacity: 1,
    scale: 1,
    y: 0,
    transition: TWEEN_MODAL,
  },
  exit: {
    opacity: 0,
    scale: 0.975,
    y: 6,
    transition: { duration: 0.24, ease: EASE_OUT },
  },
};

export const SCRIM_VARIANTS: Variants = {
  initial: { opacity: 0 },
  animate: { opacity: 1, transition: TWEEN_SCRIM },
  exit: { opacity: 0, transition: { duration: 0.24, ease: EASE_OUT } },
};

export const BANNER_VARIANTS: Variants = {
  initial: { opacity: 0, y: 12, scale: 0.97 },
  animate: {
    opacity: 1,
    y: 0,
    scale: 1,
    transition: { duration: 0.32, ease: EASE_OUT },
  },
  exit: {
    opacity: 0,
    y: 8,
    scale: 0.98,
    transition: { duration: 0.18, ease: EASE_OUT },
  },
};

export const PILL_VARIANTS: Variants = {
  initial: { opacity: 0, scale: 0.94 },
  animate: {
    opacity: 1,
    scale: 1,
    transition: TWEEN_PILL,
  },
  exit: {
    opacity: 0,
    scale: 0.94,
    transition: { duration: 0.14, ease: EASE_OUT },
  },
};

export const CARD_VARIANTS: Variants = {
  initial: { opacity: 0, y: 8, scale: 0.988 },
  animate: {
    opacity: 1,
    y: 0,
    scale: 1,
    transition: { duration: 0.3, ease: EASE_OUT },
  },
  exit: {
    opacity: 0,
    y: -4,
    scale: 0.988,
    transition: { duration: 0.18, ease: EASE_OUT },
  },
};

export const PANEL_VARIANTS: Variants = {
  initial: { opacity: 0, x: 18 },
  animate: {
    opacity: 1,
    x: 0,
    transition: TWEEN_SHEET,
  },
  exit: {
    opacity: 0,
    x: 14,
    transition: TWEEN_DRAWER_EXIT,
  },
};

export const STAGGER_CONTAINER: Variants = {
  initial: { opacity: 1 },
  animate: {
    opacity: 1,
    transition: {
      staggerChildren: 0.036,
      delayChildren: 0.02,
    },
  },
  exit: {
    opacity: 0,
    transition: { duration: 0.16, ease: EASE_OUT },
  },
};

export const STAGGER_ITEM: Variants = {
  initial: { opacity: 0, y: 8 },
  animate: {
    opacity: 1,
    y: 0,
    transition: { duration: 0.28, ease: EASE_OUT },
  },
  exit: {
    opacity: 0,
    y: -4,
    transition: { duration: 0.16, ease: EASE_OUT },
  },
};

/** Capped stagger delay in seconds (max 0.045s per step, capped at maxItems). */
export function staggerDelay(
  index: number,
  stepSec = 0.036,
  maxItems = 7,
): number {
  const safeIndex = Math.min(Math.max(0, Math.floor(index)), maxItems);
  const clampedStep = Math.min(Math.max(0, stepSec), 0.045);
  return Number((safeIndex * clampedStep).toFixed(4));
}

export function prefersReducedMotion(): boolean {
  return (
    typeof window !== "undefined" &&
    Boolean(window.matchMedia?.("(prefers-reduced-motion: reduce)").matches)
  );
}

export function scrollBehavior(): ScrollBehavior {
  return prefersReducedMotion() ? "auto" : "smooth";
}
