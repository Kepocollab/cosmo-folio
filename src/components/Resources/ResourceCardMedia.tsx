import { memo, useMemo, useState, type ReactNode } from "react";
import { FileText, FileType, Image as ImageIcon, Presentation, Table2 } from "lucide-react";
import { themeAwareSvgUrl, useIsDarkTheme } from "../../lib/themedSvg";
import type { ResourceItem, ResourceKind } from "../../types";
import { formatResourceKindLabel, isPdfMastheadLine, stripInlineMarkdown } from "./resourceHelpers";

const KIND_ICON: Record<ResourceKind, typeof FileText> = {
  note: FileText, pdf: FileType, slides: Presentation, spreadsheet: Table2, image: ImageIcon,
};

export function ResourceKindIcon({ kind, className = "h-4 w-4" }: { kind: ResourceKind; className?: string }) {
  const Icon = KIND_ICON[kind];
  return <Icon className={className} strokeWidth={1.7} />;
}

const SUP_MAP: Readonly<Record<string, string>> = {
  "⁰": "0", "¹": "1", "²": "2", "³": "3", "⁴": "4", "⁵": "5",
  "⁶": "6", "⁷": "7", "⁸": "8", "⁹": "9", "⁻": "-", "⁺": "+", "ⁿ": "n", "ⁱ": "i",
};
const SUP_RUN_RE = /([^\s⁰¹²³⁴⁵⁶⁷⁸⁹⁻⁺ⁿⁱ]*)([⁰¹²³⁴⁵⁶⁷⁸⁹⁻⁺ⁿⁱ]+)/g;
const SUP_CLS = "whitespace-nowrap align-[0.3em] text-[0.76em] font-medium leading-none";

/** Render Unicode superscript runs (e.g. PDP⁻¹, ℝⁿ) as crisp <sup> glyphs at miniature preview sizes. */
function renderMiniText(text: string): ReactNode {
  if (!/[⁰¹²³⁴⁵⁶⁷⁸⁹⁻⁺ⁿⁱ]/.test(text)) return text;
  const parts: ReactNode[] = [];
  let last = 0;
  let m: RegExpExecArray | null;
  SUP_RUN_RE.lastIndex = 0;
  while ((m = SUP_RUN_RE.exec(text)) !== null) {
    if (m.index > last) parts.push(text.slice(last, m.index));
    const normalized = Array.from(m[2], (ch) => SUP_MAP[ch] ?? ch).join("");
    parts.push(
      m[1]
        ? <span key={m.index} className="whitespace-nowrap">{m[1]}<sup className={SUP_CLS}>{normalized}</sup></span>
        : <sup key={m.index} className={SUP_CLS}>{normalized}</sup>,
    );
    last = m.index + m[0].length;
  }
  if (last < text.length) parts.push(text.slice(last));
  return parts;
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
    if (!t || /^[-*_]{3,}$/.test(t) || t.startsWith("```") || /^\|?(?:\s*:?-{3,}:?\s*\|)+\s*:?-{3,}:?\s*\|?\s*$/.test(t)) continue;
    const h1 = /^#\s+(.+)$/.exec(t);
    if (h1 && !tookTitle && blocks.length === 0) {
      const cleaned = stripInlineMarkdown(h1[1]);
      if (cleaned) { title = cleaned; tookTitle = true; continue; }
    }
    const heading = /^#{1,6}\s+(.+)$/.exec(t);
    if (heading) { const c = stripInlineMarkdown(heading[1]); if (c) blocks.push({ kind: "heading", text: c }); continue; }
    const bullet = /^(?:[-*+]|\d+\.)\s+(.+)$/.exec(t);
    if (bullet) { const c = stripInlineMarkdown(bullet[1].replace(/^\[[ xX]\]\s+/, "")); if (c) blocks.push({ kind: "bullet", text: c }); continue; }
    if (t.startsWith(">")) { const c = stripInlineMarkdown(t.replace(/^>\s*/, "")); if (c) blocks.push({ kind: "quote", text: c }); continue; }
    const c = stripInlineMarkdown(t);
    if (c) blocks.push({ kind: "paragraph", text: c });
  }
  return { title, blocks };
}

interface MiniPdfLine { isBullet: boolean; text: string; }

function parseMiniPdfLine(raw: string): MiniPdfLine {
  const m = /^[-*+]\s+(.+)$/.exec(raw);
  if (m) return { isBullet: true, text: stripInlineMarkdown(m[1].replace(/^\[[ xX]\]\s+/, "")) };
  return { isBullet: false, text: stripInlineMarkdown(raw) };
}

function parseMiniPdf(raw: string, fallbackTitle: string, isLocalPdf?: boolean, pageCount?: number) {
  const nonEmpty = raw.replace(/\r\n?/g, "\n").split("\n").map((l) => l.trim()).filter(Boolean);
  const localLabel = pageCount ? `LOCAL PDF · ${pageCount} ${pageCount === 1 ? "PAGE" : "PAGES"}` : "LOCAL PDF";
  if (nonEmpty.length === 0) return { masthead: isLocalPdf ? localLabel : "HANDOUT · MARKDOWN", heading: fallbackTitle, lines: [] as MiniPdfLine[] };
  const first = nonEmpty[0];
  const isMasthead = !isLocalPdf && isPdfMastheadLine(first);
  const rest = isMasthead ? nonEmpty.slice(1) : nonEmpty;
  return {
    masthead: isLocalPdf ? localLabel : isMasthead ? first : "HANDOUT · MARKDOWN",
    heading: isLocalPdf ? fallbackTitle : rest[0] ? stripInlineMarkdown(rest[0]) : fallbackTitle,
    lines: (isLocalPdf ? nonEmpty : rest.slice(1)).slice(0, 6).map(parseMiniPdfLine).filter((l) => l.text.length > 0),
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
  const isDark = useIsDarkTheme();

  const notePreview = useMemo(
    () => (resource.kind === "note" ? parseMiniNote(resource.content || resource.excerpt, resource.title) : null),
    [resource.kind, resource.content, resource.excerpt, resource.title],
  );
  const pdfPreview = useMemo(
    () => (resource.kind === "pdf" ? parseMiniPdf(resource.content || resource.excerpt, resource.title, resource.hasLocalPdfBlob, resource.pdfPageCount) : null),
    [resource.kind, resource.content, resource.excerpt, resource.title, resource.hasLocalPdfBlob, resource.pdfPageCount],
  );

  if (resource.kind === "image") {
    const src = themeAwareSvgUrl(resource.imageDataUrl, isDark);
    if (!src || failedUrl === src) return <PreviewFallback kind="image" />;
    const isSvg = resource.mimeType?.toLowerCase().includes("svg") || src.startsWith("data:image/svg+xml");
    return (
      <div className={`flex h-full w-full items-center justify-center bg-[var(--surface-alt)] ${isSvg ? "p-2" : ""}`}>
        <img
          src={src} alt={resource.title} loading="lazy" decoding="async" onError={() => setFailedUrl(src)}
          className={isSvg ? "js-media-frame max-h-full max-w-full rounded-[6px] object-contain object-center" : "js-media-frame h-full w-full object-cover object-center"}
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
      <div className="flex h-full w-full items-center justify-center bg-[var(--surface-alt)] p-2 select-none">
        <div className="js-media-frame flex aspect-[16/9] w-full flex-col justify-between overflow-hidden rounded-[6px] bg-[var(--fg)] p-3 text-left text-[var(--surface)] shadow-[var(--shadow-card)] dark:bg-[var(--surface)] dark:text-[var(--fg)]">
          <div className="flex shrink-0 items-center justify-between gap-2">
            <span className="truncate text-[8.5px] font-medium tracking-[0.03em] text-[var(--surface)]/60 dark:text-[var(--fg)]/55">{first?.footer || resource.folder}</span>
            <span className="shrink-0 tabular-nums rounded bg-[var(--surface)]/12 px-1.5 py-0.5 text-[9px] font-medium text-[var(--surface)]/82 dark:bg-[var(--fg)]/10 dark:text-[var(--fg)]/80">1 / {total}</span>
          </div>
          <div className="my-auto min-h-0 overflow-hidden py-1">
            <div className="line-clamp-2 font-display text-[12px] font-semibold leading-snug tracking-[-0.015em] text-[var(--surface)] dark:text-[var(--fg)]">{first?.title || resource.title}</div>
            {bullets.length > 0 && (
              <div className="mt-1 space-y-0.5 overflow-hidden">
                {bullets.map((bullet, idx) => (
                  <div key={idx} className="truncate text-[9.5px] leading-snug text-[var(--surface)]/75 dark:text-[var(--fg)]/72">· {renderMiniText(bullet)}</div>
                ))}
              </div>
            )}
          </div>
          <div className="flex shrink-0 items-center gap-1">
            {Array.from({ length: Math.min(total, 5) }, (_, idx) => (
              <span key={idx} className={`h-[2.5px] rounded-full ${idx === 0 ? "w-4 bg-[var(--surface)]/78 dark:bg-[var(--fg)]/78" : "w-1.5 bg-[var(--surface)]/25 dark:bg-[var(--fg)]/25"}`} />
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
          {cols.map((col, ci) => <div key={ci} className={`truncate border-r border-[var(--line)] px-2 py-1.5 last:border-r-0 ${ci === colCount - 1 ? "pr-6" : ""}`}>{col || "—"}</div>)}
        </div>
        <div className="min-h-0 flex-1 divide-y divide-[var(--line)] overflow-hidden">
          {sheet.rows.slice(0, 6).map((row, ri) => (
            <div key={ri} className="grid text-[9.5px] tabular-nums text-[var(--fg)]/82 odd:bg-[var(--surface-alt)]/45" style={gridStyle}>
              {cols.map((_, ci) => <div key={ci} className="truncate border-r border-[var(--line)] px-2 py-1.5 last:border-r-0">{row[ci] ?? ""}</div>)}
            </div>
          ))}
        </div>
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-7 bg-gradient-to-t from-[var(--surface)] to-transparent" />
      </div>
    );
  }

  if (resource.kind === "pdf" && pdfPreview) {
    return (
      <div className="flex h-full w-full items-stretch justify-center bg-[var(--surface-alt)] p-2 select-none">
        <div className="js-media-frame relative flex h-full w-full flex-col overflow-hidden rounded-[6px] bg-[var(--surface)] px-3.5 pt-3 pb-0 text-left shadow-[var(--shadow-card)]">
          <div className="shrink-0 truncate pr-6 text-[8px] font-semibold leading-snug tracking-[0.06em] uppercase text-[var(--muted)]">{pdfPreview.masthead}</div>
          <div className="mt-1.5 mb-2 h-[1.5px] w-full shrink-0 bg-[var(--fg)]/80" />
          <div className="shrink-0 line-clamp-2 font-display text-[11.5px] font-semibold leading-snug tracking-[-0.015em] text-[var(--fg)]">{renderMiniText(pdfPreview.heading)}</div>
          <div className="mt-1.5 min-h-0 flex-1 space-y-1 overflow-hidden">
            {pdfPreview.lines.map((line, idx) =>
              line.isBullet ? (
                <div key={idx} className="flex items-start gap-1 text-[9.5px] leading-snug text-[var(--fg)]/72">
                  <span aria-hidden="true" className="shrink-0 text-[var(--muted)]">•</span>
                  <span className="min-w-0 flex-1 truncate">{renderMiniText(line.text)}</span>
                </div>
              ) : (
                <p key={idx} className="truncate text-[9.5px] leading-snug text-[var(--fg)]/72">{renderMiniText(line.text)}</p>
              ),
            )}
          </div>
          <div className="pointer-events-none absolute inset-x-0 bottom-0 h-9 bg-gradient-to-t from-[var(--surface)] from-35% via-[var(--surface)]/80 to-transparent" />
        </div>
      </div>
    );
  }

  if (resource.kind === "note" && notePreview) {
    return (
      <div className="relative flex h-full w-full flex-col overflow-hidden bg-[var(--surface)] px-4 pt-3.5 pb-0 text-left antialiased select-none">
        <div className="shrink-0 line-clamp-2 font-display text-[12px] font-semibold leading-snug tracking-[-0.015em] text-[var(--fg)]">{renderMiniText(notePreview.title)}</div>
        <div className="my-2 h-px shrink-0 bg-[var(--hairline)]/80" />
        <div className="min-h-0 flex-1 space-y-1.5 overflow-hidden">
          {notePreview.blocks.map((block, idx) => {
            if (block.kind === "heading") return <div key={idx} className="truncate pt-0.5 text-[10.5px] font-semibold leading-[1.35] text-[var(--fg)]">{renderMiniText(block.text)}</div>;
            if (block.kind === "bullet") {
              return (
                <div key={idx} className="flex items-start gap-1.5 text-[10.5px] leading-[1.4] text-[var(--fg)]/80">
                  <span aria-hidden="true" className="shrink-0 text-[var(--muted)]">•</span>
                  <span className="min-w-0 flex-1 line-clamp-2">{renderMiniText(block.text)}</span>
                </div>
              );
            }
            if (block.kind === "quote") return <div key={idx} className="line-clamp-2 border-l-2 border-[var(--line-strong)] pl-2 text-[10px] italic leading-[1.4] text-[var(--muted)]">{renderMiniText(block.text)}</div>;
            return <p key={idx} className="line-clamp-2 text-[10.5px] leading-[1.4] text-[var(--fg)]/78">{renderMiniText(block.text)}</p>;
          })}
        </div>
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-10 bg-gradient-to-t from-[var(--surface)] from-35% via-[var(--surface)]/82 to-transparent" />
      </div>
    );
  }

  return <PreviewFallback kind={resource.kind} />;
});
