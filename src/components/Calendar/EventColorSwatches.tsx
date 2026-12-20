import { useRef, type KeyboardEvent } from "react";
import { Check } from "lucide-react";
import type { CalendarColor } from "../../types/calendar";

interface SwatchOption {
  value: CalendarColor;
  label: string;
  bgCls: string;
  checkCls: string;
}

const SWATCHES: ReadonlyArray<SwatchOption> = [
  { value: "ink", label: "Ink", bgCls: "bg-[var(--fg)]", checkCls: "text-[var(--surface)]" },
  { value: "blue", label: "Blue", bgCls: "bg-[var(--accent)]", checkCls: "text-[var(--accent-fg)]" },
  { value: "green", label: "Green", bgCls: "bg-[var(--ok)]", checkCls: "text-[var(--accent-fg)]" },
  { value: "amber", label: "Amber", bgCls: "bg-[var(--warn)]", checkCls: "text-[var(--accent-fg)]" },
  { value: "red", label: "Red", bgCls: "bg-[var(--danger)]", checkCls: "text-[var(--accent-fg)]" },
  { value: "violet", label: "Violet", bgCls: "bg-[var(--violet)]", checkCls: "text-[var(--accent-fg)]" },
];

export interface EventColorSwatchesProps {
  value: CalendarColor;
  onChange: (next: CalendarColor) => void;
  ariaLabel?: string;
}

export function EventColorSwatches({
  value,
  onChange,
  ariaLabel = "Color",
}: EventColorSwatchesProps) {
  const btnRefs = useRef<Map<CalendarColor, HTMLButtonElement>>(new Map());
  const activeOption = SWATCHES.find((s) => s.value === value) ?? SWATCHES[1];

  const handleKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const idx = SWATCHES.findIndex((s) => s.value === value);
    let next = -1;
    if (e.key === "ArrowRight" || e.key === "ArrowDown") {
      next = (idx + 1) % SWATCHES.length;
    } else if (e.key === "ArrowLeft" || e.key === "ArrowUp") {
      next = (idx - 1 + SWATCHES.length) % SWATCHES.length;
    } else if (e.key === "Home") {
      next = 0;
    } else if (e.key === "End") {
      next = SWATCHES.length - 1;
    }
    if (next >= 0) {
      e.preventDefault();
      const target = SWATCHES[next];
      onChange(target.value);
      btnRefs.current.get(target.value)?.focus();
    }
  };

  return (
    <div>
      <div className="mb-1.5 flex items-center justify-between">
        <span className="text-[12px] font-medium text-[var(--muted)]">{ariaLabel}</span>
        <span className="text-[11.5px] font-medium text-[var(--muted)]">{activeOption.label}</span>
      </div>
      <div
        role="radiogroup"
        aria-label={ariaLabel}
        onKeyDown={handleKeyDown}
        className="flex flex-wrap items-center gap-2.5 py-0.5"
      >
        {SWATCHES.map((opt) => {
          const selected = value === opt.value;
          return (
            <button
              key={opt.value}
              ref={(el) => {
                if (el) btnRefs.current.set(opt.value, el);
                else btnRefs.current.delete(opt.value);
              }}
              type="button"
              role="radio"
              aria-checked={selected}
              aria-label={opt.label}
              title={opt.label}
              tabIndex={selected ? 0 : -1}
              onClick={() => onChange(opt.value)}
              className={`js-press relative inline-flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-full transition-transform duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring-edge)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--surface)] ${opt.bgCls} ${
                selected ? "ring-2 ring-[var(--fg)] ring-offset-2 ring-offset-[var(--surface)]" : ""
              }`}
            >
              <Check
                strokeWidth={2.75}
                className={`h-3.5 w-3.5 transition-[transform,opacity] duration-150 ease-[var(--ease-out)] motion-reduce:transition-none ${opt.checkCls} ${
                  selected ? "scale-100 opacity-100" : "scale-75 opacity-0"
                }`}
              />
            </button>
          );
        })}
      </div>
    </div>
  );
}
