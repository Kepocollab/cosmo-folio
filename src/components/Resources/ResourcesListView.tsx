import { memo, useEffect, useRef, useState } from "react";
import { Layers, Star, Trash2 } from "lucide-react";
import type { ResourceItem } from "../../types";
import { ResourceKindIcon } from "./ResourceCardMedia";
import {
  formatResourceKindLabel,
  formatResourceShortDate,
} from "./resourceHelpers";

export interface ResourcesListViewProps {
  items: ResourceItem[];
  hasActiveFilters: boolean;
  onResetFilters: () => void;
  onSelectResource: (id: string) => void;
  onToggleFavorite: (id: string) => void;
  onDeleteResource: (resource: ResourceItem) => void;
}

export const ResourcesListView = memo(function ResourcesListView({
  items,
  hasActiveFilters,
  onResetFilters,
  onSelectResource,
  onToggleFavorite,
  onDeleteResource,
}: ResourcesListViewProps) {
  const [poppedId, setPoppedId] = useState<string | null>(null);
  const popTimerRef = useRef<number | null>(null);

  useEffect(
    () => () => {
      if (popTimerRef.current !== null) window.clearTimeout(popTimerRef.current);
    },
    [],
  );

  const handleStarClick = (item: ResourceItem) => {
    if (!item.isFavorite) {
      setPoppedId(item.id);
      if (popTimerRef.current !== null) window.clearTimeout(popTimerRef.current);
      popTimerRef.current = window.setTimeout(() => {
        popTimerRef.current = null;
        setPoppedId(null);
      }, 280);
    }
    onToggleFavorite(item.id);
  };

  if (items.length === 0) {
    return (
      <div className="js-card js-view-enter flex min-h-[240px] flex-col items-center justify-center gap-3 rounded-[14px] p-10 text-center">
        <span className="flex h-11 w-11 items-center justify-center rounded-full bg-[var(--surface-alt)] text-[var(--muted)]">
          <Layers className="h-5 w-5" strokeWidth={1.6} />
        </span>
        <p className="text-[15px] font-medium text-[var(--fg)]">
          {hasActiveFilters ? "No resources match this view" : "No resources yet"}
        </p>
        {hasActiveFilters && (
          <button
            type="button"
            onClick={onResetFilters}
            className="js-btn-subtle rounded-full px-3.5 py-1.5 text-[13px] font-medium"
          >
            Reset filters
          </button>
        )}
      </div>
    );
  }

  return (
    <div className="divide-y divide-[var(--hairline)] overflow-hidden rounded-[14px] border border-[var(--line)] bg-[var(--surface)]">
      {items.map((item) => {
        const subtitle = `${item.folder} · ${formatResourceKindLabel(item.kind)}`;
        return (
          <div
            key={item.id}
            className="js-cv-row js-row-interactive group relative flex items-center gap-3 px-3.5 py-2.5"
          >
            <button
              type="button"
              onClick={() => onSelectResource(item.id)}
              className="flex min-w-0 flex-1 items-center gap-3 rounded-lg text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--focus-ring-edge)]"
            >
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[var(--surface-alt)] text-[var(--fg)]/80">
                <ResourceKindIcon kind={item.kind} className="h-4 w-4" />
              </span>

              <div className="min-w-0 flex-1">
                <div className="truncate text-[13.5px] font-medium text-[var(--fg)]">
                  {item.title}
                </div>
                <div className="truncate text-[12px] text-[var(--muted)]">
                  {subtitle}
                </div>
              </div>
            </button>

            <div className="flex shrink-0 items-center gap-2">
              {item.isFavorite && (
                <Star
                  aria-hidden="true"
                  className="h-3.5 w-3.5 text-[var(--warn)] transition-opacity group-hover:opacity-0 group-focus-within:opacity-0 [@media(hover:none)]:hidden"
                  strokeWidth={1.75}
                  fill="currentColor"
                />
              )}
              <span className="w-14 shrink-0 text-right tabular-nums text-[12px] text-[var(--muted)] transition-opacity group-hover:opacity-0 group-focus-within:opacity-0 [@media(hover:none)]:hidden sm:[@media(hover:none)]:inline sm:[@media(hover:none)]:opacity-100">
                {formatResourceShortDate(item.updatedAt)}
              </span>

              <div className="pointer-events-none absolute right-3 flex items-center gap-0.5 opacity-0 transition-opacity duration-150 group-hover:pointer-events-auto group-hover:opacity-100 group-focus-within:pointer-events-auto group-focus-within:opacity-100 [@media(hover:none)]:pointer-events-auto [@media(hover:none)]:static [@media(hover:none)]:opacity-100">
                <button
                  type="button"
                  onClick={() => handleStarClick(item)}
                  title={item.isFavorite ? "Remove from favorites" : "Add to favorites"}
                  aria-label={
                    item.isFavorite
                      ? `Remove ${item.title} from favorites`
                      : `Add ${item.title} to favorites`
                  }
                  aria-pressed={item.isFavorite}
                  className={`js-press pointer-events-none inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-md group-hover:pointer-events-auto group-focus-within:pointer-events-auto focus-visible:pointer-events-auto [@media(hover:none)]:pointer-events-auto hover:bg-[var(--surface-alt)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring-edge)] ${
                    poppedId === item.id ? "js-star-pop" : ""
                  } ${
                    item.isFavorite
                      ? "text-[var(--warn)]"
                      : "text-[var(--muted)] hover:text-[var(--fg)]"
                  }`}
                >
                  <Star
                    className="h-3.5 w-3.5"
                    strokeWidth={1.75}
                    fill={item.isFavorite ? "currentColor" : "none"}
                  />
                </button>

                <button
                  type="button"
                  onClick={() => onDeleteResource(item)}
                  title={`Delete ${item.title}`}
                  aria-label={`Delete ${item.title}`}
                  className="js-press pointer-events-none inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-md text-[var(--muted)] group-hover:pointer-events-auto group-focus-within:pointer-events-auto focus-visible:pointer-events-auto [@media(hover:none)]:pointer-events-auto hover:bg-[var(--danger-tint)] hover:text-[var(--danger)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring-edge)]"
                >
                  <Trash2 className="h-3.5 w-3.5" strokeWidth={1.75} />
                </button>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
});
