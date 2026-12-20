import type { ResourceItem } from "../../types";

export interface WikiAutocompleteContext {
  start: number;
  end: number;
  query: string;
}

export interface ChecklistProgress {
  done: number;
  total: number;
}

const WIKI_LINK_RE = /\[\[([^\]\n]+)\]\]/g;
const CHECK_LINE_RE = /^\s*[-*+]\s+\[([ xX])\]\s+/;
const FENCE_RE = /^\s*```/;

export function findBacklinks(
  resources: ReadonlyArray<ResourceItem>,
  targetId: string,
  targetTitle: string,
): ResourceItem[] {
  const needle = targetTitle.trim().toLowerCase();
  if (!needle) return [];
  const matches: ResourceItem[] = [];
  for (const item of resources) {
    if (item.id === targetId || !item.content) continue;
    WIKI_LINK_RE.lastIndex = 0;
    let match: RegExpExecArray | null;
    while ((match = WIKI_LINK_RE.exec(item.content)) !== null) {
      if (match[1].trim().toLowerCase() === needle) {
        matches.push(item);
        break;
      }
    }
  }
  return matches.sort((a, b) => a.title.localeCompare(b.title, "en", { sensitivity: "base" }));
}

export function getWikiAutocompleteContext(text: string, caret: number): WikiAutocompleteContext | null {
  const end = Math.max(0, Math.min(caret, text.length));
  const before = text.slice(0, end);
  const start = before.lastIndexOf("[[");
  if (start === -1) return null;
  const query = before.slice(start + 2);
  if (/[\]\r\n]/.test(query)) return null;
  return { start, end, query };
}

export function filterWikiCandidates(
  resources: ReadonlyArray<ResourceItem>,
  query: string,
  excludeId?: string,
  limit = 6,
): ResourceItem[] {
  const needle = query.trim().toLowerCase();
  const candidates = resources.filter((item) => {
    if (item.id === excludeId) return false;
    const title = item.title.trim();
    if (!title) return false;
    return !needle || title.toLowerCase().includes(needle);
  });
  candidates.sort((a, b) => {
    if (needle) {
      const aPrefix = a.title.trim().toLowerCase().startsWith(needle) ? 0 : 1;
      const bPrefix = b.title.trim().toLowerCase().startsWith(needle) ? 0 : 1;
      if (aPrefix !== bPrefix) return aPrefix - bPrefix;
    }
    return a.title.localeCompare(b.title, "en", { sensitivity: "base" });
  });
  return candidates.slice(0, limit);
}

export function applyWikiCompletion(
  text: string,
  ctx: WikiAutocompleteContext,
  title: string,
): { value: string; caret: number } {
  const trailing = text.slice(ctx.end);
  const closeSkip = trailing.startsWith("]]") ? 2 : 0;
  const insert = `[[${title.trim()}]]`;
  const value = `${text.slice(0, ctx.start)}${insert}${text.slice(ctx.end + closeSkip)}`;
  return { value, caret: ctx.start + insert.length };
}

export function getChecklistProgress(content: string): ChecklistProgress | null {
  if (!content || !content.includes("[")) return null;
  let done = 0;
  let total = 0;
  let inFence = false;
  for (const line of content.split(/\r?\n/)) {
    if (FENCE_RE.test(line)) {
      inFence = !inFence;
      continue;
    }
    if (inFence) continue;
    const match = CHECK_LINE_RE.exec(line);
    if (!match) continue;
    total += 1;
    if (match[1].toLowerCase() === "x") done += 1;
  }
  return total >= 1 ? { done, total } : null;
}
