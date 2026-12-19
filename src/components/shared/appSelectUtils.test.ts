import { describe, expect, it } from "vitest";
import {
  computeSelectMenuPosition,
  filterSelectOptions,
  findTypeaheadOptionIndex,
  firstEnabledOptionIndex,
  stepSelectOptionIndex,
} from "./appSelectUtils";

interface TestOption {
  value: string;
  label: string;
  disabled?: boolean;
}

const SAMPLE_OPTIONS: ReadonlyArray<TestOption> = [
  { value: "alpha", label: "Alpha" },
  { value: "beta", label: "Beta", disabled: true },
  { value: "apricot", label: "Apricot" },
  { value: "gamma", label: "Gamma" },
  { value: "avocado", label: "Avocado" },
];

describe("appSelectUtils", () => {
  describe("computeSelectMenuPosition", () => {
    const viewport = { width: 1280, height: 720 };

    it("opens below trigger when vertical space is ample", () => {
      const rect = { left: 120, right: 320, top: 80, bottom: 116, width: 200 };
      const pos = computeSelectMenuPosition(rect, viewport, 5, "left", false);

      expect(pos.placement).toBe("bottom");
      expect(pos.top).toBeGreaterThan(rect.bottom);
      expect(pos.bottom).toBeUndefined();
      expect(pos.left).toBe(120);
      expect(pos.minWidth).toBeGreaterThanOrEqual(200);
      expect(pos.maxHeight).toBeGreaterThan(0);
    });

    it("flips to top placement when trigger sits near bottom edge", () => {
      const rect = { left: 120, right: 320, top: 640, bottom: 676, width: 200 };
      const pos = computeSelectMenuPosition(rect, viewport, 8, "left", false);

      expect(pos.placement).toBe("top");
      expect(pos.bottom).toBeGreaterThan(viewport.height - rect.top);
      expect(pos.top).toBeUndefined();
      expect(pos.maxHeight).toBeGreaterThan(0);
    });

    it("clamps menu left coordinate inside viewport on right and left edges", () => {
      const nearRight = { left: 1190, right: 1270, top: 100, bottom: 136, width: 80 };
      const rightPos = computeSelectMenuPosition(nearRight, viewport, 4, "left", false);
      expect(rightPos.left).toBeGreaterThanOrEqual(0);
      expect(rightPos.left + rightPos.minWidth).toBeLessThanOrEqual(viewport.width);

      const nearLeft = { left: 4, right: 84, top: 100, bottom: 136, width: 80 };
      const leftPos = computeSelectMenuPosition(nearLeft, viewport, 4, "right", false);
      expect(leftPos.left).toBeGreaterThanOrEqual(0);
      expect(leftPos.left + leftPos.minWidth).toBeLessThanOrEqual(viewport.width);
    });

    it("reduces available maxHeight when search input is shown in constrained space", () => {
      const rect = { left: 100, right: 280, top: 100, bottom: 136, width: 180 };
      const compactViewport = { width: 800, height: 320 };
      const withoutSearch = computeSelectMenuPosition(rect, compactViewport, 12, "left", false);
      const withSearch = computeSelectMenuPosition(rect, compactViewport, 12, "left", true);

      expect(withSearch.maxHeight).toBeLessThan(withoutSearch.maxHeight);
    });
  });

  describe("filterSelectOptions", () => {
    it("returns all options when query is empty or whitespace", () => {
      expect(filterSelectOptions(SAMPLE_OPTIONS, "")).toEqual(SAMPLE_OPTIONS);
      expect(filterSelectOptions(SAMPLE_OPTIONS, "   ")).toEqual(SAMPLE_OPTIONS);
    });

    it("matches labels case-insensitively and returns empty array on no match", () => {
      expect(filterSelectOptions(SAMPLE_OPTIONS, "AP")).toEqual([
        { value: "apricot", label: "Apricot" },
      ]);
      expect(filterSelectOptions(SAMPLE_OPTIONS, "a")).toHaveLength(5);
      expect(filterSelectOptions(SAMPLE_OPTIONS, "zzz")).toEqual([]);
    });
  });

  describe("findTypeaheadOptionIndex", () => {
    it("cycles forward from startIndex and matches case-insensitively", () => {
      expect(findTypeaheadOptionIndex(SAMPLE_OPTIONS, "a", -1)).toBe(0);
      expect(findTypeaheadOptionIndex(SAMPLE_OPTIONS, "a", 0)).toBe(2);
      expect(findTypeaheadOptionIndex(SAMPLE_OPTIONS, "A", 2)).toBe(4);
      expect(findTypeaheadOptionIndex(SAMPLE_OPTIONS, "a", 4)).toBe(0);
    });

    it("skips disabled options and returns -1 for empty or unmatched queries", () => {
      expect(findTypeaheadOptionIndex(SAMPLE_OPTIONS, "b", -1)).toBe(-1);
      expect(findTypeaheadOptionIndex(SAMPLE_OPTIONS, "   ", 0)).toBe(-1);
      expect(findTypeaheadOptionIndex(SAMPLE_OPTIONS, "z", 0)).toBe(-1);
      expect(findTypeaheadOptionIndex([], "a", -1)).toBe(-1);
    });
  });

  describe("firstEnabledOptionIndex", () => {
    it("skips disabled edges in both forward and fromEnd modes", () => {
      const options: ReadonlyArray<TestOption> = [
        { value: "1", label: "One", disabled: true },
        { value: "2", label: "Two" },
        { value: "3", label: "Three" },
        { value: "4", label: "Four", disabled: true },
      ];
      expect(firstEnabledOptionIndex(options)).toBe(1);
      expect(firstEnabledOptionIndex(options, true)).toBe(2);
    });

    it("returns -1 for empty or all-disabled lists", () => {
      expect(firstEnabledOptionIndex([])).toBe(-1);
      expect(firstEnabledOptionIndex([{ value: "1", label: "One", disabled: true }])).toBe(-1);
      expect(firstEnabledOptionIndex([{ value: "1", label: "One", disabled: true }], true)).toBe(-1);
    });
  });

  describe("stepSelectOptionIndex", () => {
    it("wraps around both ends while skipping disabled options", () => {
      expect(stepSelectOptionIndex(SAMPLE_OPTIONS, 0, 1)).toBe(2);
      expect(stepSelectOptionIndex(SAMPLE_OPTIONS, 2, -1)).toBe(0);
      expect(stepSelectOptionIndex(SAMPLE_OPTIONS, 4, 1)).toBe(0);
      expect(stepSelectOptionIndex(SAMPLE_OPTIONS, 0, -1)).toBe(4);
    });

    it("returns -1 when list is empty or every option is disabled", () => {
      expect(stepSelectOptionIndex([], 0, 1)).toBe(-1);
      const allDisabled: ReadonlyArray<TestOption> = [
        { value: "a", label: "A", disabled: true },
        { value: "b", label: "B", disabled: true },
      ];
      expect(stepSelectOptionIndex(allDisabled, 0, 1)).toBe(-1);
      expect(stepSelectOptionIndex(allDisabled, 0, -1)).toBe(-1);
    });
  });
});
