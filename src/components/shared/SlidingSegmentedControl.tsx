import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import type { KeyboardEvent } from "react";
import { prefersReducedMotion } from "../../lib/motion";

export interface SegmentedOption<T extends string> {
  id: T;
  label: string;
  count?: number;
}

export interface SlidingSegmentedControlProps<T extends string> {
  options: ReadonlyArray<SegmentedOption<T>>;
  value: T | null;
  onChange: (id: T) => void;
  variant?: "pill" | "bar";
  ariaLabel?: string;
  className?: string;
  buttonClassName?: string;
}

/**
 * Smooth sliding ink-pill segmented control (`transform` + `width` CSS transition).
 * Supports full keyboard navigation (`ArrowLeft`/`ArrowRight`/`Home`/`End`),
 * single-container rAF-coalesced `ResizeObserver` tracking, `tabular-nums` counts, and neutral focus rings.
 */
export function SlidingSegmentedControl<T extends string>({
  options,
  value,
  onChange,
  variant = "pill",
  ariaLabel,
  className = "",
  buttonClassName = "",
}: SlidingSegmentedControlProps<T>) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const pillRef = useRef<HTMLSpanElement | null>(null);
  const btnRefs = useRef<Map<T, HTMLButtonElement>>(new Map());
  const prevBoxRef = useRef<{ left: number; width: number } | null>(null);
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
    const container = containerRef.current;
    const pill = pillRef.current;
    if (!container || !pill || value === null) {
      if (pill) pill.style.opacity = "0";
      prevBoxRef.current = null;
      lastValueRef.current = value;
      return;
    }

    const btn = btnRefs.current.get(value);
    if (!btn || btn.offsetWidth === 0) {
      pill.style.opacity = "0";
      prevBoxRef.current = null;
      return;
    }

    const nextLeft = Math.max(0, btn.offsetLeft);
    const nextWidth = btn.offsetWidth;
    const prev = prevBoxRef.current;
    const valueChanged = lastValueRef.current !== value;
    const reduced = prefersReducedMotion();
    const boxChanged = !prev || prev.left !== nextLeft || prev.width !== nextWidth;

    if (valueChanged && prev && readyRef.current && !reduced && boxChanged) {
      pill.classList.add("js-sliding-pill-animated");
      pill.style.width = `${nextWidth}px`;
      pill.style.transform = `translate3d(${nextLeft}px, 0, 0)`;
      pill.style.opacity = "1";
    } else if (boxChanged || pill.style.opacity !== "1") {
      pill.classList.remove("js-sliding-pill-animated");
      pill.style.width = `${nextWidth}px`;
      pill.style.transform = `translate3d(${nextLeft}px, 0, 0)`;
      pill.style.opacity = "1";
    }

    prevBoxRef.current = { left: nextLeft, width: nextWidth };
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
    if (!container || typeof ResizeObserver === "undefined") return;
    let rafId = 0;
    const scheduleMeasure = () => {
      if (rafId !== 0) cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(() => {
        rafId = 0;
        measureRef.current();
      });
    };
    const ro = new ResizeObserver(scheduleMeasure);
    ro.observe(container);
    return () => {
      if (rafId !== 0) cancelAnimationFrame(rafId);
      ro.disconnect();
    };
  }, [variant]);

  const handleKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (options.length < 2) return;
    const currentIdx = options.findIndex((opt) => opt.id === value);
    let nextIdx = -1;

    if (e.key === "ArrowRight") {
      nextIdx = currentIdx < 0 ? 0 : (currentIdx + 1) % options.length;
    } else if (e.key === "ArrowLeft") {
      nextIdx = currentIdx < 0 ? options.length - 1 : (currentIdx - 1 + options.length) % options.length;
    } else if (e.key === "Home") {
      nextIdx = 0;
    } else if (e.key === "End") {
      nextIdx = options.length - 1;
    }

    if (nextIdx >= 0) {
      e.preventDefault();
      const nextOpt = options[nextIdx];
      onChange(nextOpt.id);
      const nextBtn = btnRefs.current.get(nextOpt.id);
      nextBtn?.focus();
      nextBtn?.scrollIntoView?.({ inline: "nearest", block: "nearest" });
    }
  };

  const maskGradient =
    variant === "bar" && (overflowMask.left || overflowMask.right)
      ? `linear-gradient(to right, ${overflowMask.left ? "transparent 0, black 20px" : "black 0"}, ${
          overflowMask.right ? "black calc(100% - 20px), transparent 100%" : "black 100%"
        })`
      : undefined;

  const defaultBtnPadding = [
    /\bpx-/.test(buttonClassName) ? "" : "px-3.5",
    /\bpy-/.test(buttonClassName) ? "" : "py-1.5",
    /\btext-/.test(buttonClassName) ? "" : "text-[14px]",
  ]
    .filter(Boolean)
    .join(" ");

  const hasActiveMatch = value !== null && options.some((opt) => opt.id === value);
  const isCompact = /\bh-7\b/.test(className);
  const pillInset = isCompact ? "top-[2px] bottom-[2px]" : "top-[3px] bottom-[3px]";

  const trackContent = (
    <>
      <span
        ref={pillRef}
        aria-hidden="true"
        className={`js-sliding-pill pointer-events-none absolute ${pillInset} left-0 rounded-full bg-[var(--fg)]`}
        style={{ opacity: 0 }}
      />
      {options.map((opt, idx) => {
        const isActive = value === opt.id;
        return (
          <button
            key={opt.id}
            ref={(el) => {
              if (el) btnRefs.current.set(opt.id, el);
              else btnRefs.current.delete(opt.id);
            }}
            type="button"
            role="tab"
            tabIndex={isActive || (!hasActiveMatch && idx === 0) ? 0 : -1}
            aria-selected={isActive}
            onMouseDown={(e) => {
              const active = document.activeElement;
              if (active instanceof HTMLElement && !containerRef.current?.contains(active)) {
                active.blur();
              }
              e.preventDefault();
            }}
            onClick={() => onChange(opt.id)}
            className={`relative z-10 inline-flex min-h-[24px] shrink-0 cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-full font-medium transition-colors duration-200 delay-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--focus-ring-edge)] ${defaultBtnPadding} ${
              isActive
                ? "text-[var(--surface)]"
                : "text-[var(--fg)] hover:text-[var(--fg)]/80"
            }${buttonClassName ? ` ${buttonClassName}` : ""}`}
          >
            <span>{opt.label}</span>
            {opt.count !== undefined && (
              <span
                className={`tabular-nums text-[12px] transition-colors duration-200 delay-0 ${
                  isActive ? "text-[var(--surface)]/80" : "text-[var(--muted)]"
                }`}
              >
                {opt.count}
              </span>
            )}
          </button>
        );
      })}
    </>
  );

  if (variant === "bar") {
    return (
      <div
        className={`inline-flex max-w-full items-stretch overflow-hidden rounded-full border border-[var(--line)] bg-[var(--surface-alt)]${
          className ? ` ${className}` : ""
        }`}
      >
        <div
          ref={containerRef}
          role="tablist"
          aria-label={ariaLabel}
          data-segmented-control="true"
          onScroll={syncOverflow}
          onKeyDown={handleKeyDown}
          style={maskGradient ? { maskImage: maskGradient, WebkitMaskImage: maskGradient } : undefined}
          className={`relative inline-flex min-w-0 max-w-full select-none items-center gap-0.5 overflow-x-auto overflow-y-hidden overscroll-x-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden ${
            isCompact ? "px-[2px] py-[1px]" : "p-[3px]"
          }`}
        >
          {trackContent}
        </div>
      </div>
    );
  }

  return (
    <div
      ref={containerRef}
      role="tablist"
      aria-label={ariaLabel}
      data-segmented-control="true"
      onKeyDown={handleKeyDown}
      className={`js-segmented relative${className ? ` ${className}` : ""}`}
    >
      {trackContent}
    </div>
  );
}
