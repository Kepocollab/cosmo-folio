import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent } from "react";
import { Check } from "lucide-react";
import type { ResourceItem } from "../../types";
import { AnimatedBanner } from "../shared/AnimatedBanner";
import { SlidingSegmentedControl, type SegmentedOption } from "../shared/SlidingSegmentedControl";
import { isPdfMastheadLine } from "./resourceHelpers";
import { HEADING_CLS, MarkdownCodeBlock, parseMarkdownBlocks, renderInline, toggleCheckboxLine } from "./markdownHelpers";
import { WikiLinkPopover, useWikiAutocomplete } from "./WikiLinkPopover";

export interface ResourceMarkdownEditorProps {
  resourceId?: string;
  allResources?: ResourceItem[];
  content: string;
  onChange: (nextContent: string) => boolean | void;
  kind?: "note" | "pdf";
  fileSizeLabel?: string;
  docLabel?: string;
  initialMode?: "read" | "edit";
  onWikiLink?: (title: string) => void;
  isWikiLinkResolved?: (title: string) => boolean;
}

type EditorMode = "read" | "edit";
const MODE_OPTIONS: ReadonlyArray<SegmentedOption<EditorMode>> = [{ id: "read", label: "Read" }, { id: "edit", label: "Edit" }];

function applyTabIndent(el: HTMLTextAreaElement, outdent: boolean): { value: string; start: number; end: number } {
  const { value, selectionStart: s, selectionEnd: e } = el;
  if (s === e && !outdent) {
    return { value: `${value.slice(0, s)}  ${value.slice(e)}`, start: s + 2, end: s + 2 };
  }
  const lineStart = value.lastIndexOf("\n", Math.max(0, s - 1)) + 1;
  const lineEndIdx = value.indexOf("\n", e);
  const blockEnd = lineEndIdx === -1 ? value.length : lineEndIdx;
  const lines = value.slice(lineStart, blockEnd).split("\n");
  let firstDelta = 0;
  let totalDelta = 0;
  const nextLines = lines.map((ln, idx) => {
    if (outdent) {
      const removed = ln.startsWith("  ") ? 2 : ln.startsWith(" ") || ln.startsWith("\t") ? 1 : 0;
      if (idx === 0) firstDelta = -removed;
      totalDelta -= removed;
      return ln.slice(removed);
    }
    if (idx === 0) firstDelta = 2;
    totalDelta += 2;
    return `  ${ln}`;
  });
  return {
    value: `${value.slice(0, lineStart)}${nextLines.join("\n")}${value.slice(blockEnd)}`,
    start: Math.max(lineStart, s + firstDelta),
    end: Math.max(lineStart, e + totalDelta),
  };
}

export function ResourceMarkdownEditor({
  resourceId, allResources, content, onChange, kind = "note", fileSizeLabel, docLabel, initialMode = "read", onWikiLink, isWikiLinkResolved,
}: ResourceMarkdownEditorProps) {
  const [mode, setMode] = useState<EditorMode>(initialMode);
  const [hasToggledMode, setHasToggledMode] = useState(false);
  const [draft, setDraft] = useState<string>(content);
  const [copiedCodeKey, setCopiedCodeKey] = useState<number | null>(null);
  const [showSaved, setShowSaved] = useState(false);
  const [saveFailed, setSaveFailed] = useState(false);

  const onChangeRef = useRef(onChange);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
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
    savedTimerRef.current = window.setTimeout(() => { savedTimerRef.current = null; if (mountedRef.current) setShowSaved(false); }, 1600);
  }, []);

  const flushPending = useCallback((silent = false) => {
    if (timerRef.current !== null) { clearTimeout(timerRef.current); timerRef.current = null; }
    if (pendingRef.current !== null) {
      const value = pendingRef.current;
      pendingRef.current = null;
      if (value !== lastCommittedRef.current) {
        if (onChangeRef.current(value) === false) {
          pendingRef.current = value;
          if (!silent && mountedRef.current) { setShowSaved(false); setSaveFailed(true); }
          return;
        }
        lastCommittedRef.current = value;
        if (mountedRef.current) setSaveFailed(false);
        if (!silent) triggerSaved();
      }
    }
  }, [triggerSaved]);

  useEffect(() => {
    if (content !== lastCommittedRef.current && pendingRef.current === null) {
      lastCommittedRef.current = content;
      setDraft(content);
    }
  }, [content]);

  useEffect(() => {
    mountedRef.current = true;
    const onBeforeUnload = () => flushPending(true);
    const onVisibilityChange = () => { if (document.visibilityState === "hidden") flushPending(true); };
    window.addEventListener("beforeunload", onBeforeUnload);
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => {
      mountedRef.current = false;
      window.removeEventListener("beforeunload", onBeforeUnload);
      document.removeEventListener("visibilitychange", onVisibilityChange);
      flushPending(true);
      if (savedTimerRef.current !== null) window.clearTimeout(savedTimerRef.current);
      if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
    };
  }, [flushPending]);

  const didAutoFocusRef = useRef(false);
  useEffect(() => {
    if (initialMode === "edit" && !didAutoFocusRef.current && textareaRef.current) {
      didAutoFocusRef.current = true;
      textareaRef.current.focus();
      const len = textareaRef.current.value.length;
      textareaRef.current.setSelectionRange(len, len);
    }
  }, [initialMode]);

  const handleDraftChange = (nextValue: string) => {
    setDraft(nextValue);
    pendingRef.current = nextValue;
    if (timerRef.current !== null) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => flushPending(false), 180);
  };

  const wiki = useWikiAutocomplete({ draft, allResources, resourceId, textareaRef, onApplyText: handleDraftChange });

  const handleTextareaKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (wiki.handleKeyDown(e)) return;
    if (e.key !== "Tab") return;
    e.preventDefault();
    const el = e.currentTarget;
    const result = applyTabIndent(el, e.shiftKey);
    handleDraftChange(result.value);
    window.requestAnimationFrame(() => { el.setSelectionRange(result.start, result.end); });
  };

  const handleModeChange = (nextMode: EditorMode) => {
    if (nextMode === mode) return;
    if (mode === "edit") { wiki.close(); flushPending(false); }
    setHasToggledMode(true);
    setMode(nextMode);
  };

  const handleToggleCheckbox = (lineIndex: number) => {
    const nextValue = toggleCheckboxLine(draft, lineIndex);
    if (timerRef.current !== null) { clearTimeout(timerRef.current); timerRef.current = null; }
    if (onChangeRef.current(nextValue) === false) {
      if (mountedRef.current) { setShowSaved(false); setSaveFailed(true); }
      return;
    }
    setDraft(nextValue);
    pendingRef.current = null;
    lastCommittedRef.current = nextValue;
    setSaveFailed(false);
    triggerSaved();
  };

  const handleCopyCode = (blockKey: number, code: string) => {
    if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) void navigator.clipboard.writeText(code).catch(() => {});
    setCopiedCodeKey(blockKey);
    if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
    copyTimerRef.current = window.setTimeout(() => { copyTimerRef.current = null; if (mountedRef.current) setCopiedCodeKey(null); }, 1600);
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
  const shiftStyle = hasToggledMode ? ({ "--tab-shift": mode === "edit" ? "8px" : "-8px" } as CSSProperties) : undefined;
  const metaText = kind === "pdf" && fileSizeLabel ? fileSizeLabel : `${words} ${words === 1 ? "word" : "words"}`;

  return (
    <div className="mx-auto flex w-full max-w-[68ch] flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex items-center gap-2.5">
          <SlidingSegmentedControl options={MODE_OPTIONS} value={mode} onChange={handleModeChange} ariaLabel="Document mode" className="h-7" buttonClassName="h-full px-3 py-0.5 text-[12.5px]" />
          {docLabel && (
            <span className="rounded-full border border-[var(--line)] bg-[var(--surface-alt)] px-2.5 py-0.5 text-[11.5px] font-medium text-[var(--muted)]">
              {docLabel}
            </span>
          )}
        </div>
        <div className="flex items-center gap-2.5 text-[12.5px] text-[var(--muted)]">
          <AnimatedBanner show={saveFailed} bannerKey="md-save-failed" variant="pill" role="alert" className="inline-flex items-center gap-1 text-[12px] font-medium text-[var(--danger)]">
            <span>Save failed</span>
          </AnimatedBanner>
          <AnimatedBanner show={showSaved && !saveFailed} bannerKey="md-saved" variant="pill" role="status" className="inline-flex items-center gap-1 text-[12px] font-medium text-[var(--ok)]">
            <Check className="h-3 w-3" strokeWidth={2.3} /><span>Saved</span>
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
                    <p className="text-[12px] font-semibold tracking-[0.06em] uppercase text-[var(--muted)]">{pdfMasthead}</p>
                  </div>
                )}
                {renderedBlocks.map((block) => {
                  if (block.type === "heading") {
                    const Tag = `h${block.level}` as "h1" | "h2" | "h3" | "h4" | "h5" | "h6";
                    return <Tag key={block.key} className={HEADING_CLS[block.level]}>{renderInline(block.text, `h${block.level}-${block.key}`, onWikiLink, isWikiLinkResolved)}</Tag>;
                  }
                  if (block.type === "hr") return <hr key={block.key} className="my-6 border-0 border-t border-[var(--line)]" />;
                  if (block.type === "code") return <MarkdownCodeBlock key={block.key} lang={block.lang} code={block.code} copied={copiedCodeKey === block.key} onCopy={() => handleCopyCode(block.key, block.code)} />;
                  if (block.type === "blockquote") {
                    return (
                      <blockquote key={block.key} className="border-l-2 border-[var(--line-strong)] pl-4 italic text-[var(--muted)]">
                        {block.lines.map((ln, idx) => <p key={idx} className={idx > 0 ? "mt-1.5" : undefined}>{renderInline(ln, `bq-${block.key}-${idx}`, onWikiLink, isWikiLinkResolved)}</p>)}
                      </blockquote>
                    );
                  }
                  if (block.type === "table") {
                    return (
                      <div key={block.key} className="overflow-x-auto rounded-xl border border-[var(--line)]">
                        <table className="w-full border-collapse text-[14px] leading-[1.5]">
                          <thead className="border-b border-[var(--line)] bg-[var(--surface-alt)]">
                            <tr>{block.headers.map((h, ci) => <th key={ci} style={{ textAlign: block.alignments[ci] ?? "left" }} className="border-r border-[var(--line)] px-3 py-2 font-semibold last:border-r-0">{renderInline(h, `th-${block.key}-${ci}`, onWikiLink, isWikiLinkResolved)}</th>)}</tr>
                          </thead>
                          <tbody className="divide-y divide-[var(--line)]">
                            {block.rows.map((r, ri) => <tr key={ri}>{r.map((c, ci) => <td key={ci} style={{ textAlign: block.alignments[ci] ?? "left" }} className="border-r border-[var(--line)] px-3 py-2 last:border-r-0">{renderInline(c, `td-${block.key}-${ri}-${ci}`, onWikiLink, isWikiLinkResolved)}</td>)}</tr>)}
                          </tbody>
                        </table>
                      </div>
                    );
                  }
                  if (block.type === "check") {
                    const boxCls = block.checked ? "border-[var(--fg)] bg-[var(--fg)] text-[var(--surface)]" : "border-[var(--line-strong)] bg-[var(--surface)] group-hover:border-[var(--fg)]";
                    return (
                      <div key={block.key} className="flex items-start gap-1.5">
                        <button type="button" role="checkbox" aria-checked={block.checked} aria-label={block.text} onClick={() => handleToggleCheckbox(block.lineIndex)} className="js-press group -ml-[5px] flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-md bg-transparent focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring-edge)]">
                          <span className={`flex h-[18px] w-[18px] items-center justify-center rounded-[5px] border transition-colors ${boxCls}`}>{block.checked && <Check className="js-copy-pop h-3 w-3" strokeWidth={2.6} />}</span>
                        </button>
                        <span className={`js-strikethrough-line min-w-0 flex-1 ${block.checked ? "text-[var(--muted)]" : "text-[var(--fg)]"}`} data-done={block.checked ? "true" : "false"}>{renderInline(block.text, `ck-${block.key}`, onWikiLink, isWikiLinkResolved)}</span>
                      </div>
                    );
                  }
                  if (block.type === "ul" || block.type === "ol") {
                    const Tag = block.type;
                    const listCls = block.type === "ol" ? "list-decimal space-y-1.5 pl-6 marker:tabular-nums marker:text-[var(--muted)]" : "list-disc space-y-1.5 pl-6 marker:text-[var(--muted)]";
                    return <Tag key={block.key} className={listCls}>{block.items.map((item, idx) => <li key={idx}>{renderInline(item, `${block.type}-${block.key}-${idx}`, onWikiLink, isWikiLinkResolved)}</li>)}</Tag>;
                  }
                  if (block.type !== "p") return null;
                  return <p key={block.key}>{block.lines.map((ln, idx) => <span key={idx}>{idx > 0 && <br />}{renderInline(ln, `p-${block.key}-${idx}`, onWikiLink, isWikiLinkResolved)}</span>)}</p>;
                })}
              </article>
            )
          ) : (
            <div className="relative w-full">
              <textarea
                ref={textareaRef} value={draft}
                onChange={(e) => { handleDraftChange(e.target.value); wiki.sync(e.currentTarget); }}
                onClick={(e) => wiki.sync(e.currentTarget)}
                onKeyUp={(e) => { if (!["ArrowDown", "ArrowUp", "Enter", "Tab", "Escape"].includes(e.key)) wiki.sync(e.currentTarget); }}
                onKeyDown={handleTextareaKeyDown}
                onBlur={() => { wiki.close(); flushPending(false); }}
                aria-label="Document markdown editor" spellCheck={false} {...wiki.ariaProps}
                className="min-h-[60vh] w-full resize-none rounded-lg border-0 bg-transparent p-0 font-mono-code text-[14px] leading-[1.72] text-[var(--fg)] outline-none focus:outline-none focus:shadow-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring-edge)]"
              />
              {wiki.isOpen && (
                <WikiLinkPopover
                  listboxId={wiki.listboxId} candidates={wiki.candidates} activeIndex={wiki.activeIndex}
                  topOffset={wiki.topOffset} onHighlight={wiki.setActiveIndex} onSelect={wiki.select}
                />
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
