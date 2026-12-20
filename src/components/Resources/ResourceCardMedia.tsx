import { memo, useMemo, useState } from "react";
import { FileText, FileType, Image as ImageIcon, Presentation, Table2 } from "lucide-react";
import { themeAwareSvgUrl, useIsDarkTheme } from "../../lib/themedSvg";
import type { ResourceItem, ResourceKind } from "../../types";
import { formatResourceKindLabel, stripInlineMarkdown } from "./resourceHelpers";

const KIND_ICON: Record<ResourceKind, typeof FileText> = {
  note: FileText,
  pdf: FileType,
  slides: Presentation,
  spreadsheet: Table2,
  image: ImageIcon,
};

export function ResourceKindIcon({ kind, className = "h-4 w-4" }: { kind: ResourceKind; className?: string }) {
  const Icon = KIND_ICON[kind];
  return <Icon className={className} strokeWidth={1.7} />;
}

type MiniNoteBlock =
  | { kind: "heading"; text: string }
  | { kind: "bullet"; text: string }
  | { kind: "quote"; text: string }
  | { kind: "paragraph"; text: string };

function parseMiniNote(raw: string, fallbackTitle: string): { title: string; blocks: MiniNoteBlock[] } {
  let title = fallbackTitle;
  let tookTitle = false;
  const blocks: MiniNoteBlock[] = [];

  for (const rawLine of raw.replace(/\r\n?/g, "\n").split("\n")) {
    if (blocks.length >= 6) break;
    const t = rawLine.trim();
    if (!t || /^[-*_]{3,}$/.test(t) || t.startsWith("```")) continue;

    const h1 = /^#\s+(.+)$/.exec(t);
    if (h1 && !tookTitle && blocks.length === 0) {
      const cleaned = stripInlineMarkdown(h1[1]);
      if (cleaned) {
        title = cleaned;
        tookTitle = true;
        continue;
      }
    }
    const heading = /^#{1,6}\s+(.+)$/.exec(t);
    if (heading) {
      const cleaned = stripInlineMarkdown(heading[1]);
      if (cleaned) blocks.push({ kind: "heading", text: cleaned });
      continue;
    }
    const bullet = /^(?:[-*+]|\d+\.)\s+(.+)$/.exec(t);
    if (bullet) {
      const cleaned = stripInlineMarkdown(bullet[1].replace(/^\[[ xX]\]\s+/, ""));
      if (cleaned) blocks.push({ kind: "bullet", text: cleaned });
      continue;
    }
    if (t.startsWith(">")) {
      const cleaned = stripInlineMarkdown(t.replace(/^>\s*/, ""));
      if (cleaned) blocks.push({ kind: "quote", text: cleaned });
      continue;
    }
    const cleaned = stripInlineMarkdown(t);
    if (cleaned) blocks.push({ kind: "paragraph", text: cleaned });
  }
  return { title, blocks };
}

function parseMiniPdf(raw: string, fallbackTitle: string) {
  const nonEmpty = raw.replace(/\r\n?/g, "\n").split("\n").map((l) => l.trim()).filter(Boolean);
  if (nonEmpty.length === 0) return { masthead: "DOCUMENT", heading: fallbackTitle, lines: [] as string[] };
  const first = nonEmpty[0];
  const isMasthead = first === first.toUpperCase() && first.length >= 6;
  const rest = isMasthead ? nonEmpty.slice(1) : nonEmpty;
  return {
    masthead: isMasthead ? first : "ACADEMIC DOCUMENT",
    heading: rest[0] ? stripInlineMarkdown(rest[0]) : fallbackTitle,
    lines: rest.slice(1, 7).map(stripInlineMarkdown),
  };
}

function PreviewFallback({ kind }: { kind: ResourceKind }) {
  return (
    <div className="flex h-full w-full flex-col items-center justify-center gap-2 bg-[var(--surface-alt)] px-4 text-center">
      <ResourceKindIcon kind={kind} className="h-6 w-6 text-[var(--fg)]/80" />
      <span className="text-[12px] font-medium text-[var(--muted)]">{formatResourceKindLabel(kind)}</span>
    </div>
  );
}

export const ResourceCardMedia = memo(function ResourceCardMedia({ resource }: { resource: ResourceItem }) {
  const [failedUrl, setFailedUrl] = useState<string | null>(null);

  const notePreview = useMemo(
    () => (resource.kind === "note" ? parseMiniNote(resource.content || resource.excerpt, resource.title) : null),
    [resource.kind, resource.content, resource.excerpt, resource.title]
  );

  const isDark = useIsDarkTheme();
  const pdfPreview = useMemo(
    () => (resource.kind === "pdf" ? parseMiniPdf(resource.content || resource.excerpt, resource.title) : null),
    [resource.kind, resource.content, resource.excerpt, resource.title]
  );

  if (resource.kind === "image") {
    const src = themeAwareSvgUrl(resource.imageDataUrl, isDark);
    if (!src || failedUrl === src) return <PreviewFallback kind="image" />;
    const isSvg = resource.mimeType?.toLowerCase().includes("svg") || src.startsWith("data:image/svg+xml");
    return (
      <div className={`flex h-full w-full items-center justify-center bg-[var(--surface-alt)] dark:bg-[var(--bg)] ${isSvg ? "p-2" : ""}`}>
        <img
          src={src}
          alt={resource.title}
          loading="lazy"
          decoding="async"
          onError={() => setFailedUrl(src)}
          className={
            isSvg
              ? "max-h-full max-w-full rounded-[6px] object-contain object-center outline-1 -outline-offset-1 outline-black/10 dark:outline-white/10"
              : "h-full w-full object-cover object-center outline-1 -outline-offset-1 outline-black/10 dark:outline-white/10"
          }
        />
      </div>
    );
  }

  if (resource.kind === "slides") {
    const slides = resource.slides ?? [];
    const first = slides[0];
    const total = Math.max(1, slides.length);
    const bullets = first?.bullets?.slice(0, 3) ?? (resource.excerpt ? [resource.excerpt] : []);
    return (
      <div className="flex h-full w-full items-center justify-center bg-[var(--surface-alt)] p-2 select-none dark:bg-[var(--bg)]">
        <div className="flex aspect-[16/9] w-full flex-col justify-between overflow-hidden rounded-[6px] bg-[var(--fg)] p-3 text-left text-[var(--surface)] shadow-[var(--shadow-card)] outline-1 -outline-offset-1 outline-black/15 dark:bg-[var(--surface-alt)] dark:text-[var(--fg)] dark:outline-white/12">
          <div className="flex shrink-0 items-center justify-between gap-2">
            <span className="truncate text-[8.5px] font-medium tracking-[0.03em] text-[var(--surface)]/60 dark:text-[var(--fg)]/55">
              {first?.footer || resource.folder}
            </span>
            <span className="shrink-0 tabular-nums rounded bg-[var(--surface)]/12 px-1.5 py-0.5 text-[9px] font-medium text-[var(--surface)]/82 dark:bg-[var(--fg)]/10 dark:text-[var(--fg)]/80">
              1 / {total}
            </span>
          </div>
          <div className="my-auto min-h-0 overflow-hidden py-1">
            <div className="line-clamp-2 font-display text-[12px] font-semibold leading-snug tracking-[-0.015em] text-[var(--surface)] dark:text-[var(--fg)]">
              {first?.title || resource.title}
            </div>
            {bullets.length > 0 && (
              <div className="mt-1 space-y-0.5 overflow-hidden">
                {bullets.map((bullet, idx) => (
                  <div key={idx} className="truncate text-[9.5px] leading-snug text-[var(--surface)]/75 dark:text-[var(--fg)]/72">
                    · {bullet}
                  </div>
                ))}
              </div>
            )}
          </div>
          <div className="flex shrink-0 items-center gap-1">
            {Array.from({ length: Math.min(total, 5) }, (_, idx) => (
              <span
                key={idx}
                className={`h-[2.5px] rounded-full ${
                  idx === 0
                    ? "w-4 bg-[var(--surface)]/78 dark:bg-[var(--fg)]/78"
                    : "w-1.5 bg-[var(--surface)]/25 dark:bg-[var(--fg)]/25"
                }`}
              />
            ))}
          </div>
        </div>
      </div>
    );
  }

  if (resource.kind === "spreadsheet") {
    const sheet = resource.sheet;
    if (!sheet || sheet.columns.length === 0) return <PreviewFallback kind="spreadsheet" />;
    const colCount = Math.min(4, sheet.columns.length);
    const cols = sheet.columns.slice(0, colCount);
    const gridStyle = { gridTemplateColumns: `repeat(${colCount}, minmax(0, 1fr))` };
    return (
      <div className="relative flex h-full w-full flex-col overflow-hidden bg-[var(--surface)] text-left text-[var(--fg)] select-none">
        <div className="grid shrink-0 border-b border-[var(--line)] bg-[var(--surface-alt)] text-[9.5px] font-semibold text-[var(--fg)]" style={gridStyle}>
          {cols.map((col, ci) => (
            <div key={ci} className={`truncate border-r border-[var(--line)] px-2 py-1.5 last:border-r-0 ${ci === colCount - 1 ? "pr-8" : ""}`}>
              {col || "—"}
            </div>
          ))}
        </div>
        <div className="min-h-0 flex-1 divide-y divide-[var(--line)] overflow-hidden">
          {sheet.rows.slice(0, 6).map((row, ri) => (
            <div key={ri} className="grid text-[9.5px] tabular-nums text-[var(--fg)]/82 odd:bg-[var(--surface-alt)]/45" style={gridStyle}>
              {cols.map((_, ci) => (
                <div key={ci} className="truncate border-r border-[var(--line)] px-2 py-1.5 last:border-r-0">
                  {row[ci] ?? ""}
                </div>
              ))}
            </div>
          ))}
        </div>
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-7 bg-gradient-to-t from-[var(--surface)] to-transparent" />
      </div>
    );
  }

  if (resource.kind === "pdf" && pdfPreview) {
    return (
      <div className="flex h-full w-full items-stretch justify-center bg-[var(--surface-alt)] p-2 select-none dark:bg-[var(--bg)]">
        <div className="relative flex h-full w-full flex-col overflow-hidden rounded-[6px] bg-[var(--surface)] px-3.5 pt-3 pb-0 text-left shadow-[var(--shadow-card)] outline-1 -outline-offset-1 outline-black/10 dark:outline-white/10">
          <div className="mr-8 shrink-0 truncate text-[8px] font-semibold leading-snug tracking-[0.06em] uppercase text-[var(--muted)]">
            {pdfPreview.masthead}
          </div>
          <div className="mt-1.5 mb-2 h-[1.5px] w-full shrink-0 bg-[var(--fg)]/80" />
          <div className="shrink-0 line-clamp-2 font-display text-[11.5px] font-semibold leading-snug tracking-[-0.015em] text-[var(--fg)]">
            {pdfPreview.heading}
          </div>
          <div className="mt-1.5 min-h-0 flex-1 space-y-1 overflow-hidden">
            {pdfPreview.lines.map((line, idx) => (
              <p key={idx} className="truncate text-[9.5px] leading-snug text-[var(--fg)]/72">
                {line}
              </p>
            ))}
          </div>
          <div className="pointer-events-none absolute inset-x-0 bottom-0 h-9 bg-gradient-to-t from-[var(--surface)] from-35% via-[var(--surface)]/80 to-transparent" />
        </div>
      </div>
    );
  }

  if (resource.kind === "note" && notePreview) {
    return (
      <div className="relative flex h-full w-full flex-col overflow-hidden bg-[var(--surface)] px-4 pt-3.5 pb-0 text-left select-none">
        <div className="mr-8 shrink-0 line-clamp-2 font-display text-[12px] font-semibold leading-snug tracking-[-0.015em] text-[var(--fg)] sm:mr-12">
          {notePreview.title}
        </div>
        <div className="my-2 h-px shrink-0 bg-[var(--hairline)]/80" />
        <div className="min-h-0 flex-1 space-y-1 overflow-hidden">
          {notePreview.blocks.map((block, idx) => {
            if (block.kind === "heading") {
              return <div key={idx} className="truncate pt-0.5 text-[10px] font-semibold leading-snug text-[var(--fg)]">{block.text}</div>;
            }
            if (block.kind === "bullet") {
              return (
                <div key={idx} className="flex items-start gap-1.5 text-[10px] leading-snug text-[var(--fg)]/78">
                  <span aria-hidden="true" className="shrink-0 text-[var(--muted)]">•</span>
                  <span className="min-w-0 flex-1 line-clamp-2">{block.text}</span>
                </div>
              );
            }
            if (block.kind === "quote") {
              return (
                <div key={idx} className="line-clamp-2 border-l-2 border-[var(--line-strong)] pl-2 text-[9.5px] italic leading-snug text-[var(--muted)]">
                  {block.text}
                </div>
              );
            }
            return <p key={idx} className="line-clamp-2 text-[10px] leading-snug text-[var(--fg)]/75">{block.text}</p>;
          })}
        </div>
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-9 bg-gradient-to-t from-[var(--surface)] from-35% via-[var(--surface)]/80 to-transparent" />
      </div>
    );
  }

  return <PreviewFallback kind={resource.kind} />;
});
