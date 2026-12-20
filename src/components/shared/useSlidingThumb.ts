import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { prefersReducedMotion } from "../../lib/motion";

export interface UseSlidingThumbOptions<T extends string> {
  value: T | null;
  options: ReadonlyArray<{ id: T; label: string; count?: number }>;
  variant: "pill" | "bar";
}

/**
 * Composite-only GPU sliding thumb measurement (`clip-path: inset(...) round 9999px`).
 * Zero layout-property transitions (`width`/`left`), full scroll-width safe on `bar` variant,
 * and rAF-coalesced `ResizeObserver` + font-load re-measurement.
 */
export function useSlidingThumb<T extends string>({
  value,
  options,
  variant,
}: UseSlidingThumbOptions<T>) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const trackRef = useRef<HTMLDivElement | null>(null);
  const pillRef = useRef<HTMLSpanElement | null>(null);
  const btnRefs = useRef<Map<T, HTMLButtonElement>>(new Map());
  const prevBoxRef = useRef<{ left: number; right: number } | null>(null);
  const lastValueRef = useRef<T | null>(value);
  const readyRef = useRef(false);
  const [overflowMask, setOverflowMask] = useState<{ left: boolean; right: boolean }>({
    left: false,
    right: false,
  });

  const syncOverflow = useCallback(() => {
    const container = containerRef.current;
    if (!container || variant !== "bar") return;
    const left = container.scrollLeft > 4;
    const right = container.scrollLeft + container.clientWidth < container.scrollWidth - 4;
    setOverflowMask((prev) =>
      prev.left === left && prev.right === right ? prev : { left, right },
    );
  }, [variant]);

  const measure = useCallback(() => {
    const track = trackRef.current ?? containerRef.current;
    const pill = pillRef.current;
    if (!track || !pill || value === null) {
      if (pill) pill.style.opacity = "0";
      prevBoxRef.current = null;
      lastValueRef.current = value;
      syncOverflow();
      return;
    }

    const btn = btnRefs.current.get(value);
    if (!btn || btn.offsetWidth === 0) {
      pill.style.opacity = "0";
      prevBoxRef.current = null;
      syncOverflow();
      return;
    }

    const trackWidth = pill.offsetWidth || track.clientWidth;
    const nextLeft = Math.max(0, btn.offsetLeft);
    const nextWidth = btn.offsetWidth;
    const rightInset = Math.max(0, trackWidth - (nextLeft + nextWidth));
    const clip = `inset(0px ${rightInset}px 0px ${nextLeft}px round 9999px)`;

    const prev = prevBoxRef.current;
    const valueChanged = lastValueRef.current !== value;
    const reduced = prefersReducedMotion();
    const boxChanged = !prev || prev.left !== nextLeft || prev.right !== rightInset;

    if (valueChanged && prev && readyRef.current && !reduced && boxChanged) {
      pill.classList.add("js-sliding-pill-animated");
      pill.style.clipPath = clip;
      pill.style.opacity = "1";
    } else if (boxChanged || pill.style.opacity !== "1") {
      pill.classList.remove("js-sliding-pill-animated");
      pill.style.clipPath = clip;
      pill.style.opacity = "1";
    }

    prevBoxRef.current = { left: nextLeft, right: rightInset };
    lastValueRef.current = value;
    syncOverflow();
  }, [value, syncOverflow]);

  const measureRef = useRef(measure);
  measureRef.current = measure;

  useLayoutEffect(() => {
    measure();
  }, [measure, options]);

  useEffect(() => {
    let alive = true;
    const raf = requestAnimationFrame(() => {
      if (!alive) return;
      readyRef.current = true;
      measureRef.current();
    });
    if (document.fonts?.ready) {
      void document.fonts.ready.then(() => {
        if (alive) measureRef.current();
      });
    }
    return () => {
      alive = false;
      cancelAnimationFrame(raf);
    };
  }, []);

  useEffect(() => {
    const container = containerRef.current;
    const track = trackRef.current;
    if ((!container && !track) || typeof ResizeObserver === "undefined") return;
    let rafId = 0;
    const scheduleMeasure = () => {
      if (rafId !== 0) cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(() => {
        rafId = 0;
        measureRef.current();
      });
    };
    const ro = new ResizeObserver(scheduleMeasure);
    if (container) ro.observe(container);
    if (track && track !== container) ro.observe(track);
    return () => {
      if (rafId !== 0) cancelAnimationFrame(rafId);
      ro.disconnect();
    };
  }, [variant]);

  return { containerRef, trackRef, pillRef, btnRefs, overflowMask, syncOverflow };
}
