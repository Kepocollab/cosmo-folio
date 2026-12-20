import { useCallback, useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent } from "react";

export interface UnderlineTabOption<T extends string> {
  id: T;
  label: string;
  count?: number;
}

export interface SlidingUnderlineTabsProps<T extends string> {
  options: ReadonlyArray<UnderlineTabOption<T>>;
  value: T;
  onChange: (next: T) => void;
  ariaLabel: string;
  className?: string;
}

export function SlidingUnderlineTabs<T extends string>({
  options,
  value,
  onChange,
  ariaLabel,
  className = "",
}: SlidingUnderlineTabsProps<T>) {
  const listRef = useRef<HTMLDivElement | null>(null);
  const tabRefs = useRef<Map<T, HTMLButtonElement>>(new Map());
  const [box, setBox] = useState<{ left: number; width: number }>({ left: 0, width: 0 });
  const [animated, setAnimated] = useState(false);

  const measure = useCallback(() => {
    const active = tabRefs.current.get(value);
    if (!active) {
      setBox((prev) => (prev.width === 0 ? prev : { left: 0, width: 0 }));
      return;
    }
    const nextLeft = active.offsetLeft;
    const nextWidth = active.offsetWidth;
    setBox((prev) =>
      prev.left === nextLeft && prev.width === nextWidth
        ? prev
        : { left: nextLeft, width: nextWidth },
    );
  }, [value]);

  useLayoutEffect(() => {
    measure();
  }, [measure, options]);

  useEffect(() => {
    const raf = window.requestAnimationFrame(() => setAnimated(true));
    return () => window.cancelAnimationFrame(raf);
  }, []);

  useEffect(() => {
    let cancelled = false;
    const list = listRef.current;
    const active = tabRefs.current.get(value);
    const ro =
      typeof ResizeObserver !== "undefined"
        ? new ResizeObserver(() => {
            if (!cancelled) measure();
          })
        : null;
    if (ro && list) ro.observe(list);
    if (ro && active) ro.observe(active);

    if (typeof document !== "undefined" && document.fonts?.ready) {
      void document.fonts.ready.then(() => {
        if (!cancelled) measure();
      });
    }
    return () => {
      cancelled = true;
      ro?.disconnect();
    };
  }, [measure, value]);

  const handleKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const idx = options.findIndex((o) => o.id === value);
    let next = -1;
    if (e.key === "ArrowRight") next = (idx + 1) % options.length;
    else if (e.key === "ArrowLeft") next = (idx - 1 + options.length) % options.length;
    else if (e.key === "Home") next = 0;
    else if (e.key === "End") next = options.length - 1;
    if (next >= 0) {
      e.preventDefault();
      const target = options[next];
      onChange(target.id);
      tabRefs.current.get(target.id)?.focus();
    }
  };

  return (
    <div
      ref={listRef}
      role="tablist"
      aria-label={ariaLabel}
      onKeyDown={handleKeyDown}
      className={`relative flex items-center gap-4 border-b border-[var(--line)] ${className}`}
    >
      {options.map((opt) => {
        const isActive = value === opt.id;
        return (
          <button
            key={opt.id}
            ref={(el) => {
              if (el) tabRefs.current.set(opt.id, el);
              else tabRefs.current.delete(opt.id);
            }}
            type="button"
            role="tab"
            tabIndex={isActive ? 0 : -1}
            aria-selected={isActive}
            onClick={() => onChange(opt.id)}
            className={`relative inline-flex min-h-[30px] cursor-pointer items-center gap-1.5 pb-2 text-[13px] transition-colors focus:outline-none focus-visible:rounded-sm focus-visible:ring-2 focus-visible:ring-[var(--focus-ring-edge)] ${
              isActive
                ? "font-semibold text-[var(--fg)]"
                : "font-medium text-[var(--muted)] hover:text-[var(--fg)]"
            }`}
          >
            <span>{opt.label}</span>
            {opt.count !== undefined && (
              <span className="tabular-nums text-[11.5px] text-[var(--muted)]">{opt.count}</span>
            )}
          </button>
        );
      })}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute bottom-[-1px] left-0 h-[2px] w-[1px] origin-left bg-[var(--fg)] motion-reduce:transition-none"
        style={{
          transform: `translate3d(${box.left}px, 0, 0) scaleX(${box.width})`,
          opacity: box.width > 0 ? 1 : 0,
          transition: animated ? "transform 220ms var(--ease-out), opacity 160ms ease" : "none",
        }}
      />
    </div>
  );
}
