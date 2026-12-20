import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { prefersReducedMotion } from "../../lib/motion";
import type { SlideDeckItem } from "../../types";
import { isSelectDropdownOpen } from "../shared/ModalShell";

export interface ResourceSlideViewerProps {
  slides: SlideDeckItem[];
  deckTitle?: string;
}

interface OutgoingSlide {
  slide: SlideDeckItem;
  index: number;
  dir: number;
  seq: number;
}

function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || target.isContentEditable;
}

function hasBlockingOverlay(): boolean {
  if (isSelectDropdownOpen()) return true;
  return Boolean(
    document.querySelector('.js-modal-scrim, .js-palette-scrim, [data-floating-overlay="true"]'),
  );
}

export function ResourceSlideViewer({ slides, deckTitle }: ResourceSlideViewerProps) {
  const [index, setIndex] = useState(0);
  const [direction, setDirection] = useState(0);
  const [outgoing, setOutgoing] = useState<OutgoingSlide | null>(null);
  const exitTimerRef = useRef<number | null>(null);
  const exitSeqRef = useRef(0);

  const total = slides.length;
  const safeIndex = total === 0 ? 0 : Math.min(index, total - 1);
  const current = slides[safeIndex] ?? null;

  useEffect(
    () => () => {
      if (exitTimerRef.current !== null) window.clearTimeout(exitTimerRef.current);
    },
    [],
  );

  const goTo = useCallback(
    (nextIdx: number) => {
      if (total === 0) return;
      const clamped = Math.max(0, Math.min(nextIdx, total - 1));
      if (clamped === safeIndex) return;
      const nextDir = clamped > safeIndex ? 1 : -1;
      if (!prefersReducedMotion() && current) {
        exitSeqRef.current += 1;
        setOutgoing({ slide: current, index: safeIndex, dir: nextDir, seq: exitSeqRef.current });
        if (exitTimerRef.current !== null) window.clearTimeout(exitTimerRef.current);
        exitTimerRef.current = window.setTimeout(() => {
          exitTimerRef.current = null;
          setOutgoing(null);
        }, 180);
      } else {
        setOutgoing(null);
      }
      setDirection(nextDir);
      setIndex(clamped);
    },
    [current, safeIndex, total],
  );

  useEffect(() => {
    if (total < 2) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented || isEditableTarget(e.target) || hasBlockingOverlay()) return;
      if (e.key === "ArrowRight") {
        e.preventDefault();
        goTo(safeIndex + 1);
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        goTo(safeIndex - 1);
      } else if (e.key === "Home") {
        e.preventDefault();
        goTo(0);
      } else if (e.key === "End") {
        e.preventDefault();
        goTo(total - 1);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [goTo, safeIndex, total]);

  if (!current) {
    return (
      <div className="mx-auto flex aspect-[16/9] w-full max-w-4xl items-center justify-center rounded-2xl border border-[var(--line)] bg-[var(--surface)] px-8 text-[15px] text-[var(--muted)]">
        No slides in this deck.
      </div>
    );
  }

  const shiftStyle =
    direction !== 0
      ? ({ "--tab-shift": direction > 0 ? "16px" : "-16px" } as CSSProperties)
      : undefined;

  const renderSlideBody = (slide: SlideDeckItem, slideIdx: number) => (
    <>
      <div className="flex items-center justify-between gap-4">
        <span className="tabular-nums text-[12px] font-semibold tracking-[0.04em] text-[var(--muted)]">
          {String(slideIdx + 1).padStart(2, "0")}
        </span>
        {deckTitle && (
          <span className="truncate text-[12.5px] text-[var(--muted)]">{deckTitle}</span>
        )}
      </div>

      <div className="my-auto flex flex-col gap-3.5 py-2 sm:gap-6 sm:py-4">
        <h2 className="font-display max-w-[24ch] text-[clamp(1.4rem,3.4vw,2.5rem)] font-semibold leading-[1.12] tracking-[-0.025em] text-[var(--fg)]">
          {slide.title}
        </h2>
        {slide.bullets.length > 0 && (
          <ul className="max-w-[54ch] space-y-2.5 sm:space-y-3">
            {slide.bullets.map((bullet, idx) => (
              <li
                key={idx}
                className="flex items-baseline gap-3 text-[clamp(0.9rem,1.55vw,1.16rem)] leading-[1.52] text-[var(--fg)]/85"
              >
                <span
                  aria-hidden="true"
                  className="inline-block h-px w-3 shrink-0 -translate-y-[0.22em] bg-[var(--line-strong)]"
                />
                <span>{bullet}</span>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="flex items-center justify-between gap-4 border-t border-[var(--line)] pt-3.5 text-[12px] text-[var(--muted)]">
        <span className="truncate">{slide.footer ?? ""}</span>
        <span className="shrink-0 tabular-nums font-medium text-[var(--muted)]">
          {slideIdx + 1} / {total}
        </span>
      </div>
    </>
  );

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-5">
      <div className="relative min-h-[320px] w-full overflow-hidden rounded-2xl border border-[var(--line)] bg-[var(--surface)] shadow-[var(--shadow-card)] sm:aspect-[16/9]">
        <div aria-hidden="true" className="absolute inset-x-0 top-0 z-[2] h-[2px] bg-[var(--line)]/60">
          <div
            className="js-bar-fill h-full w-full bg-[var(--fg)]"
            style={{ transform: `scaleX(${(safeIndex + 1) / total})` }}
          />
        </div>
        {outgoing && (
          <div
            key={`out-${outgoing.seq}`}
            aria-hidden="true"
            style={
              {
                "--view-exit-shift": outgoing.dir > 0 ? "-16px" : "16px",
                animationDuration: "180ms",
              } as CSSProperties
            }
            className="js-view-glide-out pointer-events-none absolute inset-0 z-[1] flex h-full w-full flex-col justify-between p-5 sm:p-10 md:p-14"
          >
            {renderSlideBody(outgoing.slide, outgoing.index)}
          </div>
        )}
        <div
          key={current.id}
          style={shiftStyle}
          className={`${direction !== 0 ? "js-tab-glide " : ""}relative z-0 flex h-full min-h-[320px] w-full flex-col justify-between p-5 sm:min-h-0 sm:p-10 md:p-14`}
        >
          {renderSlideBody(current, safeIndex)}
        </div>
      </div>

      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => goTo(safeIndex - 1)}
            disabled={safeIndex === 0}
            aria-label="Previous slide"
            className="js-btn-subtle js-press flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg disabled:cursor-not-allowed disabled:opacity-40 focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring-edge)]"
          >
            <ChevronLeft className="h-4 w-4" strokeWidth={1.9} />
          </button>
          <button
            type="button"
            onClick={() => goTo(safeIndex + 1)}
            disabled={safeIndex >= total - 1}
            aria-label="Next slide"
            className="js-btn-subtle js-press flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg disabled:cursor-not-allowed disabled:opacity-40 focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring-edge)]"
          >
            <ChevronRight className="h-4 w-4" strokeWidth={1.9} />
          </button>
        </div>

        <nav aria-label="Slide index" className="flex max-w-full items-center gap-1.5 overflow-x-auto overscroll-x-contain py-0.5">
          {slides.map((slide, idx) => {
            const active = idx === safeIndex;
            return (
              <button
                key={slide.id}
                type="button"
                onClick={() => goTo(idx)}
                aria-label={`Slide ${idx + 1}: ${slide.title}`}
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
        </nav>

        <span className="shrink-0 tabular-nums text-[12.5px] font-medium text-[var(--muted)]">
          {safeIndex + 1} / {total}
        </span>
      </div>
    </div>
  );
}
