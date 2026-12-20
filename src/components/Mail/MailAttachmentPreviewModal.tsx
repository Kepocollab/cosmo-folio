import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { ArrowUpRight, Check, ChevronLeft, ChevronRight, FolderPlus, Image as ImageIcon } from "lucide-react";
import { themeAwareSvgUrl, useIsDarkTheme } from "../../lib/themedSvg";
import type { MailAttachment } from "../../types";
import { AnimatedTabPanel } from "../shared/AnimatedTabPanel";
import { ModalShell } from "../shared/ModalShell";
import { renderInline } from "../Resources/markdownHelpers";
import { isPdfMastheadLine } from "../Resources/resourceHelpers";
import { MAIL_SAVED_PILL_CLASS } from "./MailSuggestedEventCard";

function renderPreviewBlocks(text: string, isPdf = false): ReactNode[] {
  const blocks: ReactNode[] = [];
  let bullets: string[] = [];
  const flushBullets = (key: string) => {
    if (bullets.length === 0) return;
    blocks.push(
      <ul key={key} className="list-disc space-y-1 pl-5 text-[14.5px] text-[var(--fg)]/90">
        {bullets.map((item, i) => <li key={i}>{renderInline(item, `${key}-${i}`)}</li>)}
      </ul>,
    );
    bullets = [];
  };
  const lines = text.split("\n");
  let startIdx = 0;
  const firstNonEmpty = lines.findIndex((line) => line.trim().length > 0);
  if (isPdf && firstNonEmpty >= 0 && isPdfMastheadLine(lines[firstNonEmpty])) {
    blocks.push(
      <div key="pdf-masthead" className="mb-1 border-b-[1.5px] border-[var(--rule-ink)] pb-2">
        <p className="text-[12px] font-semibold tracking-[0.06em] uppercase text-[var(--muted)]">
          {lines[firstNonEmpty].trim()}
        </p>
      </div>,
    );
    startIdx = firstNonEmpty + 1;
  }
  lines.slice(startIdx).forEach((line, idx) => {
    const trimmed = line.trim();
    if (trimmed.startsWith("- ")) {
      bullets.push(trimmed.slice(2));
      return;
    }
    flushBullets(`ul-${idx}`);
    if (!trimmed) {
      blocks.push(<div key={`sp-${idx}`} className="h-1.5" />);
    } else if (trimmed.startsWith("#")) {
      blocks.push(
        <h3 key={`h-${idx}`} className="font-display text-[17px] font-semibold tracking-[-0.015em] text-[var(--fg)]">
          {renderInline(trimmed.replace(/^#+\s*/, ""), `h-${idx}`)}
        </h3>,
      );
    } else {
      blocks.push(
        <p key={`p-${idx}`} className="text-[14.5px] text-[var(--fg)]/90">
          {renderInline(trimmed, `p-${idx}`)}
        </p>,
      );
    }
  });
  flushBullets("ul-end");
  return blocks;
}

const KIND_LABELS: Record<MailAttachment["resourceKind"], string> = {
  pdf: "PDF document",
  slides: "Slide deck",
  spreadsheet: "Spreadsheet",
  image: "Image",
  note: "Markdown note",
};

export interface MailAttachmentPreviewModalProps {
  attachment: MailAttachment | null;
  savedResourceId: string | null;
  onClose: () => void;
  onSaveToResources: (att: MailAttachment) => void;
  onOpenResource: (resourceId: string) => void;
}

export function MailAttachmentPreviewModal({
  attachment,
  savedResourceId,
  onClose,
  onSaveToResources,
  onOpenResource,
}: MailAttachmentPreviewModalProps) {
  const lastAttRef = useRef<MailAttachment | null>(attachment);
  if (attachment) lastAttRef.current = attachment;
  const displayAtt = attachment ?? lastAttRef.current;

  const [slideIndex, setSlideIndex] = useState(0);
  const [slideDir, setSlideDir] = useState(0);
  const [failedImageUrl, setFailedImageUrl] = useState<string | null>(null);
  const isDark = useIsDarkTheme();

  useEffect(() => {
    setSlideIndex(0);
    setSlideDir(0);
  }, [attachment?.id]);

  const slides = displayAtt?.slides ?? [];
  const activeSlide = slides[Math.min(slideIndex, Math.max(0, slides.length - 1))];

  const goPrevSlide = useCallback(() => {
    setSlideDir(-1);
    setSlideIndex((i) => Math.max(0, i - 1));
  }, []);

  const goNextSlide = useCallback(() => {
    setSlideDir(1);
    setSlideIndex((i) => Math.min(slides.length - 1, i + 1));
  }, [slides.length]);

  useEffect(() => {
    if (!attachment || slides.length <= 1) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented) return;
      const target = e.target;
      if (target instanceof HTMLElement && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable)) return;
      if (e.key === "ArrowLeft") {
        e.preventDefault();
        goPrevSlide();
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        goNextSlide();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [attachment, slides.length, goPrevSlide, goNextSlide]);

  const footer = displayAtt ? (
    <>
      <button
        type="button"
        onClick={onClose}
        className="js-btn-subtle h-8 rounded-full px-3.5 text-[13px] font-medium"
      >
        Close
      </button>
      {savedResourceId ? (
        <button
          type="button"
          onClick={() => {
            onClose();
            onOpenResource(savedResourceId);
          }}
          className={`${MAIL_SAVED_PILL_CLASS} px-3.5 text-[13px]`}
        >
          <Check className="js-copy-pop h-3.5 w-3.5 shrink-0" strokeWidth={2.1} />
          <span>Saved · Open</span>
          <ArrowUpRight className="h-3.5 w-3.5 shrink-0" strokeWidth={2} />
        </button>
      ) : (
        <button
          type="button"
          onClick={() => onSaveToResources(displayAtt)}
          className="js-btn-ink inline-flex h-8 items-center gap-1.5 rounded-full px-3.5 text-[13px] font-medium"
        >
          <FolderPlus className="h-3.5 w-3.5 shrink-0" strokeWidth={1.85} />
          <span>Save to Resources</span>
        </button>
      )}
    </>
  ) : undefined;

  return (
    <ModalShell
      open={attachment !== null}
      title={displayAtt?.filename ?? "Attachment preview"}
      onClose={onClose}
      maxWidthClassName="max-w-2xl"
      footer={footer}
    >
      {displayAtt && (
        <div className="space-y-4">
          <p className="tabular-nums text-[12px] text-[var(--muted)]">{KIND_LABELS[displayAtt.resourceKind]} · {displayAtt.sizeLabel}</p>

          {displayAtt.resourceKind === "image" && displayAtt.imageDataUrl ? (
            <div className="space-y-3">
              <div className="flex items-center justify-center rounded-[14px] bg-[var(--surface-alt)] p-4">
                {failedImageUrl !== displayAtt.imageDataUrl ? (
                  <img
                    src={themeAwareSvgUrl(displayAtt.imageDataUrl, isDark)}
                    alt={displayAtt.filename}
                    onError={() => setFailedImageUrl(displayAtt.imageDataUrl ?? null)}
                    className="max-h-[420px] max-w-full rounded-lg object-contain outline outline-1 -outline-offset-1 outline-black/10 dark:outline-white/10"
                  />
                ) : (
                  <div className="flex h-48 w-full flex-col items-center justify-center gap-2 rounded-lg bg-[var(--surface-alt)] text-[14px] text-[var(--muted)]">
                    <ImageIcon className="h-6 w-6 text-[var(--muted)]/80" strokeWidth={1.65} />
                    <span>Could not load image preview.</span>
                  </div>
                )}
              </div>
              {displayAtt.previewText && (
                <p className="text-[13.5px] leading-relaxed text-[var(--muted)]">{displayAtt.previewText}</p>
              )}
            </div>
          ) : displayAtt.resourceKind === "spreadsheet" && displayAtt.sheet ? (
            <div className="overflow-x-auto overscroll-x-contain rounded-[14px] bg-[var(--surface-alt)]">
              <table className="w-full border-collapse text-left text-[13px] tabular-nums">
                <thead>
                  <tr className="border-b border-[var(--line)] bg-[var(--surface-alt)] text-[var(--muted)]">
                    {displayAtt.sheet.columns.map((col, cIdx) => (
                      <th key={`${cIdx}-${col}`} className="whitespace-nowrap px-3.5 py-2 font-medium">{col}</th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--line)] text-[var(--fg)]">
                  {displayAtt.sheet.rows.map((row, rIdx) => (
                    <tr key={rIdx} className="hover:bg-[var(--surface)]/60">
                      {displayAtt.sheet?.columns.map((col, cIdx) => (
                        <td key={`${rIdx}-${cIdx}-${col}`} className="whitespace-nowrap px-3.5 py-2">{row[cIdx] ?? ""}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : displayAtt.resourceKind === "slides" && activeSlide ? (
            <div className="space-y-3">
              <AnimatedTabPanel
                panelKey={activeSlide.id}
                direction={slideDir}
                className="overflow-hidden rounded-[14px]"
              >
                <div className="flex aspect-[16/9] w-full flex-col justify-between rounded-[14px] bg-[var(--surface-alt)] p-6 sm:p-8">
                  <div>
                    <p className="tabular-nums text-[12px] font-medium text-[var(--muted)]">
                      Slide {slideIndex + 1} of {slides.length}
                    </p>
                    <h3 className="mt-2 font-display text-[22px] font-semibold tracking-[-0.02em] text-[var(--fg)] sm:text-[26px]">
                      {activeSlide.title}
                    </h3>
                    <ul className="mt-4 space-y-2 text-[14.5px] leading-relaxed text-[var(--fg)]/90 sm:text-[15.5px]">
                      {activeSlide.bullets.map((bullet, idx) => (
                        <li key={idx} className="flex items-start gap-2.5">
                          <span aria-hidden="true" className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--muted)]" />
                          <span>{bullet}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                  {activeSlide.footer && (
                    <p className="text-[12px] text-[var(--muted)]">{activeSlide.footer}</p>
                  )}
                </div>
              </AnimatedTabPanel>

              {slides.length > 1 && (
                <div className="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    disabled={slideIndex <= 0}
                    onClick={goPrevSlide}
                    aria-label="Previous slide"
                    className="js-btn-subtle inline-flex h-8 items-center gap-1 rounded-lg px-2.5 text-[12.5px] font-medium disabled:opacity-45"
                  >
                    <ChevronLeft className="h-4 w-4" strokeWidth={1.85} />
                    <span>Previous</span>
                  </button>
                  <span className="tabular-nums text-[12.5px] font-medium text-[var(--muted)]">
                    {slideIndex + 1} / {slides.length}
                  </span>
                  <button
                    type="button"
                    disabled={slideIndex >= slides.length - 1}
                    onClick={goNextSlide}
                    aria-label="Next slide"
                    className="js-btn-subtle inline-flex h-8 items-center gap-1 rounded-lg px-2.5 text-[12.5px] font-medium disabled:opacity-45"
                  >
                    <span>Next</span>
                    <ChevronRight className="h-4 w-4" strokeWidth={1.85} />
                  </button>
                </div>
              )}
            </div>
          ) : (
            <div className="rounded-[14px] bg-[var(--surface-alt)] px-5 py-5 sm:px-6">
              <div className="js-reading-measure space-y-2.5 text-[15px] leading-[1.7] text-[var(--fg)]">
                {renderPreviewBlocks(displayAtt.previewText, displayAtt.resourceKind === "pdf")}
              </div>
            </div>
          )}
        </div>
      )}
    </ModalShell>
  );
}
