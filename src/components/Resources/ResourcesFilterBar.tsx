import { memo, useMemo } from "react";
import { LayoutGrid, List, Search, Star, X } from "lucide-react";
import type { ResourceSectionId, ResourceSortMode } from "../../types";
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
  favoritesOnly: boolean;
  onToggleFavoritesOnly: () => void;
  folders: string[];
  folderFilter: string;
  onFolderChange: (next: string) => void;
  sortMode: ResourceSortMode;
  onSortChange: (next: ResourceSortMode) => void;
}

const SORT_OPTIONS: ReadonlyArray<AppSelectOption<ResourceSortMode>> = [
  { value: "recent", label: "Recent" },
  { value: "name", label: "Name A→Z" },
  { value: "kind", label: "Type" },
];

export const ResourcesFilterBar = memo(function ResourcesFilterBar({
  sectionOptions,
  section,
  onSelectSection,
  viewMode,
  onViewModeChange,
  searchQuery,
  onSearchChange,
  favoritesOnly,
  onToggleFavoritesOnly,
  folders,
  folderFilter,
  onFolderChange,
  sortMode,
  onSortChange,
}: ResourcesFilterBarProps) {
  const folderOptions = useMemo<AppSelectOption<string>[]>(
    () => [
      { value: "all", label: "All folders" },
      ...folders.map((folder) => ({ value: folder, label: folder })),
    ],
    [folders]
  );

  return (
    <div className="space-y-2.5">
      <div className="min-w-0 max-w-full">
        <SlidingSegmentedControl
          variant="bar"
          ariaLabel="Resource categories"
          options={sectionOptions}
          value={section}
          onChange={onSelectSection}
          className="h-7"
          buttonClassName="h-full px-2.5 py-0.5 text-[12px]"
        />
      </div>

      <div className="flex min-w-0 flex-wrap items-center gap-2">
        <div className="js-field flex h-8 min-w-[160px] flex-1 items-center gap-2 rounded-xl ps-3 pe-1.5 sm:w-56 sm:flex-none">
          <Search className="h-3.5 w-3.5 shrink-0 text-[var(--muted)]" strokeWidth={1.75} />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Escape" && searchQuery) {
                e.preventDefault();
                onSearchChange("");
              }
            }}
            aria-label="Search resources"
            placeholder="Search resources…"
            className="min-w-0 flex-1 bg-transparent text-[13px] text-[var(--fg)] placeholder:text-[var(--muted)]"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => onSearchChange("")}
              aria-label="Clear search"
              title="Clear search"
              className="js-press inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-[var(--muted)] transition-colors hover:bg-[var(--surface-hover)] hover:text-[var(--fg)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring-edge)]"
            >
              <X className="h-3.5 w-3.5" strokeWidth={1.9} />
            </button>
          )}
        </div>

        <div className="flex min-w-0 flex-wrap items-center gap-1.5 sm:ml-auto sm:gap-2">
          <button
            type="button"
            onClick={onToggleFavoritesOnly}
            aria-pressed={favoritesOnly}
            title="Show favorites only"
            className={`js-press inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full border px-3 text-[12.5px] font-medium transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring-edge)] ${
              favoritesOnly
                ? "border-[var(--fg)] bg-[var(--fg)] text-[var(--surface)]"
                : "border-[var(--line)] bg-[var(--surface)] text-[var(--fg)] hover:border-[var(--line-strong)]"
            }`}
          >
            <Star
              className={`h-3.5 w-3.5 ${favoritesOnly ? "text-[var(--surface)]" : "text-[var(--muted)]"}`}
              strokeWidth={1.75}
              fill={favoritesOnly ? "currentColor" : "none"}
            />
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

          <div
            role="group"
            aria-label="View mode"
            className="inline-flex h-8 shrink-0 items-center rounded-full border border-[var(--line)] bg-[var(--surface)] p-0.5"
          >
            <button
              type="button"
              onClick={() => onViewModeChange("grid")}
              aria-pressed={viewMode === "grid"}
              title="Grid view"
              aria-label="Grid view"
              className={`js-press inline-flex h-[26px] w-[26px] items-center justify-center rounded-full transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring-edge)] ${
                viewMode === "grid"
                  ? "bg-[var(--surface-hover)] text-[var(--fg)]"
                  : "text-[var(--muted)] hover:text-[var(--fg)]"
              }`}
            >
              <LayoutGrid className="h-3.5 w-3.5" strokeWidth={1.75} />
            </button>
            <button
              type="button"
              onClick={() => onViewModeChange("list")}
              aria-pressed={viewMode === "list"}
              title="List view"
              aria-label="List view"
              className={`js-press inline-flex h-[26px] w-[26px] items-center justify-center rounded-full transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring-edge)] ${
                viewMode === "list"
                  ? "bg-[var(--surface-hover)] text-[var(--fg)]"
                  : "text-[var(--muted)] hover:text-[var(--fg)]"
              }`}
            >
              <List className="h-3.5 w-3.5" strokeWidth={1.75} />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
});
