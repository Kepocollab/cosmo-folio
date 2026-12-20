import { memo } from "react";
import { ArrowUpRight, Check, Eye, FolderPlus, Paperclip } from "lucide-react";
import { themeAwareSvgUrl, useIsDarkTheme } from "../../lib/themedSvg";
import type { MailAttachment, MailMessage, ResourceItem } from "../../types";
import { findSavedResourceForAttachment } from "./mailHelpers";

export interface MailAttachmentGalleryProps {
  mail: MailMessage;
  resources: ResourceItem[];
  onPreview: (att: MailAttachment) => void;
  onSaveToResources: (att: MailAttachment) => void;
  onOpenResource: (resourceId: string) => void;
}

const KIND_LABEL: Record<MailAttachment["resourceKind"], string> = {
  pdf: "PDF",
  spreadsheet: "CSV",
  slides: "Slides",
  image: "Image",
  note: "Note",
};

const INNER_PAPER_CLASS =
  "h-full w-full overflow-hidden rounded-[4px] bg-[var(--surface)] outline outline-1 -outline-offset-1 outline-black/10 dark:outline-white/10";

function AttachmentThumbnail({ att }: { att: MailAttachment }) {
  const isDark = useIsDarkTheme();
  if (att.resourceKind === "image" && att.imageDataUrl) {
    const safeSrc = themeAwareSvgUrl(att.imageDataUrl, isDark);
    if (!safeSrc) return null;
    return (
      <div aria-hidden="true" className="flex h-28 w-full items-center justify-center p-2">
        <img
          src={safeSrc}
          alt=""
          className="max-h-full max-w-full rounded-[4px] object-contain outline outline-1 -outline-offset-1 outline-black/10 dark:outline-white/10"
        />
      </div>
    );
  }

  if (att.resourceKind === "spreadsheet" && att.sheet) {
    const cols = att.sheet.columns.slice(0, 3);
    const rows = att.sheet.rows.slice(0, 3);
    return (
      <div aria-hidden="true" className="h-28 w-full overflow-hidden p-2">
        <div className={INNER_PAPER_CLASS}>
          <table className="w-full table-fixed border-collapse text-[11.5px] tabular-nums">
            <thead>
              <tr className="border-b border-[var(--line)] bg-[var(--surface-alt)]/75 text-left text-[var(--muted)]">
                {cols.map((col) => (
                  <th key={col} className="truncate px-2 py-1 font-medium">
                    {col}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--line)]/70 text-[var(--fg)]">
              {rows.map((row, rIdx) => (
                <tr key={rIdx}>
                  {cols.map((col, cIdx) => (
                    <td key={`${rIdx}-${col}`} className="truncate px-2 py-1">
                      {row[cIdx] ?? ""}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    );
  }

  if (att.resourceKind === "slides" && att.slides && att.slides.length > 0) {
    const first = att.slides[0];
    return (
      <div aria-hidden="true" className="flex h-28 w-full items-center justify-center p-2">
        <div className={`${INNER_PAPER_CLASS} flex flex-col justify-between px-3 py-2 text-left`}>
          <div className="min-h-0 overflow-hidden">
            <p className="truncate text-[11.5px] font-semibold tracking-[-0.01em] text-[var(--fg)]">
              {first.title}
            </p>
            <ul className="mt-1 space-y-0.5 text-[11.5px] leading-tight text-[var(--muted)]">
              {first.bullets.slice(0, 2).map((b, idx) => (
                <li key={idx} className="truncate">
                  · {b}
                </li>
              ))}
            </ul>
          </div>
          <span className="shrink-0 tabular-nums text-[11.5px] font-medium text-[var(--muted)]">
            {att.slides.length} slides
          </span>
        </div>
      </div>
    );
  }

  const previewLines = att.previewText
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean)
    .slice(0, 4);

  return (
    <div aria-hidden="true" className="h-28 w-full overflow-hidden p-2">
      <div className={`${INNER_PAPER_CLASS} px-3 py-2 text-left`}>
        {previewLines.map((line, idx) => (
          <p
            key={idx}
            className={`truncate ${
              idx === 0
                ? "text-[11.5px] font-semibold text-[var(--fg)]"
                : "mt-0.5 text-[11.5px] leading-snug text-[var(--muted)]"
            }`}
          >
            {line.replace(/^#+\s*/, "")}
          </p>
        ))}
      </div>
    </div>
  );
}

export const MailAttachmentGallery = memo(function MailAttachmentGallery({
  mail,
  resources,
  onPreview,
  onSaveToResources,
  onOpenResource,
}: MailAttachmentGalleryProps) {
  if (mail.attachments.length === 0) return null;

  const isSingle = mail.attachments.length === 1;

  return (
    <section aria-label="Attachments" className="mt-6 border-t border-[var(--line)] pt-5">
      <div className="mb-3 flex items-center gap-1.5 text-[12.5px] font-medium text-[var(--muted)]">
        <Paperclip className="h-3.5 w-3.5" strokeWidth={1.85} />
        <span className="tabular-nums">
          {mail.attachments.length} attachment{mail.attachments.length > 1 ? "s" : ""}
        </span>
      </div>

      <div className={isSingle ? "grid grid-cols-1 gap-3" : "grid grid-cols-1 gap-3 sm:grid-cols-2"}>
        {mail.attachments.map((att) => {
          const saved = findSavedResourceForAttachment(resources, mail.id, att);
          return (
            <div
              key={att.id}
              className={`flex overflow-hidden rounded-xl bg-[var(--surface-alt)] outline outline-1 -outline-offset-1 outline-black/10 dark:outline-white/10 ${
                isSingle ? "flex-col sm:flex-row sm:items-stretch" : "flex-col"
              }`}
            >
              <button
                type="button"
                onClick={() => onPreview(att)}
                aria-label={`Preview ${att.filename}`}
                className={`block cursor-pointer text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--focus-ring-edge)] ${
                  isSingle ? "w-full sm:w-[216px] sm:shrink-0" : "w-full"
                }`}
              >
                <AttachmentThumbnail att={att} />
              </button>

              <div
                className={`flex min-w-0 flex-1 flex-col justify-between px-3 pb-3 pt-1 ${
                  isSingle ? "sm:px-4 sm:py-3" : ""
                }`}
              >
                <div className="min-w-0">
                  <p className="truncate text-[13.5px] font-medium text-[var(--fg)]">
                    {att.filename}
                  </p>
                  <p className="mt-0.5 tabular-nums text-[12px] text-[var(--muted)]">
                    {KIND_LABEL[att.resourceKind]} · {att.sizeLabel}
                  </p>
                </div>

                <div className="mt-2.5 flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onPreview(att)}
                    className="js-btn-subtle inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-[12px] font-medium"
                  >
                    <Eye className="h-3.5 w-3.5 shrink-0" strokeWidth={1.8} />
                    <span>Preview</span>
                  </button>

                  {saved ? (
                    <button
                      type="button"
                      onClick={() => onOpenResource(saved.id)}
                      className="js-press inline-flex h-8 items-center gap-1 rounded-full bg-[var(--ok-tint)] px-3 text-[12px] font-medium text-[var(--ok)]"
                    >
                      <Check className="js-copy-pop h-3.5 w-3.5 shrink-0" strokeWidth={2.1} />
                      <span>Saved · Open</span>
                      <ArrowUpRight className="h-3 w-3 shrink-0" strokeWidth={2} />
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => onSaveToResources(att)}
                      className="js-btn-ink inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-[12px] font-medium"
                    >
                      <FolderPlus className="h-3.5 w-3.5 shrink-0" strokeWidth={1.85} />
                      <span>Save to Resources</span>
                    </button>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
});
