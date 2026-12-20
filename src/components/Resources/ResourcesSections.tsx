import { memo, useMemo, type RefObject } from "react";
import { ChevronRight, Layers, Plus, RotateCcw, Upload } from "lucide-react";
import type { ResourceItem, ResourceSectionId } from "../../types";
import { ResourceKindIcon } from "./ResourceCardMedia";
import { ResourcePreviewCard } from "./ResourcePreviewCard";
import { classifySection, RESOURCE_TYPE_SECTIONS } from "./resourceHelpers";

export interface ResourcesEmptyStateProps {
  hasActiveFilters: boolean;
  onResetFilters: () => void;
  onNewResource?: () => void;
  onImportFile?: () => void;
  onRestoreSample?: () => void;
}

export function ResourcesEmptyState({
  hasActiveFilters,
  onResetFilters,
  onNewResource,
  onImportFile,
  onRestoreSample,
}: ResourcesEmptyStateProps) {
  return (
    <div className="js-card js-view-enter flex min-h-[260px] flex-col items-center justify-center gap-4 rounded-[14px] p-10 text-center">
      <span className="flex h-11 w-11 items-center justify-center rounded-full bg-[var(--surface-alt)] text-[var(--muted)]">
        <Layers className="h-5 w-5" strokeWidth={1.6} />
      </span>
      <p className="text-[15px] font-medium text-[var(--fg)]">
        {hasActiveFilters ? "No resources match this view" : "No resources yet"}
      </p>
      <div className="flex flex-wrap items-center justify-center gap-2">
        {hasActiveFilters ? (
          <>
            <button type="button" onClick={onResetFilters} className="js-btn-primary js-press rounded-full px-4 py-1.5 text-[13px] font-semibold">
              Reset filters
            </button>
            {onNewResource && (
              <button type="button" onClick={onNewResource} className="js-btn-subtle js-press inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-[13px] font-medium">
                <Plus className="h-3.5 w-3.5" strokeWidth={2} />
                <span>New resource</span>
              </button>
            )}
          </>
        ) : (
          <>
            {onNewResource && (
              <button type="button" onClick={onNewResource} className="js-btn-primary js-press inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-[13px] font-semibold">
                <Plus className="h-3.5 w-3.5" strokeWidth={2} />
                <span>New resource</span>
              </button>
            )}
            {onImportFile && (
              <button type="button" onClick={onImportFile} className="js-btn-subtle js-press inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-[13px] font-medium">
                <Upload className="h-3.5 w-3.5" strokeWidth={1.85} />
                <span>Import file</span>
              </button>
            )}
            {onRestoreSample && (
              <button type="button" onClick={onRestoreSample} className="js-btn-ghost js-press inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-[13px] font-medium text-[var(--muted)] hover:text-[var(--fg)]">
                <RotateCcw className="h-3.5 w-3.5" strokeWidth={1.85} />
                <span>Restore sample</span>
              </button>
            )}
          </>
        )}
      </div>
    </div>
  );
}

export interface ResourcesSectionsProps {
  section: ResourceSectionId;
  filtered: ResourceItem[];
  visibleLimit: number;
  loadMoreRef: RefObject<HTMLDivElement | null>;
  hasActiveFilters: boolean;
  linkedEventCounts?: ReadonlyMap<string, number>;
  mailLinkedIds?: ReadonlySet<string>;
  focusedId?: string | null;
  onHoverResource?: (id: string | null) => void;
  onSelectSection: (next: ResourceSectionId) => void;
  onResetFilters: () => void;
  onNewResource?: () => void;
  onImportFile?: () => void;
  onRestoreSample?: () => void;
  onShowMore: () => void;
  onSelectResource: (id: string) => void;
  onToggleFavorite: (id: string) => void;
  onDeleteResource: (resource: ResourceItem) => void;
}

type SectionBuckets = Record<Exclude<ResourceSectionId, "all">, { total: number; top: ResourceItem[] }>;

function adaptiveGridClass(count: number): string {
  if (count <= 2) return "grid grid-cols-1 gap-4 min-[400px]:grid-cols-2";
  if (count === 3) return "grid grid-cols-1 gap-4 min-[400px]:grid-cols-2 sm:grid-cols-3";
  return "grid grid-cols-1 gap-4 min-[400px]:grid-cols-2 sm:grid-cols-3 lg:grid-cols-4";
}

export const ResourcesSections = memo(function ResourcesSections({
  section, filtered, visibleLimit, loadMoreRef, hasActiveFilters,
  linkedEventCounts, mailLinkedIds, focusedId, onHoverResource,
  onSelectSection, onResetFilters, onNewResource, onImportFile, onRestoreSample,
  onShowMore, onSelectResource, onToggleFavorite, onDeleteResource,
}: ResourcesSectionsProps) {
  const sectionBuckets = useMemo<SectionBuckets | null>(() => {
    if (section !== "all") return null;
    const map: SectionBuckets = {
      notes: { total: 0, top: [] }, docs: { total: 0, top: [] }, slides: { total: 0, top: [] },
      spreadsheets: { total: 0, top: [] }, images: { total: 0, top: [] },
    };
    for (const item of filtered) {
      const bucket = map[classifySection(item)];
      bucket.total += 1;
      if (bucket.top.length < 4) bucket.top.push(item);
    }
    return map;
  }, [section, filtered]);

  if (filtered.length === 0) {
    return (
      <ResourcesEmptyState
        hasActiveFilters={hasActiveFilters}
        onResetFilters={onResetFilters}
        onNewResource={onNewResource}
        onImportFile={onImportFile}
        onRestoreSample={onRestoreSample}
      />
    );
  }

  const renderCard = (item: ResourceItem, hideKindLabel: boolean) => (
    <div key={item.id} className="min-w-0">
      <ResourcePreviewCard
        resource={item}
        hideKindLabel={hideKindLabel}
        linkedEventCount={linkedEventCounts?.get(item.id) ?? 0}
        hasMailLink={mailLinkedIds?.has(item.id) ?? false}
        isFocused={focusedId === item.id}
        onHover={onHoverResource}
        onSelect={onSelectResource}
        onToggleFavorite={onToggleFavorite}
        onDelete={onDeleteResource}
      />
    </div>
  );

  if (section === "all" && sectionBuckets) {
    return (
      <div className="space-y-6">
        {RESOURCE_TYPE_SECTIONS.map((ts) => {
          const bucket = sectionBuckets[ts.id];
          if (bucket.total === 0) return null;
          return (
            <section key={ts.id} className="space-y-2.5">
              <div className="flex items-center justify-between px-0.5">
                <div className="flex items-center gap-2">
                  <ResourceKindIcon kind={ts.kind} className="h-4 w-4 text-[var(--fg)]" />
                  <h2 className="font-display text-[17px] font-semibold tracking-[-0.015em] text-[var(--fg)]">{ts.title}</h2>
                  <span className="tabular-nums text-[13px] font-medium text-[var(--muted)]">{bucket.total}</span>
                </div>
                <button
                  type="button"
                  onClick={() => onSelectSection(ts.id)}
                  className="js-press group inline-flex items-center gap-0.5 rounded-full py-1 pr-1.5 pl-2.5 text-[13px] font-medium text-[var(--muted)] transition-colors hover:bg-[var(--surface-alt)] hover:text-[var(--fg)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring-edge)]"
                >
                  <span>See all</span>
                  <ChevronRight className="h-3.5 w-3.5 transition-transform duration-150 ease-[var(--ease-out)] group-hover:translate-x-0.5 motion-reduce:transform-none motion-reduce:transition-none" strokeWidth={1.8} />
                </button>
              </div>
              <div className={adaptiveGridClass(bucket.top.length)}>
                {bucket.top.map((item) => renderCard(item, true))}
              </div>
            </section>
          );
        })}
      </div>
    );
  }

  const visibleItems = filtered.slice(0, visibleLimit);

  return (
    <div className="space-y-4">
      <div className={adaptiveGridClass(visibleItems.length)}>
        {visibleItems.map((item) => renderCard(item, true))}
      </div>
      {visibleLimit < filtered.length && (
        <div ref={loadMoreRef} className="flex justify-center py-4">
          <button type="button" onClick={onShowMore} className="js-btn-subtle rounded-full px-4 py-1.5 text-[13.5px] font-medium">
            Show more
          </button>
        </div>
      )}
    </div>
  );
});
