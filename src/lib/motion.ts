import type { Transition, Variants } from "motion/react";

/** Unified calm, damped, 100% interruptible Apple Editorial deceleration curve. */
export const EASE_OUT = [0.22, 0.61, 0.36, 1] as const;

const TWEEN_MODAL: Transition = {
  duration: 0.28,
  ease: EASE_OUT,
};

const TWEEN_SCRIM: Transition = {
  duration: 0.24,
  ease: EASE_OUT,
};

const TWEEN_POPOVER: Transition = {
  duration: 0.22,
  ease: EASE_OUT,
};

const TWEEN_PILL: Transition = {
  duration: 0.22,
  ease: EASE_OUT,
};

const REDUCED_TRANSITION: Transition = {
  duration: 0.15,
  ease: "easeOut",
};

/** Opacity-only reduced-motion variants (150ms ease). */
export const REDUCED_FADE: Variants = {
  initial: { opacity: 0 },
  animate: { opacity: 1, transition: REDUCED_TRANSITION },
  exit: { opacity: 0, transition: REDUCED_TRANSITION },
};

export const REDUCED_POPOVER: Variants = REDUCED_FADE;
export const REDUCED_BANNER: Variants = REDUCED_FADE;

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
    transition: { duration: 0.22, ease: EASE_OUT },
  },
};

export const SCRIM_VARIANTS: Variants = {
  initial: { opacity: 0 },
  animate: { opacity: 1, transition: TWEEN_SCRIM },
  exit: { opacity: 0, transition: { duration: 0.22, ease: EASE_OUT } },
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

export function prefersReducedMotion(): boolean {
  return (
    typeof window !== "undefined" &&
    Boolean(window.matchMedia?.("(prefers-reduced-motion: reduce)").matches)
  );
}

export function scrollBehavior(): ScrollBehavior {
  return prefersReducedMotion() ? "auto" : "smooth";
}
