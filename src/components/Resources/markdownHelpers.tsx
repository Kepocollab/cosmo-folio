import type { ReactNode } from "react";
import { Check, Copy } from "lucide-react";

export type HeadingLevel = 1 | 2 | 3 | 4 | 5 | 6;
export type TableAlign = "left" | "center" | "right";

export type MarkdownBlock =
  | { type: "heading"; level: HeadingLevel; text: string; key: number }
  | { type: "hr"; key: number }
  | { type: "code"; lang: string; code: string; key: number }
  | { type: "blockquote"; lines: string[]; key: number }
  | { type: "check"; lineIndex: number; checked: boolean; text: string; key: number }
  | { type: "ul" | "ol"; items: string[]; key: number }
  | { type: "table"; headers: string[]; alignments: TableAlign[]; rows: string[][]; key: number }
  | { type: "p"; lines: string[]; key: number };

const CHECK_RE = /^\s*[-*+]\s+\[([ xX])\]\s+(.*)$/;
const UL_RE = /^\s*[-*+]\s+(.*)$/;
const OL_RE = /^\s*\d+[.)]\s+(.*)$/;
const HEADING_RE = /^(#{1,6})\s+(.*)$/;
const HR_RE = /^\s*(?:[-*_]\s*){3,}$/;
const FENCE_RE = /^\s*```([\w-]*)\s*$/;
const QUOTE_RE = /^\s*>\s?(.*)$/;
const TABLE_SEP_RE = /^\s*\|?(?:\s*:?-{3,}:?\s*\|)+\s*:?-{3,}:?\s*\|?\s*$/;
const INLINE_PATTERN =
  /(`[^`]+`|\[\[[^\]\n]+\]\]|\[[^\]\n]+\]\(https?:\/\/(?:[^\s()]|\([^\s()]*\))+\)|~~[^~\n]+~~|\*\*[^*]+\*\*|\*[^*\n]+\*)/g;
const LINK_TOKEN_RE = /^\[([^\]\n]+)\]\((https?:\/\/(?:[^\s()]|\([^\s()]*\))+)\)$/;

export const HEADING_CLS: Record<HeadingLevel, string> = {
  1: "pt-1 text-[26px] font-semibold leading-[1.2] tracking-[-0.025em]",
  2: "pt-3 text-[20px] font-semibold leading-[1.3] tracking-[-0.018em]",
  3: "pt-2 text-[17px] font-semibold leading-[1.4] tracking-[-0.012em]",
  4: "pt-2 text-[15.5px] font-semibold leading-[1.4] tracking-[-0.008em]",
  5: "pt-1.5 text-[14px] font-semibold leading-[1.45] text-[var(--fg)]/90",
  6: "pt-1.5 text-[13px] font-semibold leading-[1.45] tracking-[0.02em] uppercase text-[var(--muted)]",
};

function splitTableRow(line: string): string[] {
  const trimmed = line.trim().replace(/^\|/, "").replace(/\|$/, "");
  const cells: string[] = [];
  let cur = "";
  for (let i = 0; i < trimmed.length; i += 1) {
    if (trimmed[i] === "\\" && trimmed[i + 1] === "|") {
      cur += "|";
      i += 1;
    } else if (trimmed[i] === "|") {
      cells.push(cur.trim());
      cur = "";
    } else {
      cur += trimmed[i];
    }
  }
  cells.push(cur.trim());
  return cells;
}

function parseTableAlignments(line: string): TableAlign[] {
  return splitTableRow(line).map((cell) => {
    const t = cell.trim();
    if (t.startsWith(":") && t.endsWith(":")) return "center";
    if (t.endsWith(":")) return "right";
    return "left";
  });
}

const isTableStart = (lines: string[], idx: number): boolean =>
  idx + 1 < lines.length && lines[idx].includes("|") && TABLE_SEP_RE.test(lines[idx + 1]);

export function renderInline(
  text: string,
  prefix: string,
  onWikiLink?: (title: string) => void,
  isWikiLinkResolved?: (title: string) => boolean,
): ReactNode[] {
  const nodes: ReactNode[] = [];
  const re = new RegExp(INLINE_PATTERN.source, "g");
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = re.exec(text)) !== null) {
    if (match.index > lastIndex) nodes.push(text.slice(lastIndex, match.index));
    const token = match[0];
    const key = `${prefix}-${match.index}`;
    if (token.startsWith("`") && token.endsWith("`")) {
      nodes.push(
        <code key={key} className="rounded-md border border-[var(--line)] bg-[var(--surface-alt)] px-1.5 py-0.5 font-mono-code text-[0.86em] text-[var(--fg)]">
          {token.slice(1, -1)}
        </code>,
      );
    } else if (token.startsWith("[[") && token.endsWith("]]")) {
      const target = token.slice(2, -2).trim();
      if (target && onWikiLink) {
        const resolved = isWikiLinkResolved ? isWikiLinkResolved(target) : true;
        nodes.push(
          <button
            key={key} type="button" onClick={() => onWikiLink(target)}
            title={resolved ? `Open "${target}"` : "No matching resource"}
            className={resolved
              ? "cursor-pointer rounded px-0.5 text-[var(--accent)] underline decoration-[var(--accent)]/40 underline-offset-2 transition-colors hover:bg-[var(--accent-tint)] hover:decoration-[var(--accent)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring-edge)]"
              : "cursor-pointer rounded px-0.5 text-[var(--muted)] underline decoration-dashed decoration-[var(--line-strong)] underline-offset-2 transition-colors hover:bg-[var(--surface-alt)] hover:text-[var(--fg)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring-edge)]"}
          >
            {target}
          </button>,
        );
      } else {
        nodes.push(
          <span key={key} className="rounded bg-[var(--surface-alt)] px-1 py-0.5 text-[0.94em] text-[var(--fg)]/85">
            {target || token}
          </span>,
        );
      }
    } else if (token.startsWith("[")) {
      const linkMatch = LINK_TOKEN_RE.exec(token);
      if (linkMatch) {
        nodes.push(
          <a
            key={key}
            href={linkMatch[2]}
            target="_blank"
            rel="noopener noreferrer"
            className="text-[var(--accent)] underline decoration-[var(--accent)]/40 underline-offset-2 transition-colors hover:decoration-[var(--accent)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring-edge)]"
          >
            {linkMatch[1]}
          </a>,
        );
      } else {
        nodes.push(token);
      }
    } else if (token.startsWith("~~") && token.endsWith("~~")) {
      nodes.push(
        <del key={key} className="text-[var(--muted)] line-through decoration-[var(--muted)]/70">
          {renderInline(token.slice(2, -2), key, onWikiLink, isWikiLinkResolved)}
        </del>,
      );
    } else if (token.startsWith("**") && token.endsWith("**")) {
      nodes.push(
        <strong key={key} className="font-semibold text-[var(--fg)]">
          {renderInline(token.slice(2, -2), key, onWikiLink, isWikiLinkResolved)}
        </strong>,
      );
    } else if (token.startsWith("*") && token.endsWith("*")) {
      nodes.push(
        <em key={key} className="italic">
          {renderInline(token.slice(1, -1), key, onWikiLink, isWikiLinkResolved)}
        </em>,
      );
    } else {
      nodes.push(token);
    }
    lastIndex = match.index + token.length;
  }

  if (lastIndex < text.length) nodes.push(text.slice(lastIndex));
  return nodes;
}

const startsBlock = (lines: string[], idx: number): boolean => {
  const line = lines[idx];
  return (
    line.trim().length === 0 || FENCE_RE.test(line) || HR_RE.test(line) ||
    HEADING_RE.test(line) || QUOTE_RE.test(line) || CHECK_RE.test(line) ||
    UL_RE.test(line) || OL_RE.test(line) || isTableStart(lines, idx)
  );
};

export function parseMarkdownBlocks(source: string): MarkdownBlock[] {
  const lines = source.split(/\r?\n/);
  const blocks: MarkdownBlock[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];
    if (!line.trim()) { i += 1; continue; }

    const fence = FENCE_RE.exec(line);
    if (fence) {
      const start = i;
      const codeLines: string[] = [];
      for (i += 1; i < lines.length && !/^\s*```\s*$/.test(lines[i]); i += 1) codeLines.push(lines[i]);
      if (i < lines.length) i += 1;
      blocks.push({ type: "code", lang: fence[1] ?? "", code: codeLines.join("\n"), key: start });
      continue;
    }
    if (HR_RE.test(line)) { blocks.push({ type: "hr", key: i }); i += 1; continue; }

    const h = HEADING_RE.exec(line);
    if (h) {
      blocks.push({ type: "heading", level: h[1].length as HeadingLevel, text: h[2], key: i });
      i += 1;
      continue;
    }
    const ck = CHECK_RE.exec(line);
    if (ck) {
      blocks.push({ type: "check", lineIndex: i, checked: ck[1].toLowerCase() === "x", text: ck[2], key: i });
      i += 1;
      continue;
    }
    if (isTableStart(lines, i)) {
      const start = i;
      const headers = splitTableRow(lines[i]);
      const alignments = parseTableAlignments(lines[i + 1]);
      const rows: string[][] = [];
      for (i += 2; i < lines.length && lines[i].trim() && lines[i].includes("|"); i += 1) {
        const parsed = splitTableRow(lines[i]);
        rows.push(Array.from({ length: headers.length }, (_v, c) => parsed[c] ?? ""));
      }
      blocks.push({ type: "table", headers, alignments, rows, key: start });
      continue;
    }
    if (QUOTE_RE.test(line)) {
      const start = i;
      const quoteLines: string[] = [];
      while (i < lines.length) {
        const m = QUOTE_RE.exec(lines[i]);
        if (!m) break;
        quoteLines.push(m[1]);
        i += 1;
      }
      blocks.push({ type: "blockquote", lines: quoteLines, key: start });
      continue;
    }
    if (UL_RE.test(line) || OL_RE.test(line)) {
      const start = i;
      const ordered = OL_RE.test(line);
      const itemRe = ordered ? OL_RE : UL_RE;
      const items: string[] = [];
      while (i < lines.length) {
        if (!ordered && CHECK_RE.test(lines[i])) break;
        const m = itemRe.exec(lines[i]);
        if (!m) break;
        items.push(m[1]);
        i += 1;
      }
      blocks.push({ type: ordered ? "ol" : "ul", items, key: start });
      continue;
    }
    const start = i;
    const pLines: string[] = [];
    while (i < lines.length && !startsBlock(lines, i)) { pLines.push(lines[i]); i += 1; }
    blocks.push({ type: "p", lines: pLines, key: start });
  }
  return blocks;
}

export function toggleCheckboxLine(source: string, lineIndex: number): string {
  const eol = source.includes("\r\n") ? "\r\n" : "\n";
  const lines = source.split(/\r?\n/);
  const target = lines[lineIndex];
  if (typeof target !== "string") return source;
  lines[lineIndex] = target.replace(
    /^(\s*[-*+]\s+\[)([ xX])(\]\s+)/,
    (_all, pre: string, mark: string, post: string) =>
      `${pre}${mark.trim().toLowerCase() === "x" ? " " : "x"}${post}`,
  );
  return lines.join(eol);
}

export function MarkdownCodeBlock({ lang, code, copied, onCopy }: {
  lang: string; code: string; copied: boolean; onCopy: () => void;
}) {
  return (
    <div className="overflow-hidden rounded-xl border border-[var(--line)] bg-[var(--surface-alt)]">
      <div className="flex items-center justify-between gap-2 border-b border-[var(--hairline)] px-3.5 py-1.5">
        <span className="font-mono-code text-[11.5px] font-medium tracking-[0.02em] text-[var(--muted)]">{lang}</span>
        <button
          type="button"
          onClick={onCopy}
          aria-label={copied ? "Code copied" : "Copy code"}
          className="js-btn-ghost js-press inline-flex h-7 cursor-pointer items-center gap-1 rounded-md px-2 text-[11.5px] font-medium text-[var(--muted)] hover:text-[var(--fg)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring-edge)]"
        >
          {copied ? (<><Check className="js-copy-pop h-3.5 w-3.5 text-[var(--ok)]" strokeWidth={2.2} /><span className="text-[var(--ok)]">Copied</span></>) : (<><Copy className="h-3.5 w-3.5" strokeWidth={1.8} /><span>Copy</span></>)}
        </button>
      </div>
      <pre className="overflow-x-auto px-4 py-3 font-mono-code text-[13.5px] leading-[1.6] text-[var(--fg)]">
        <code data-lang={lang || undefined}>{code}</code>
      </pre>
    </div>
  );
}
