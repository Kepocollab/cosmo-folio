import { memo, useEffect, useRef, useState } from "react";
import { Calendar, Mail, Star, Trash2 } from "lucide-react";
import type { ResourceItem } from "../../types";
import { ResourceKindIcon } from "./ResourceCardMedia";
import { ResourcesEmptyState } from "./ResourcesSections";
import { formatResourceKindLabel, formatResourceShortDate } from "./resourceHelpers";

export interface ResourcesListViewProps {
  items: ResourceItem[];
  hasActiveFilters: boolean;
  linkedEventCounts?: ReadonlyMap<string, number>;
  mailLinkedIds?: ReadonlySet<string>;
  focusedId?: string | null;
  onHoverResource?: (id: string | null) => void;
  onResetFilters: () => void;
  onNewResource?: () => void;
  onImportFile?: () => void;
  onRestoreSample?: () => void;
  onSelectResource: (id: string) => void;
  onToggleFavorite: (id: string) => void;
  onDeleteResource: (resource: ResourceItem) => void;
}

export const ResourcesListView = memo(function ResourcesListView({
  items, hasActiveFilters, linkedEventCounts, mailLinkedIds, focusedId, onHoverResource,
  onResetFilters, onNewResource, onImportFile, onRestoreSample,
  onSelectResource, onToggleFavorite, onDeleteResource,
}: ResourcesListViewProps) {
  const [poppedId, setPoppedId] = useState<string | null>(null);
  const popTimerRef = useRef<number | null>(null);

  useEffect(() => () => {
    if (popTimerRef.current !== null) window.clearTimeout(popTimerRef.current);
  }, []);

  const handleStarClick = (item: ResourceItem) => {
    if (!item.isFavorite) {
      setPoppedId(item.id);
      if (popTimerRef.current !== null) window.clearTimeout(popTimerRef.current);
      popTimerRef.current = window.setTimeout(() => { popTimerRef.current = null; setPoppedId(null); }, 280);
    }
    onToggleFavorite(item.id);
  };

  if (items.length === 0) {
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

  return (
    <div className="divide-y divide-[var(--hairline)] overflow-hidden rounded-[14px] border border-[var(--line)] bg-[var(--surface)]">
      {items.map((item) => {
        const subtitle = `${item.folder} · ${formatResourceKindLabel(item.kind)}`;
        const eventCount = linkedEventCounts?.get(item.id) ?? 0;
        const hasMail = mailLinkedIds?.has(item.id) ?? false;
        const isFocused = focusedId === item.id;
        return (
          <div
            key={item.id}
            data-resource-id={item.id}
            onMouseEnter={onHoverResource ? () => onHoverResource(item.id) : undefined}
            onMouseLeave={onHoverResource ? () => onHoverResource(null) : undefined}
            className={`js-cv-row js-row-interactive group relative flex items-center gap-3 px-3.5 py-2.5 ${
              isFocused ? "ring-2 ring-inset ring-[var(--focus-ring-edge)]" : ""
            }`}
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
                <div className="truncate text-[13.5px] font-medium text-[var(--fg)]">{item.title}</div>
                <div className="flex items-center gap-1.5">
                  <span className="min-w-0 truncate text-[12px] text-[var(--muted)]">{subtitle}</span>
                  {(eventCount > 0 || hasMail) && (
                    <span className="inline-flex shrink-0 items-center gap-1 text-[var(--muted)]/85">
                      {eventCount > 0 && (
                        <span title={`Linked to ${eventCount} event${eventCount === 1 ? "" : "s"}`} className="inline-flex items-center">
                          <Calendar className="h-3 w-3" strokeWidth={1.8} />
                        </span>
                      )}
                      {hasMail && (
                        <span title="Saved from email" className="inline-flex items-center">
                          <Mail className="h-3 w-3" strokeWidth={1.8} />
                        </span>
                      )}
                    </span>
                  )}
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

              <div className="js-touch-visible pointer-events-none absolute right-3 flex items-center gap-0.5 opacity-0 transition-opacity duration-150 group-hover:pointer-events-auto group-hover:opacity-100 group-focus-within:pointer-events-auto group-focus-within:opacity-100 [@media(hover:none)]:pointer-events-auto [@media(hover:none)]:static [@media(hover:none)]:opacity-100">
                <button
                  type="button"
                  onClick={() => handleStarClick(item)}
                  title={item.isFavorite ? "Remove from favorites" : "Add to favorites"}
                  aria-label={item.isFavorite ? `Remove ${item.title} from favorites` : `Add ${item.title} to favorites`}
                  aria-pressed={item.isFavorite}
                  className={`js-press js-touch-visible pointer-events-none inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-md group-hover:pointer-events-auto group-focus-within:pointer-events-auto focus-visible:pointer-events-auto hover:bg-[var(--surface-alt)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring-edge)] ${
                    poppedId === item.id ? "js-star-pop" : ""
                  } ${item.isFavorite ? "text-[var(--warn)]" : "text-[var(--muted)] hover:text-[var(--fg)]"}`}
                >
                  <Star className="h-3.5 w-3.5" strokeWidth={1.75} fill={item.isFavorite ? "currentColor" : "none"} />
                </button>
                <button
                  type="button"
                  onClick={() => onDeleteResource(item)}
                  title={`Delete ${item.title}`}
                  aria-label={`Delete ${item.title}`}
                  className="js-press js-touch-visible pointer-events-none inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-md text-[var(--muted)] group-hover:pointer-events-auto group-focus-within:pointer-events-auto focus-visible:pointer-events-auto hover:bg-[var(--danger-tint)] hover:text-[var(--danger)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring-edge)]"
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
