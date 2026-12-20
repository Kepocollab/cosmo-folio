import { useId, useMemo, useState, type KeyboardEvent, type RefObject } from "react";
import type { ResourceItem } from "../../types";
import { ResourceKindIcon } from "./ResourceCardMedia";
import {
  applyWikiCompletion,
  filterWikiCandidates,
  getWikiAutocompleteContext,
  type WikiAutocompleteContext,
} from "./wikiLinkHelpers";

export function applyTabIndent(el: HTMLTextAreaElement, outdent: boolean): { value: string; start: number; end: number } {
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

export interface UseWikiAutocompleteOptions {
  draft: string;
  allResources?: ResourceItem[];
  resourceId?: string;
  textareaRef: RefObject<HTMLTextAreaElement | null>;
  onApplyText: (nextValue: string) => void;
}

export function useWikiAutocomplete({
  draft,
  allResources,
  resourceId,
  textareaRef,
  onApplyText,
}: UseWikiAutocompleteOptions) {
  const [ctx, setCtx] = useState<WikiAutocompleteContext | null>(null);
  const [activeIndex, setActiveIndex] = useState(0);
  const [topOffset, setTopOffset] = useState(28);
  const listboxId = useId();

  const candidates = useMemo(
    () => (ctx && allResources ? filterWikiCandidates(allResources, ctx.query, resourceId) : []),
    [ctx, allResources, resourceId],
  );
  const isOpen = ctx !== null && candidates.length > 0;
  const clampedIndex = candidates.length > 0 ? Math.min(activeIndex, candidates.length - 1) : 0;

  const sync = (el: HTMLTextAreaElement) => {
    if (!allResources || allResources.length === 0) { setCtx(null); return; }
    const next = getWikiAutocompleteContext(el.value, el.selectionStart ?? el.value.length);
    setCtx(next);
    if (!next) return;
    setActiveIndex(0);
    const lineIdx = el.value.slice(0, next.start).split("\n").length - 1;
    setTopOffset(Math.min(Math.max(28, (lineIdx + 1) * 24 - el.scrollTop + 4), Math.max(28, el.clientHeight - 220)));
  };

  const close = () => setCtx(null);

  const select = (item: ResourceItem) => {
    if (!ctx) return;
    const result = applyWikiCompletion(draft, ctx, item.title);
    setCtx(null);
    onApplyText(result.value);
    window.requestAnimationFrame(() => {
      const el = textareaRef.current;
      if (el) { el.focus(); el.setSelectionRange(result.caret, result.caret); }
    });
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>): boolean => {
    if (!isOpen) return false;
    if (e.key === "ArrowDown") { e.preventDefault(); setActiveIndex((i) => (i + 1) % candidates.length); return true; }
    if (e.key === "ArrowUp") { e.preventDefault(); setActiveIndex((i) => (i - 1 + candidates.length) % candidates.length); return true; }
    if (e.key === "Enter" || e.key === "Tab") { e.preventDefault(); select(candidates[clampedIndex]); return true; }
    if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); setCtx(null); return true; }
    return false;
  };

  const ariaProps = allResources && allResources.length > 0
    ? {
        role: "combobox" as const,
        "aria-autocomplete": "list" as const,
        "aria-expanded": isOpen,
        "aria-controls": isOpen ? listboxId : undefined,
        "aria-activedescendant": isOpen ? `${listboxId}-opt-${clampedIndex}` : undefined,
      }
    : {};

  return { listboxId, candidates, isOpen, activeIndex: clampedIndex, topOffset, sync, close, select, handleKeyDown, setActiveIndex, ariaProps };
}

export interface WikiLinkPopoverProps {
  listboxId: string;
  candidates: ReadonlyArray<ResourceItem>;
  activeIndex: number;
  topOffset: number;
  onHighlight: (index: number) => void;
  onSelect: (item: ResourceItem) => void;
}

export function WikiLinkPopover({
  listboxId, candidates, activeIndex, topOffset, onHighlight, onSelect,
}: WikiLinkPopoverProps) {
  if (candidates.length === 0) return null;
  return (
    <div
      id={listboxId}
      role="listbox"
      aria-label="Link to resource"
      style={{ top: topOffset }}
      className="absolute left-0 z-20 w-full max-w-[320px] overflow-hidden rounded-xl border border-[var(--line)] bg-[var(--surface)] p-1 shadow-[var(--shadow-popover)]"
    >
      {candidates.map((item, idx) => {
        const isActive = idx === activeIndex;
        return (
          <button
            key={item.id}
            id={`${listboxId}-opt-${idx}`}
            type="button"
            role="option"
            aria-selected={isActive}
            onMouseEnter={() => onHighlight(idx)}
            onMouseDown={(e) => { e.preventDefault(); onSelect(item); }}
            className={`flex w-full cursor-pointer items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-[12.5px] transition-colors duration-100 ${
              isActive ? "bg-[var(--surface-hover)] text-[var(--fg)]" : "text-[var(--fg)] hover:bg-[var(--surface-alt)]"
            }`}
          >
            <ResourceKindIcon kind={item.kind} className="h-3.5 w-3.5 shrink-0 text-[var(--muted)]" />
            <span className="min-w-0 flex-1 truncate font-medium">{item.title}</span>
            <span className="max-w-[96px] shrink-0 truncate text-[11.5px] text-[var(--muted)]">{item.folder}</span>
          </button>
        );
      })}
    </div>
  );
}
