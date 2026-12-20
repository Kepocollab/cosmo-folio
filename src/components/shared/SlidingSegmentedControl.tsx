import type { KeyboardEvent } from "react";
import { useSlidingThumb } from "./useSlidingThumb";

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
 * Composite-only GPU sliding ink-pill segmented control (`clip-path: inset(...) round 9999px`).
 * Supports full keyboard navigation (`ArrowLeft`/`ArrowRight`/`Home`/`End`),
 * rAF-coalesced `ResizeObserver` tracking, `tabular-nums` counts, and neutral focus rings.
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
  const { containerRef, trackRef, pillRef, btnRefs, overflowMask, syncOverflow } = useSlidingThumb({
    value,
    options,
    variant,
  });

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
        className={`js-sliding-pill pointer-events-none absolute inset-x-0 ${pillInset} bg-[var(--fg)]`}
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
            className={`relative z-10 inline-flex min-h-[24px] shrink-0 cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-full font-medium transition-colors duration-[220ms] ease-[var(--ease-out)] delay-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--focus-ring-edge)] ${defaultBtnPadding} ${
              isActive
                ? "text-[var(--surface)]"
                : "text-[var(--fg)] hover:text-[var(--fg)]/80"
            }${buttonClassName ? ` ${buttonClassName}` : ""}`}
          >
            <span>{opt.label}</span>
            {opt.count !== undefined && (
              <span
                className={`tabular-nums text-[12px] transition-colors duration-[220ms] ease-[var(--ease-out)] delay-0 ${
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
          className="flex min-w-0 max-w-full flex-1 select-none overflow-x-auto overflow-y-hidden overscroll-x-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        >
          <div
            ref={trackRef}
            role="none"
            className={`relative inline-flex min-w-full shrink-0 items-center gap-0.5 ${
              isCompact ? "px-[2px] py-[1px]" : "p-[3px]"
            }`}
          >
            {trackContent}
          </div>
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
