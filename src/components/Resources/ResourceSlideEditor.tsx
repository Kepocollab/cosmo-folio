import { ArrowDown, ArrowUp, Check, Plus, Trash2 } from "lucide-react";
import type { SlideDeckItem } from "../../types";

export interface ResourceSlideEditorProps {
  slides: SlideDeckItem[];
  activeIndex: number;
  onSelectIndex: (idx: number) => void;
  onChange: (nextSlides: SlideDeckItem[]) => boolean | void;
  onDone: () => void;
}

function makeSlideId(): string {
  return `slide-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

export function ResourceSlideEditor({
  slides,
  activeIndex,
  onSelectIndex,
  onChange,
  onDone,
}: ResourceSlideEditorProps) {
  const safeIndex = slides.length === 0 ? 0 : Math.min(activeIndex, slides.length - 1);
  const current = slides[safeIndex] ?? null;

  const updateCurrent = (patch: Partial<Omit<SlideDeckItem, "id">>) => {
    if (!current) return;
    if (onChange(slides.map((s, idx) => (idx === safeIndex ? { ...s, ...patch } : s))) === false) return;
  };

  const handleAddSlide = () => {
    const nextSlide: SlideDeckItem = {
      id: makeSlideId(),
      title: `Slide ${slides.length + 1}`,
      bullets: [""],
      footer: current?.footer ?? "",
    };
    const nextSlides = [...slides, nextSlide];
    if (onChange(nextSlides) === false) return;
    onSelectIndex(nextSlides.length - 1);
  };

  const handleDeleteSlide = () => {
    if (!current) return;
    const nextSlides = slides.filter((_s, idx) => idx !== safeIndex);
    if (onChange(nextSlides) === false) return;
    onSelectIndex(Math.max(0, Math.min(safeIndex, nextSlides.length - 1)));
  };

  const handleMove = (delta: -1 | 1) => {
    const target = safeIndex + delta;
    if (target < 0 || target >= slides.length) return;
    const nextSlides = [...slides];
    const [item] = nextSlides.splice(safeIndex, 1);
    nextSlides.splice(target, 0, item);
    if (onChange(nextSlides) === false) return;
    onSelectIndex(target);
  };

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 overflow-x-auto py-0.5">
          {slides.map((slide, idx) => {
            const active = idx === safeIndex;
            return (
              <button
                key={slide.id}
                type="button"
                onClick={() => onSelectIndex(idx)}
                aria-label={`Edit slide ${idx + 1}: ${slide.title}`}
                aria-current={active ? "true" : undefined}
                className={`js-press flex h-7 min-w-[28px] shrink-0 cursor-pointer items-center justify-center rounded-lg px-2 text-[12px] font-medium tabular-nums focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring-edge)] ${
                  active
                    ? "bg-[var(--fg)] text-[var(--surface)]"
                    : "border border-[var(--line)] bg-[var(--surface)] text-[var(--muted)] hover:border-[var(--line-strong)] hover:text-[var(--fg)]"
                }`}
              >
                {idx + 1}
              </button>
            );
          })}
          <button
            type="button"
            onClick={handleAddSlide}
            className="js-btn-subtle js-press inline-flex h-7 shrink-0 cursor-pointer items-center gap-1 rounded-lg px-2.5 text-[12px] font-medium focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring-edge)]"
          >
            <Plus className="h-3.5 w-3.5" strokeWidth={2} />
            <span>Add slide</span>
          </button>
        </div>

        <button
          type="button"
          onClick={onDone}
          className="js-btn-primary js-press inline-flex h-8 shrink-0 cursor-pointer items-center gap-1.5 rounded-full px-3.5 text-[12.5px] font-semibold focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring-edge)]"
        >
          <Check className="h-3.5 w-3.5" strokeWidth={2.2} />
          <span>Done</span>
        </button>
      </div>

      {!current ? (
        <div className="flex min-h-[240px] flex-col items-center justify-center gap-3 rounded-2xl border border-[var(--line)] bg-[var(--surface)] p-8 text-center">
          <p className="text-[14px] text-[var(--muted)]">No slides yet.</p>
          <button type="button" onClick={handleAddSlide} className="js-btn-subtle rounded-full px-4 py-1.5 text-[13px] font-medium">
            Add first slide
          </button>
        </div>
      ) : (
        <div className="space-y-4 rounded-2xl border border-[var(--line)] bg-[var(--surface)] p-5 shadow-[var(--shadow-card)] sm:p-7">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--line)] pb-3">
            <span className="tabular-nums text-[12.5px] font-semibold text-[var(--muted)]">
              Slide {safeIndex + 1} of {slides.length}
            </span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => handleMove(-1)}
                disabled={safeIndex === 0}
                aria-label="Move slide up"
                title="Move slide earlier"
                className="js-btn-ghost js-press flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg disabled:cursor-not-allowed disabled:opacity-40 focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring-edge)]"
              >
                <ArrowUp className="h-3.5 w-3.5" strokeWidth={1.9} />
              </button>
              <button
                type="button"
                onClick={() => handleMove(1)}
                disabled={safeIndex >= slides.length - 1}
                aria-label="Move slide down"
                title="Move slide later"
                className="js-btn-ghost js-press flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg disabled:cursor-not-allowed disabled:opacity-40 focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring-edge)]"
              >
                <ArrowDown className="h-3.5 w-3.5" strokeWidth={1.9} />
              </button>
              <button
                type="button"
                onClick={handleDeleteSlide}
                aria-label="Delete slide"
                title="Delete slide"
                className="js-btn-ghost js-press ml-1 flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg text-[var(--muted)] hover:text-[var(--danger)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring-edge)]"
              >
                <Trash2 className="h-3.5 w-3.5" strokeWidth={1.9} />
              </button>
            </div>
          </div>

          <label className="flex flex-col gap-1.5">
            <span className="text-[12px] font-medium text-[var(--muted)]">Title</span>
            <input
              type="text"
              value={current.title}
              onChange={(e) => updateCurrent({ title: e.target.value })}
              placeholder="Slide heading"
              className="js-field h-10 w-full rounded-xl px-3.5 text-[15px] font-semibold text-[var(--fg)] placeholder:text-[var(--muted)]"
            />
          </label>

          <label className="flex flex-col gap-1.5">
            <span className="text-[12px] font-medium text-[var(--muted)]">Bullets (one per line)</span>
            <textarea
              value={current.bullets.join("\n")}
              onChange={(e) => updateCurrent({ bullets: e.target.value.split("\n") })}
              rows={6}
              placeholder="Add talking points, one per line"
              className="js-field w-full resize-y rounded-xl px-3.5 py-2.5 text-[14px] leading-[1.6] text-[var(--fg)] placeholder:text-[var(--muted)]"
            />
          </label>

          <label className="flex flex-col gap-1.5">
            <span className="text-[12px] font-medium text-[var(--muted)]">Footer</span>
            <input
              type="text"
              value={current.footer ?? ""}
              onChange={(e) => updateCurrent({ footer: e.target.value })}
              placeholder="Optional footer caption"
              className="js-field h-9 w-full rounded-xl px-3.5 text-[13px] text-[var(--fg)] placeholder:text-[var(--muted)]"
            />
          </label>
        </div>
      )}
    </div>
  );
}
