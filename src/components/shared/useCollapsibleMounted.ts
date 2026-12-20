import { useEffect, useState } from "react";

/**
 * Keeps collapsible children mounted across close transitions so compositor-only
 * opacity and translate3d collapse exits glide symmetrically without 1-frame
 * snap-shut jumps, while keeping initially collapsed regions unmounted (zero
 * ghost DOM or Tab stops).
 */
export function useCollapsibleMounted(open: boolean, delayMs = 220): boolean {
  const [mounted, setMounted] = useState(open);

  useEffect(() => {
    if (open) {
      setMounted(true);
      return;
    }
    if (!mounted) return;
    const timer = window.setTimeout(() => setMounted(false), delayMs);
    return () => window.clearTimeout(timer);
  }, [open, mounted, delayMs]);

  return open || mounted;
}
