import { describe, expect, it } from "vitest";
import { SEED_RESOURCES } from "../../data/seedResources";
import type { ResourceItem } from "../../types";
import {
  applyWikiCompletion,
  filterWikiCandidates,
  findBacklinks,
  getChecklistProgress,
  getWikiAutocompleteContext,
} from "./wikiLinkHelpers";

function makeRes(id: string, title: string, content = ""): ResourceItem {
  return {
    id,
    title,
    kind: "note",
    folder: "General",
    tags: [],
    isFavorite: false,
    excerpt: "",
    content,
    createdAt: "2026-12-01T10:00:00Z",
    updatedAt: "2026-12-01T10:00:00Z",
  };
}

describe("wikiLinkHelpers", () => {
  it("finds sorted unique backlinks case-insensitively and excludes self", () => {
    const items = [
      makeRes("r-target", "Graph Theory", "Self link [[Graph Theory]]"),
      makeRes("r-z", "Zeta Notes", "See [[ graph theory ]] and [[GRAPH THEORY]]"),
      makeRes("r-a", "Alpha Prep", "Review [[graph theory]]"),
      makeRes("r-none", "Unrelated", "No links here"),
    ];
    expect(findBacklinks(items, "r-target", " Graph Theory ").map((r) => r.id)).toEqual(["r-a", "r-z"]);
    expect(findBacklinks(items, "r-target", "   ")).toEqual([]);
    expect(
      findBacklinks(SEED_RESOURCES, "res-pantry-sheet", "Mutual Aid Pantry Inventory").map((r) => r.id),
    ).toContain("res-aid-checklist");
  });

  it("extracts autocomplete context and ignores closed or multiline brackets", () => {
    expect(getWikiAutocompleteContext("Open [[Pri", 10)).toEqual({ start: 5, end: 10, query: "Pri" });
    expect(getWikiAutocompleteContext("Open [[Pri]] tail", 17)).toBeNull();
    expect(getWikiAutocompleteContext("Open [[Line1\nLine2", 18)).toBeNull();
    expect(getWikiAutocompleteContext("Plain text", 5)).toBeNull();
    expect(getWikiAutocompleteContext("[[AB", 99)).toEqual({ start: 0, end: 4, query: "AB" });
    expect(getWikiAutocompleteContext("[[AB", -5)).toBeNull();
  });

  it("ranks prefix matches ahead of substrings, excludes self, and respects limit", () => {
    const items = [
      makeRes("1", "My Graph Summary"),
      makeRes("2", "Graphs Intro"),
      makeRes("3", "Graph Basics"),
      makeRes("4", "   "),
      makeRes("self", "Graph Self"),
    ];
    expect(filterWikiCandidates(items, "graph", "self").map((r) => r.id)).toEqual(["3", "2", "1"]);
    expect(filterWikiCandidates(items, "graph", "self", 2).map((r) => r.id)).toEqual(["3", "2"]);
    expect(filterWikiCandidates(items, "", "self", 2).map((r) => r.id)).toEqual(["3", "2"]);
  });

  it("inserts wiki completions without duplicating closing brackets", () => {
    const ctx = { start: 4, end: 7, query: "G" };
    expect(applyWikiCompletion("See [[G after", ctx, " Graph Theory ")).toEqual({
      value: "See [[Graph Theory]] after",
      caret: 20,
    });
    expect(applyWikiCompletion("See [[G]] after", ctx, "Graph Theory")).toEqual({
      value: "See [[Graph Theory]] after",
      caret: 20,
    });
  });

  it("computes checklist progress, skips fenced code blocks, and reads 2/5 on seed checklist", () => {
    expect(getChecklistProgress("")).toBeNull();
    expect(getChecklistProgress("1. First\n2. Second")).toBeNull();
    expect(getChecklistProgress("- [ ] Plain without box? No, has box")).toEqual({ done: 0, total: 1 });
    const mixed = [
      "- [x] Done lowercase",
      "* [X] Done uppercase",
      "+ [ ] Open item",
      "```md",
      "- [x] Ignored in fence",
      "- [ ] Ignored too",
      "```",
      "- [ ] After fence",
    ].join("\n");
    expect(getChecklistProgress(mixed)).toEqual({ done: 2, total: 4 });

    const pantry = SEED_RESOURCES.find((r) => r.id === "res-aid-checklist");
    expect(pantry ? getChecklistProgress(pantry.content) : null).toEqual({ done: 2, total: 5 });
  });
});
