import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { Check } from "lucide-react";
import { SlidingSegmentedControl, type SegmentedOption } from "../shared/SlidingSegmentedControl";

export interface ResourceMarkdownEditorProps {
  content: string;
  onChange: (nextContent: string) => void;
  kind?: "note" | "pdf";
  fileSizeLabel?: string;
  initialMode?: "read" | "edit";
}

type EditorMode = "read" | "edit";

type Block =
  | { type: "heading"; level: 1 | 2 | 3; text: string; key: number }
  | { type: "hr"; key: number }
  | { type: "code"; lang: string; code: string; key: number }
  | { type: "blockquote"; lines: string[]; key: number }
  | { type: "check"; lineIndex: number; checked: boolean; text: string; key: number }
  | { type: "ul" | "ol"; items: string[]; key: number }
  | { type: "p"; lines: string[]; key: number };

const MODE_OPTIONS: ReadonlyArray<SegmentedOption<EditorMode>> = [
  { id: "read", label: "Read" },
  { id: "edit", label: "Edit" },
];

const CHECK_RE = /^\s*[-*+]\s+\[([ xX])\]\s+(.*)$/;
const UL_RE = /^\s*[-*+]\s+(.*)$/;
const OL_RE = /^\s*\d+[.)]\s+(.*)$/;
const HEADING_RE = /^(#{1,3})\s+(.*)$/;
const HR_RE = /^\s*(?:[-*_]\s*){3,}$/;
const FENCE_RE = /^\s*```([\w-]*)\s*$/;
const QUOTE_RE = /^\s*>\s?(.*)$/;
const INLINE_PATTERN = /(`[^`]+`|\*\*[^*]+\*\*|\*[^*\n]+\*)/g;

const HEADING_CLS: Record<1 | 2 | 3, string> = {
  1: "pt-1 text-[26px] font-semibold leading-[1.2] tracking-[-0.025em]",
  2: "pt-3 text-[20px] font-semibold leading-[1.3] tracking-[-0.018em]",
  3: "pt-2 text-[17px] font-semibold leading-[1.4] tracking-[-0.012em]",
};

function renderInline(text: string, prefix: string): ReactNode[] {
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
    } else if (token.startsWith("**") && token.endsWith("**")) {
      nodes.push(<strong key={key} className="font-semibold text-[var(--fg)]">{renderInline(token.slice(2, -2), key)}</strong>);
    } else if (token.startsWith("*") && token.endsWith("*")) {
      nodes.push(<em key={key} className="italic">{renderInline(token.slice(1, -1), key)}</em>);
    } else {
      nodes.push(token);
    }
    lastIndex = match.index + token.length;
  }

  if (lastIndex < text.length) nodes.push(text.slice(lastIndex));
  return nodes;
}

const startsBlock = (line: string): boolean =>
  line.trim().length === 0 || FENCE_RE.test(line) || HR_RE.test(line) ||
  HEADING_RE.test(line) || QUOTE_RE.test(line) || CHECK_RE.test(line) ||
  UL_RE.test(line) || OL_RE.test(line);

function parseMarkdownBlocks(source: string): Block[] {
  const lines = source.split(/\r?\n/);
  const blocks: Block[] = [];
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
    if (h) { blocks.push({ type: "heading", level: h[1].length as 1 | 2 | 3, text: h[2], key: i }); i += 1; continue; }

    const ck = CHECK_RE.exec(line);
    if (ck) { blocks.push({ type: "check", lineIndex: i, checked: ck[1].toLowerCase() === "x", text: ck[2], key: i }); i += 1; continue; }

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
    while (i < lines.length && !startsBlock(lines[i])) { pLines.push(lines[i]); i += 1; }
    blocks.push({ type: "p", lines: pLines, key: start });
  }
  return blocks;
}

function toggleCheckboxLine(source: string, lineIndex: number): string {
  const eol = source.includes("\r\n") ? "\r\n" : "\n";
  const lines = source.split(/\r?\n/);
  const target = lines[lineIndex];
  if (typeof target !== "string") return source;
  lines[lineIndex] = target.replace(/^(\s*[-*+]\s+\[)([ xX])(\]\s+)/, (_all, pre: string, mark: string, post: string) =>
    `${pre}${mark.trim().toLowerCase() === "x" ? " " : "x"}${post}`,
  );
  return lines.join(eol);
}

export function ResourceMarkdownEditor({
  content,
  onChange,
  kind = "note",
  fileSizeLabel,
  initialMode = "read",
}: ResourceMarkdownEditorProps) {
  const [mode, setMode] = useState<EditorMode>(initialMode);
  const [draft, setDraft] = useState<string>(content);
  const onChangeRef = useRef(onChange);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingRef = useRef<string | null>(null);
  const lastCommittedRef = useRef<string>(content);
  onChangeRef.current = onChange;

  const flushPending = useCallback(() => {
    if (timerRef.current !== null) { clearTimeout(timerRef.current); timerRef.current = null; }
    if (pendingRef.current !== null) {
      const value = pendingRef.current;
      pendingRef.current = null;
      if (value !== lastCommittedRef.current) {
        lastCommittedRef.current = value;
        onChangeRef.current(value);
      }
    }
  }, []);

  useEffect(() => {
    if (content !== lastCommittedRef.current && pendingRef.current === null) {
      lastCommittedRef.current = content;
      setDraft(content);
    }
  }, [content]);
  useEffect(() => flushPending, [flushPending]);

  const handleDraftChange = (nextValue: string) => {
    setDraft(nextValue);
    pendingRef.current = nextValue;
    if (timerRef.current !== null) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(flushPending, 180);
  };
  const handleModeChange = (nextMode: EditorMode) => {
    if (nextMode === mode) return;
    if (mode === "edit") flushPending();
    setMode(nextMode);
  };
  const handleToggleCheckbox = (lineIndex: number) => {
    const nextValue = toggleCheckboxLine(draft, lineIndex);
    setDraft(nextValue);
    pendingRef.current = null;
    if (timerRef.current !== null) { clearTimeout(timerRef.current); timerRef.current = null; }
    lastCommittedRef.current = nextValue;
    onChangeRef.current(nextValue);
  };

  const blocks = useMemo(() => parseMarkdownBlocks(draft), [draft]);
  const words = useMemo(() => (draft.trim() ? draft.trim().split(/\s+/).length : 0), [draft]);
  const shiftStyle = { "--tab-shift": mode === "edit" ? "8px" : "-8px" } as CSSProperties;
  const metaText = kind === "pdf" && fileSizeLabel ? fileSizeLabel : `${words} ${words === 1 ? "word" : "words"}`;

  return (
    <div className="mx-auto flex w-full max-w-[68ch] flex-col gap-5">
      <div className="flex items-center justify-between gap-3">
        <SlidingSegmentedControl options={MODE_OPTIONS} value={mode} onChange={handleModeChange} ariaLabel="Document mode" className="h-7" buttonClassName="h-full px-3 py-0.5 text-[12.5px]" />
        <span className="tabular-nums text-[12.5px] text-[var(--muted)]">{metaText}</span>
      </div>

      <div className="w-full rounded-2xl border border-[var(--line)] bg-[var(--surface)] px-6 py-7 shadow-[var(--shadow-card)] sm:px-10 sm:py-9">
        <div key={mode} style={shiftStyle} className="js-tab-glide w-full">
          {mode === "read" ? (
            blocks.length === 0 ? (
              <p className="text-[16.5px] leading-[1.72] text-[var(--muted)]">Empty document.</p>
            ) : (
              <article className="space-y-4 text-[16.5px] leading-[1.72] text-[var(--fg)]">
                {blocks.map((block) => {
                  if (block.type === "heading") {
                    const Tag = (`h${block.level}`) as "h1" | "h2" | "h3";
                    return <Tag key={block.key} className={HEADING_CLS[block.level]}>{renderInline(block.text, `h${block.level}-${block.key}`)}</Tag>;
                  }
                  if (block.type === "hr") return <hr key={block.key} className="my-6 border-0 border-t border-[var(--line)]" />;
                  if (block.type === "code") {
                    return (
                      <pre key={block.key} className="overflow-x-auto rounded-xl border border-[var(--line)] bg-[var(--surface-alt)] px-4 py-3 font-mono-code text-[13.5px] leading-[1.6] text-[var(--fg)]">
                        <code data-lang={block.lang || undefined}>{block.code}</code>
                      </pre>
                    );
                  }
                  if (block.type === "blockquote") {
                    return (
                      <blockquote key={block.key} className="border-l-2 border-[var(--line-strong)] pl-4 italic text-[var(--muted)]">
                        {block.lines.map((ln, idx) => <p key={idx} className={idx > 0 ? "mt-1.5" : undefined}>{renderInline(ln, `bq-${block.key}-${idx}`)}</p>)}
                      </blockquote>
                    );
                  }
                  if (block.type === "check") {
                    const boxCls = block.checked
                      ? "border-[var(--fg)] bg-[var(--fg)] text-[var(--surface)]"
                      : "border-[var(--line-strong)] bg-[var(--surface)] group-hover:border-[var(--fg)]";
                    return (
                      <div key={block.key} className="flex items-start gap-1.5">
                        <button
                          type="button"
                          role="checkbox"
                          aria-checked={block.checked}
                          aria-label={block.text}
                          onClick={() => handleToggleCheckbox(block.lineIndex)}
                          className="js-press group -ml-[5px] flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-md bg-transparent focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring-edge)]"
                        >
                          <span className={`flex h-[18px] w-[18px] items-center justify-center rounded-[5px] border transition-colors ${boxCls}`}>
                            {block.checked && <Check className="h-3 w-3" strokeWidth={2.6} />}
                          </span>
                        </button>
                        <span className={`js-strikethrough-line min-w-0 flex-1 ${block.checked ? "text-[var(--muted)]" : "text-[var(--fg)]"}`} data-done={block.checked ? "true" : "false"}>
                          {renderInline(block.text, `ck-${block.key}`)}
                        </span>
                      </div>
                    );
                  }
                  if (block.type === "ul" || block.type === "ol") {
                    const Tag = block.type;
                    const listCls = block.type === "ol" ? "list-decimal space-y-1.5 pl-6 marker:tabular-nums marker:text-[var(--muted)]" : "list-disc space-y-1.5 pl-6 marker:text-[var(--muted)]";
                    return <Tag key={block.key} className={listCls}>{block.items.map((item, idx) => <li key={idx}>{renderInline(item, `${block.type}-${block.key}-${idx}`)}</li>)}</Tag>;
                  }
                  if (block.type !== "p") return null;
                  return <p key={block.key}>{block.lines.map((ln, idx) => <span key={idx}>{idx > 0 && <br />}{renderInline(ln, `p-${block.key}-${idx}`)}</span>)}</p>;
                })}
              </article>
            )
          ) : (
            <textarea
              value={draft}
              onChange={(e) => handleDraftChange(e.target.value)}
              onBlur={flushPending}
              aria-label="Document markdown editor"
              spellCheck={false}
              className="min-h-[60vh] w-full resize-none rounded-lg border-0 bg-transparent p-0 font-mono-code text-[14px] leading-[1.72] text-[var(--fg)] outline-none focus:outline-none focus:shadow-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring-edge)]"
            />
          )}
        </div>
      </div>
    </div>
  );
}
