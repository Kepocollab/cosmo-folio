import { useEffect, useRef, useState } from "react";
import { ArrowUpRight, Check, ChevronLeft, ChevronRight, FolderPlus } from "lucide-react";
import { themeAwareSvgUrl, useIsDarkTheme } from "../../lib/themedSvg";
import type { MailAttachment } from "../../types";
import { ModalShell } from "../shared/ModalShell";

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
  const isDark = useIsDarkTheme();

  useEffect(() => {
    setSlideIndex(0);
  }, [attachment?.id]);

  const slides = displayAtt?.slides ?? [];
  const activeSlide = slides[Math.min(slideIndex, Math.max(0, slides.length - 1))];

  useEffect(() => {
    if (!attachment || slides.length <= 1) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "ArrowLeft") {
        e.preventDefault();
        setSlideIndex((i) => Math.max(0, i - 1));
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        setSlideIndex((i) => Math.min(slides.length - 1, i + 1));
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [attachment, slides.length]);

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
          className="js-press inline-flex h-8 items-center gap-1.5 rounded-full border border-[var(--line)] bg-[var(--ok-tint)] px-3.5 text-[13px] font-medium text-[var(--ok)] hover:border-[var(--line-strong)]"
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
          <p className="tabular-nums text-[12px] text-[var(--muted)]">
            {KIND_LABELS[displayAtt.resourceKind]} · {displayAtt.sizeLabel}
          </p>

          {displayAtt.resourceKind === "image" && displayAtt.imageDataUrl ? (
            <div className="space-y-3">
              <div className="flex items-center justify-center rounded-xl border border-[var(--line)] bg-[var(--surface-alt)] p-4">
                <img
                  src={themeAwareSvgUrl(displayAtt.imageDataUrl, isDark)}
                  alt={displayAtt.filename}
                  className="max-h-[420px] max-w-full rounded-lg object-contain outline outline-1 -outline-offset-1 outline-black/10 dark:outline-white/10"
                />
              </div>
              {displayAtt.previewText && (
                <p className="text-[13.5px] leading-relaxed text-[var(--muted)]">
                  {displayAtt.previewText}
                </p>
              )}
            </div>
          ) : displayAtt.resourceKind === "spreadsheet" && displayAtt.sheet ? (
            <div className="overflow-x-auto rounded-xl border border-[var(--line)] bg-[var(--surface)]">
              <table className="w-full border-collapse text-left text-[13px] tabular-nums">
                <thead>
                  <tr className="border-b border-[var(--line)] bg-[var(--surface-alt)] text-[var(--muted)]">
                    {displayAtt.sheet.columns.map((col) => (
                      <th key={col} className="whitespace-nowrap px-3.5 py-2 font-medium">
                        {col}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--line)] text-[var(--fg)]">
                  {displayAtt.sheet.rows.map((row, rIdx) => (
                    <tr key={rIdx} className="hover:bg-[var(--surface-alt)]/60">
                      {displayAtt.sheet?.columns.map((col, cIdx) => (
                        <td key={`${rIdx}-${col}`} className="whitespace-nowrap px-3.5 py-2">
                          {row[cIdx] ?? ""}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : displayAtt.resourceKind === "slides" && activeSlide ? (
            <div className="space-y-3">
              <div
                key={activeSlide.id}
                className="js-tab-glide flex aspect-[16/9] w-full flex-col justify-between rounded-2xl border border-[var(--line)] bg-[var(--surface-alt)]/55 p-6 sm:p-8"
              >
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

              {slides.length > 1 && (
                <div className="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    disabled={slideIndex <= 0}
                    onClick={() => setSlideIndex((i) => Math.max(0, i - 1))}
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
                    onClick={() => setSlideIndex((i) => Math.min(slides.length - 1, i + 1))}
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
            <div className="rounded-xl border border-[var(--line)] bg-[var(--surface-alt)]/50 px-5 py-5 sm:px-6">
              <div className="js-reading-measure space-y-2.5 text-[15px] leading-[1.7] text-[var(--fg)]">
                {displayAtt.previewText.split("\n").map((line, idx) => {
                  const trimmed = line.trim();
                  if (!trimmed) return <div key={idx} className="h-1.5" />;
                  if (trimmed.startsWith("#")) {
                    return (
                      <h3
                        key={idx}
                        className="font-display text-[17px] font-semibold tracking-[-0.015em] text-[var(--fg)]"
                      >
                        {trimmed.replace(/^#+\s*/, "")}
                      </h3>
                    );
                  }
                  if (trimmed.startsWith("- ")) {
                    return (
                      <p key={idx} className="pl-3 text-[14.5px] text-[var(--fg)]/90">
                        · {trimmed.slice(2)}
                      </p>
                    );
                  }
                  return (
                    <p key={idx} className="text-[14.5px] text-[var(--fg)]/90">
                      {trimmed}
                    </p>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}
    </ModalShell>
  );
}
