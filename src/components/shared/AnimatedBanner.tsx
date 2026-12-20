import type { ReactNode } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { BANNER_VARIANTS, PILL_VARIANTS, REDUCED_BANNER } from "../../lib/motion";

export interface AnimatedBannerProps {
  show: boolean;
  bannerKey: string;
  role?: "alert" | "status";
  variant?: "banner" | "pill";
  className?: string;
  children: ReactNode;
}

/**
 * Calm GPU-only enter/exit wrapper for inline notices, status strips, and feedback banners.
 * Uses `BANNER_VARIANTS` / `PILL_VARIANTS` from `src/lib/motion.ts` with brisk exits
 * and shared `REDUCED_BANNER` opacity-only motion under `prefers-reduced-motion`.
 */
export function AnimatedBanner({
  show,
  bannerKey,
  role,
  variant = "banner",
  className = "",
  children,
}: AnimatedBannerProps) {
  const reduced = useReducedMotion();
  const variants = reduced ? REDUCED_BANNER : variant === "pill" ? PILL_VARIANTS : BANNER_VARIANTS;

  return (
    <AnimatePresence initial={false}>
      {show && (
        <motion.div
          key={bannerKey}
          role={role}
          variants={variants}
          initial="initial"
          animate="animate"
          exit="exit"
          className={className || undefined}
        >
          {children}
        </motion.div>
      )}
    </AnimatePresence>
  );
}
