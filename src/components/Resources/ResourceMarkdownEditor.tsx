import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { Check } from "lucide-react";
import { AnimatedBanner } from "../shared/AnimatedBanner";
import { SlidingSegmentedControl, type SegmentedOption } from "../shared/SlidingSegmentedControl";
import { isPdfMastheadLine } from "./resourceHelpers";
import {
  HEADING_CLS,
  MarkdownCodeBlock,
  parseMarkdownBlocks,
  renderInline,
  toggleCheckboxLine,
} from "./markdownHelpers";

export interface ResourceMarkdownEditorProps {
  content: string;
  onChange: (nextContent: string) => void;
  kind?: "note" | "pdf";
  fileSizeLabel?: string;
  initialMode?: "read" | "edit";
}

type EditorMode = "read" | "edit";

const MODE_OPTIONS: ReadonlyArray<SegmentedOption<EditorMode>> = [
  { id: "read", label: "Read" },
  { id: "edit", label: "Edit" },
];

export function ResourceMarkdownEditor({
  content,
  onChange,
  kind = "note",
  fileSizeLabel,
  initialMode = "read",
}: ResourceMarkdownEditorProps) {
  const [mode, setMode] = useState<EditorMode>(initialMode);
  const [hasToggledMode, setHasToggledMode] = useState(false);
  const [draft, setDraft] = useState<string>(content);
  const [copiedCodeKey, setCopiedCodeKey] = useState<number | null>(null);
  const [showSaved, setShowSaved] = useState(false);

  const onChangeRef = useRef(onChange);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const savedTimerRef = useRef<number | null>(null);
  const copyTimerRef = useRef<number | null>(null);
  const pendingRef = useRef<string | null>(null);
  const lastCommittedRef = useRef<string>(content);
  const mountedRef = useRef(true);
  onChangeRef.current = onChange;

  const triggerSaved = useCallback(() => {
    if (!mountedRef.current) return;
    setShowSaved(true);
    if (savedTimerRef.current !== null) window.clearTimeout(savedTimerRef.current);
    savedTimerRef.current = window.setTimeout(() => {
      savedTimerRef.current = null;
      if (mountedRef.current) setShowSaved(false);
    }, 1600);
  }, []);

  const flushPending = useCallback(
    (silent = false) => {
      if (timerRef.current !== null) {
        clearTimeout(timerRef.current);
        timerRef.current = null;
      }
      if (pendingRef.current !== null) {
        const value = pendingRef.current;
        pendingRef.current = null;
        if (value !== lastCommittedRef.current) {
          lastCommittedRef.current = value;
          onChangeRef.current(value);
          if (!silent) triggerSaved();
        }
      }
    },
    [triggerSaved],
  );

  useEffect(() => {
    if (content !== lastCommittedRef.current && pendingRef.current === null) {
      lastCommittedRef.current = content;
      setDraft(content);
    }
  }, [content]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      flushPending(true);
      if (savedTimerRef.current !== null) window.clearTimeout(savedTimerRef.current);
      if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
    };
  }, [flushPending]);

  const handleDraftChange = (nextValue: string) => {
    setDraft(nextValue);
    pendingRef.current = nextValue;
    if (timerRef.current !== null) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => flushPending(false), 180);
  };

  const handleModeChange = (nextMode: EditorMode) => {
    if (nextMode === mode) return;
    if (mode === "edit") flushPending(false);
    setHasToggledMode(true);
    setMode(nextMode);
  };

  const handleToggleCheckbox = (lineIndex: number) => {
    const nextValue = toggleCheckboxLine(draft, lineIndex);
    setDraft(nextValue);
    pendingRef.current = null;
    if (timerRef.current !== null) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    lastCommittedRef.current = nextValue;
    onChangeRef.current(nextValue);
    triggerSaved();
  };

  const handleCopyCode = (blockKey: number, code: string) => {
    if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
      void navigator.clipboard.writeText(code).catch(() => {});
    }
    setCopiedCodeKey(blockKey);
    if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
    copyTimerRef.current = window.setTimeout(() => {
      copyTimerRef.current = null;
      if (mountedRef.current) setCopiedCodeKey(null);
    }, 1600);
  };

  const blocks = useMemo(() => parseMarkdownBlocks(draft), [draft]);
  const pdfMasthead = useMemo(() => {
    if (kind !== "pdf" || blocks.length === 0) return null;
    const first = blocks[0];
    if (first.type !== "p" || first.lines.length !== 1) return null;
    const candidate = first.lines[0].trim();
    return isPdfMastheadLine(candidate) ? candidate : null;
  }, [kind, blocks]);
  const renderedBlocks = pdfMasthead ? blocks.slice(1) : blocks;
  const words = useMemo(() => (draft.trim() ? draft.trim().split(/\s+/).length : 0), [draft]);
  const shiftStyle = hasToggledMode
    ? ({ "--tab-shift": mode === "edit" ? "8px" : "-8px" } as CSSProperties)
    : undefined;
  const metaText = kind === "pdf" && fileSizeLabel ? fileSizeLabel : `${words} ${words === 1 ? "word" : "words"}`;

  return (
    <div className="mx-auto flex w-full max-w-[68ch] flex-col gap-5">
      <div className="flex items-center justify-between gap-3">
        <SlidingSegmentedControl
          options={MODE_OPTIONS}
          value={mode}
          onChange={handleModeChange}
          ariaLabel="Document mode"
          className="h-7"
          buttonClassName="h-full px-3 py-0.5 text-[12.5px]"
        />
        <div className="flex items-center gap-2.5 text-[12.5px] text-[var(--muted)]">
          <AnimatedBanner
            show={showSaved}
            bannerKey="md-saved"
            variant="pill"
            role="status"
            className="inline-flex items-center gap-1 text-[12px] font-medium text-[var(--ok)]"
          >
            <Check className="h-3 w-3" strokeWidth={2.3} />
            <span>Saved</span>
          </AnimatedBanner>
          <span className="tabular-nums">{metaText}</span>
        </div>
      </div>

      <div className="w-full rounded-2xl border border-[var(--line)] bg-[var(--surface)] px-6 py-7 shadow-[var(--shadow-card)] sm:px-10 sm:py-9">
        <div key={mode} style={shiftStyle} className={hasToggledMode ? "js-tab-glide w-full" : "w-full"}>
          {mode === "read" ? (
            blocks.length === 0 ? (
              <p className="text-[16.5px] leading-[1.72] text-[var(--muted)]">Empty document.</p>
            ) : (
              <article className="space-y-4 text-[16.5px] leading-[1.72] text-[var(--fg)]">
                {pdfMasthead && (
                  <div className="mb-2 border-b-[1.5px] border-[var(--rule-ink)] pb-2.5">
                    <p className="text-[12px] font-semibold tracking-[0.06em] uppercase text-[var(--muted)]">
                      {pdfMasthead}
                    </p>
                  </div>
                )}
                {renderedBlocks.map((block) => {
                  if (block.type === "heading") {
                    const Tag = `h${block.level}` as "h1" | "h2" | "h3";
                    return (
                      <Tag key={block.key} className={HEADING_CLS[block.level]}>
                        {renderInline(block.text, `h${block.level}-${block.key}`)}
                      </Tag>
                    );
                  }
                  if (block.type === "hr") {
                    return <hr key={block.key} className="my-6 border-0 border-t border-[var(--line)]" />;
                  }
                  if (block.type === "code") {
                    return (
                      <MarkdownCodeBlock
                        key={block.key}
                        lang={block.lang}
                        code={block.code}
                        copied={copiedCodeKey === block.key}
                        onCopy={() => handleCopyCode(block.key, block.code)}
                      />
                    );
                  }
                  if (block.type === "blockquote") {
                    return (
                      <blockquote key={block.key} className="border-l-2 border-[var(--line-strong)] pl-4 italic text-[var(--muted)]">
                        {block.lines.map((ln, idx) => (
                          <p key={idx} className={idx > 0 ? "mt-1.5" : undefined}>
                            {renderInline(ln, `bq-${block.key}-${idx}`)}
                          </p>
                        ))}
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
                            {block.checked && <Check className="js-copy-pop h-3 w-3" strokeWidth={2.6} />}
                          </span>
                        </button>
                        <span
                          className={`js-strikethrough-line min-w-0 flex-1 ${block.checked ? "text-[var(--muted)]" : "text-[var(--fg)]"}`}
                          data-done={block.checked ? "true" : "false"}
                        >
                          {renderInline(block.text, `ck-${block.key}`)}
                        </span>
                      </div>
                    );
                  }
                  if (block.type === "ul" || block.type === "ol") {
                    const Tag = block.type;
                    const listCls =
                      block.type === "ol"
                        ? "list-decimal space-y-1.5 pl-6 marker:tabular-nums marker:text-[var(--muted)]"
                        : "list-disc space-y-1.5 pl-6 marker:text-[var(--muted)]";
                    return (
                      <Tag key={block.key} className={listCls}>
                        {block.items.map((item, idx) => (
                          <li key={idx}>{renderInline(item, `${block.type}-${block.key}-${idx}`)}</li>
                        ))}
                      </Tag>
                    );
                  }
                  if (block.type !== "p") return null;
                  return (
                    <p key={block.key}>
                      {block.lines.map((ln, idx) => (
                        <span key={idx}>
                          {idx > 0 && <br />}
                          {renderInline(ln, `p-${block.key}-${idx}`)}
                        </span>
                      ))}
                    </p>
                  );
                })}
              </article>
            )
          ) : (
            <textarea
              value={draft}
              onChange={(e) => handleDraftChange(e.target.value)}
              onBlur={() => flushPending(false)}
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
