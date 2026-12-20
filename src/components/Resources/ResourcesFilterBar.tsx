import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type RefObject } from "react";
import { FolderDown, FolderUp, LayoutGrid, List, Search, Star, X } from "lucide-react";
import type { ResourceSectionId, ResourceSortMode } from "../../types";
import { AnimatedBanner } from "../shared/AnimatedBanner";
import { AppSelect, type AppSelectOption } from "../shared/AppSelect";
import { SlidingSegmentedControl } from "../shared/SlidingSegmentedControl";

export interface ResourcesSectionOption {
  id: ResourceSectionId;
  label: string;
  count: number;
}

export interface ResourcesFilterBarProps {
  sectionOptions: ReadonlyArray<ResourcesSectionOption>;
  section: ResourceSectionId;
  onSelectSection: (next: ResourceSectionId) => void;
  viewMode: "grid" | "list";
  onViewModeChange: (mode: "grid" | "list") => void;
  searchQuery: string;
  onSearchChange: (next: string) => void;
  searchInputRef?: RefObject<HTMLInputElement | null>;
  favoritesOnly: boolean;
  onToggleFavoritesOnly: () => void;
  folders: string[];
  folderFilter: string;
  onFolderChange: (next: string) => void;
  onExportFolder?: () => void;
  onImportPack?: () => void;
  sortMode: ResourceSortMode;
  onSortChange: (next: ResourceSortMode) => void;
}

const SORT_OPTIONS: ReadonlyArray<AppSelectOption<ResourceSortMode>> = [
  { value: "recent", label: "Recent" },
  { value: "name", label: "Name A→Z" },
  { value: "kind", label: "Type" },
];

export const ResourcesFilterBar = memo(function ResourcesFilterBar({
  sectionOptions, section, onSelectSection, viewMode, onViewModeChange,
  searchQuery, onSearchChange, searchInputRef, favoritesOnly, onToggleFavoritesOnly,
  folders, folderFilter, onFolderChange, onExportFolder, onImportPack, sortMode, onSortChange,
}: ResourcesFilterBarProps) {
  const [starPop, setStarPop] = useState(false);
  const [showRightFade, setShowRightFade] = useState(false);
  const popTimerRef = useRef<number | null>(null);
  const tabsWrapRef = useRef<HTMLDivElement | null>(null);

  const syncRightFade = useCallback(() => {
    const tablist = tabsWrapRef.current?.querySelector<HTMLElement>('[role="tablist"]');
    if (!tablist) { setShowRightFade(false); return; }
    const overflowRight = tablist.scrollWidth > tablist.clientWidth + 2 &&
      tablist.scrollLeft + tablist.clientWidth < tablist.scrollWidth - 2;
    setShowRightFade((prev) => (prev === overflowRight ? prev : overflowRight));
  }, []);

  useLayoutEffect(() => {
    syncRightFade();
  }, [syncRightFade, sectionOptions]);

  useEffect(() => {
    const tablist = tabsWrapRef.current?.querySelector<HTMLElement>('[role="tablist"]');
    if (!tablist) return;
    tablist.addEventListener("scroll", syncRightFade, { passive: true });
    window.addEventListener("resize", syncRightFade);
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(syncRightFade) : null;
    ro?.observe(tablist);
    return () => {
      tablist.removeEventListener("scroll", syncRightFade);
      window.removeEventListener("resize", syncRightFade);
      ro?.disconnect();
    };
  }, [syncRightFade]);

  useEffect(() => () => {
    if (popTimerRef.current !== null) window.clearTimeout(popTimerRef.current);
  }, []);

  const handleToggleFavorites = () => {
    if (!favoritesOnly) {
      setStarPop(true);
      if (popTimerRef.current !== null) window.clearTimeout(popTimerRef.current);
      popTimerRef.current = window.setTimeout(() => { popTimerRef.current = null; setStarPop(false); }, 280);
    }
    onToggleFavoritesOnly();
  };

  const folderOptions = useMemo<AppSelectOption<string>[]>(
    () => [{ value: "all", label: "All folders" }, ...folders.map((f) => ({ value: f, label: f }))],
    [folders],
  );

  return (
    <div className="space-y-2.5">
      <div ref={tabsWrapRef} className="relative inline-flex min-w-0 max-w-full">
        <SlidingSegmentedControl
          variant="bar"
          ariaLabel="Resource categories"
          options={sectionOptions}
          value={section}
          onChange={onSelectSection}
          className="h-7"
          buttonClassName="h-full px-2.5 py-0.5 text-[12px]"
        />
        {showRightFade && (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-px right-px w-10 rounded-r-full bg-gradient-to-l from-[var(--surface-alt)] via-[var(--surface-alt)]/85 to-transparent sm:hidden"
          />
        )}
      </div>

      <div className="flex min-w-0 flex-wrap items-center gap-2">
        <div className="js-field flex h-8 min-w-[160px] flex-1 items-center gap-2 rounded-full ps-3 pe-1.5 sm:w-56 sm:flex-none">
          <Search className="h-3.5 w-3.5 shrink-0 text-[var(--muted)]" strokeWidth={1.75} />
          <input
            ref={searchInputRef}
            type="text"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Escape" && searchQuery) { e.preventDefault(); onSearchChange(""); }
            }}
            aria-label="Search resources"
            placeholder="Search resources…"
            className="min-w-0 flex-1 bg-transparent text-[13px] text-[var(--fg)] placeholder:text-[var(--muted)]"
          />
          <AnimatedBanner show={Boolean(searchQuery)} bannerKey="resources-search-clear" variant="pill" className="flex shrink-0 items-center">
            <button
              type="button"
              onClick={() => onSearchChange("")}
              aria-label="Clear search"
              title="Clear search"
              className="js-press inline-flex h-6 w-6 shrink-0 cursor-pointer items-center justify-center rounded-full text-[var(--muted)] transition-colors hover:bg-[var(--surface-hover)] hover:text-[var(--fg)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring-edge)]"
            >
              <X className="h-3.5 w-3.5" strokeWidth={1.9} />
            </button>
          </AnimatedBanner>
        </div>

        <div className="flex min-w-0 flex-wrap items-center gap-1.5 sm:ml-auto sm:gap-2">
          <button
            type="button"
            onClick={handleToggleFavorites}
            aria-pressed={favoritesOnly}
            title="Show favorites only"
            className={`js-press inline-flex h-8 shrink-0 cursor-pointer items-center gap-1.5 rounded-full border px-3 text-[12.5px] font-medium transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring-edge)] ${
              favoritesOnly
                ? "border-[var(--fg)] bg-[var(--fg)] text-[var(--surface)]"
                : "border-[var(--line)] bg-[var(--surface)] text-[var(--fg)] hover:border-[var(--line-strong)]"
            }`}
          >
            <Star className={`h-3.5 w-3.5 ${starPop ? "js-star-pop" : ""} ${favoritesOnly ? "text-[var(--surface)]" : "text-[var(--muted)]"}`} strokeWidth={1.75} fill={favoritesOnly ? "currentColor" : "none"} />
            <span>Favorites</span>
          </button>

          {folders.length > 0 && (
            <AppSelect
              value={folderFilter}
              options={folderOptions}
              onChange={onFolderChange}
              ariaLabel="Filter by folder"
              title="Filter by folder"
              variant="pill"
              size="sm"
              align="right"
              triggerClassName="h-8 max-w-[155px] sm:max-w-[190px] rounded-full"
            />
          )}

          {folderFilter !== "all" && onExportFolder && (
            <button
              type="button"
              onClick={onExportFolder}
              aria-label={`Export ${folderFilter} folder pack`}
              title={`Export ${folderFilter} folder pack`}
              className="js-press inline-flex h-8 shrink-0 cursor-pointer items-center gap-1.5 rounded-full border border-[var(--line)] bg-[var(--surface)] px-2.5 text-[12.5px] font-medium text-[var(--muted)] transition-colors hover:border-[var(--line-strong)] hover:text-[var(--fg)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring-edge)] sm:px-3"
            >
              <FolderDown className="h-3.5 w-3.5" strokeWidth={1.8} />
              <span className="hidden sm:inline">Export folder</span>
            </button>
          )}

          {onImportPack && (
            <button
              type="button"
              onClick={onImportPack}
              aria-label="Import folder pack"
              title="Import folder pack (.json)"
              className="js-press inline-flex h-8 shrink-0 cursor-pointer items-center gap-1.5 rounded-full border border-[var(--line)] bg-[var(--surface)] px-2.5 text-[12.5px] font-medium text-[var(--muted)] transition-colors hover:border-[var(--line-strong)] hover:text-[var(--fg)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring-edge)] sm:px-3"
            >
              <FolderUp className="h-3.5 w-3.5" strokeWidth={1.8} />
              <span className="hidden sm:inline">Import pack</span>
            </button>
          )}

          <AppSelect
            value={sortMode}
            options={SORT_OPTIONS}
            onChange={onSortChange}
            ariaLabel="Sort resources"
            title="Sort resources"
            variant="pill"
            size="sm"
            align="right"
            triggerClassName="h-8 rounded-full"
          />

          <div role="group" aria-label="View mode" className="relative inline-flex h-8 shrink-0 items-center rounded-full border border-[var(--line)] bg-[var(--surface)] p-0.5">
            <span
              aria-hidden="true"
              className="pointer-events-none absolute top-0.5 left-0.5 h-[26px] w-[26px] rounded-full bg-[var(--surface-hover)] transition-transform duration-[220ms] ease-[var(--ease-out)] motion-reduce:transition-none"
              style={{ transform: `translate3d(${viewMode === "list" ? "26px" : "0px"}, 0, 0)` }}
            />
            <button
              type="button"
              onClick={() => onViewModeChange("grid")}
              aria-pressed={viewMode === "grid"}
              title="Grid view"
              aria-label="Grid view"
              className={`js-press relative z-[1] inline-flex h-[26px] w-[26px] cursor-pointer items-center justify-center rounded-full transition-colors duration-[220ms] ease-[var(--ease-out)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring-edge)] ${viewMode === "grid" ? "text-[var(--fg)]" : "text-[var(--muted)] hover:text-[var(--fg)]"}`}
            >
              <LayoutGrid className="h-3.5 w-3.5" strokeWidth={1.75} />
            </button>
            <button
              type="button"
              onClick={() => onViewModeChange("list")}
              aria-pressed={viewMode === "list"}
              title="List view"
              aria-label="List view"
              className={`js-press relative z-[1] inline-flex h-[26px] w-[26px] cursor-pointer items-center justify-center rounded-full transition-colors duration-[220ms] ease-[var(--ease-out)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring-edge)] ${viewMode === "list" ? "text-[var(--fg)]" : "text-[var(--muted)] hover:text-[var(--fg)]"}`}
            >
              <List className="h-3.5 w-3.5" strokeWidth={1.75} />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
});
