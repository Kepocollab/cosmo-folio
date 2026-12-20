import { memo, useEffect, useMemo, useRef, useState, type MouseEvent } from "react";
import { Calendar, Mail, Star, Trash2 } from "lucide-react";
import type { ResourceItem } from "../../types";
import { ResourceCardMedia } from "./ResourceCardMedia";
import { formatResourceKindLabel } from "./resourceHelpers";
import { getChecklistProgress } from "./wikiLinkHelpers";

export interface ResourcePreviewCardProps {
  resource: ResourceItem;
  hideKindLabel?: boolean;
  linkedEventCount?: number;
  hasMailLink?: boolean;
  isFocused?: boolean;
  onHover?: (id: string | null) => void;
  onSelect: (id: string) => void;
  onToggleFavorite: (id: string) => void;
  onDelete: (resource: ResourceItem) => void;
}

export const ResourcePreviewCard = memo(function ResourcePreviewCard({
  resource,
  hideKindLabel = false,
  linkedEventCount = 0,
  hasMailLink = false,
  isFocused = false,
  onHover,
  onSelect,
  onToggleFavorite,
  onDelete,
}: ResourcePreviewCardProps) {
  const [starPop, setStarPop] = useState(false);
  const popTimerRef = useRef<number | null>(null);

  useEffect(() => () => {
    if (popTimerRef.current !== null) window.clearTimeout(popTimerRef.current);
  }, []);

  const handleStarClick = (e: MouseEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    if (!resource.isFavorite) {
      setStarPop(true);
      if (popTimerRef.current !== null) window.clearTimeout(popTimerRef.current);
      popTimerRef.current = window.setTimeout(() => { popTimerRef.current = null; setStarPop(false); }, 280);
    }
    onToggleFavorite(resource.id);
  };

  const handleDeleteClick = (e: MouseEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    onDelete(resource);
  };

  const metaLine = [resource.folder, hideKindLabel ? "" : formatResourceKindLabel(resource.kind)]
    .filter(Boolean)
    .join(" · ");
  const checklist = useMemo(
    () => (resource.kind === "note" || resource.kind === "pdf" ? getChecklistProgress(resource.content) : null),
    [resource.kind, resource.content],
  );
  const hasLinks = linkedEventCount > 0 || hasMailLink;

  return (
    <article
      data-resource-id={resource.id}
      onMouseEnter={onHover ? () => onHover(resource.id) : undefined}
      onMouseLeave={onHover ? () => onHover(null) : undefined}
      className={`js-card js-card-lift js-thumb-card group relative flex flex-col overflow-hidden rounded-[14px] ${
        isFocused ? "ring-2 ring-[var(--focus-ring-edge)]" : ""
      }`}
    >
      <button
        type="button"
        aria-label={`Open ${resource.title}`}
        onClick={() => onSelect(resource.id)}
        className="absolute inset-0 z-[1] cursor-pointer rounded-[14px] focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--focus-ring-edge)]"
      />

      <div className="js-preview-stage aspect-[5/4] w-full">
        <ResourceCardMedia resource={resource} />

        <div className="pointer-events-none absolute top-2 right-2 z-[2]">
          <button
            type="button"
            onClick={handleDeleteClick}
            title={`Delete ${resource.title}`}
            aria-label={`Delete ${resource.title}`}
            className="js-press js-touch-visible pointer-events-none inline-flex h-7 w-7 scale-95 cursor-pointer items-center justify-center rounded-full border border-[var(--line)] bg-[var(--surface)]/95 text-[var(--muted)] opacity-0 transition-[opacity,scale,transform,color,background-color,border-color] duration-150 group-hover:pointer-events-auto group-hover:scale-100 group-hover:opacity-100 focus-visible:pointer-events-auto focus-visible:scale-100 focus-visible:opacity-100 hover:border-[var(--danger)]/40 hover:bg-[color-mix(in_srgb,var(--danger)_14%,var(--surface))] hover:text-[var(--danger)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring-edge)] motion-reduce:scale-100"
          >
            <Trash2 className="h-3.5 w-3.5" strokeWidth={1.75} />
          </button>
        </div>
      </div>

      <div className="flex items-center justify-between gap-2 border-t border-[var(--line)] bg-[var(--surface)] py-2.5 pr-1.5 pl-3 sm:pr-2 sm:pl-3.5">
        <div className="min-w-0 flex-1">
          <div className="truncate text-[14px] font-medium leading-[1.35] text-[var(--fg)]">
            {resource.title}
          </div>
          <div className="flex items-center gap-1.5">
            {metaLine && (
              <span className="min-w-0 truncate text-[12.5px] leading-[1.35] text-[var(--muted)]">
                {metaLine}
              </span>
            )}
            {checklist && (
              <span
                aria-label={`${checklist.done} of ${checklist.total} items checked`}
                className="shrink-0 rounded-full border border-[var(--line)] bg-[var(--surface-alt)] px-1.5 py-px text-[11.5px] font-medium leading-[1.3] tabular-nums text-[var(--muted)]"
              >
                {checklist.done}/{checklist.total}
              </span>
            )}
            {hasLinks && (
              <span className="relative z-[2] inline-flex shrink-0 items-center gap-1 text-[var(--muted)]/85">
                {linkedEventCount > 0 && (
                  <span title={`Linked to ${linkedEventCount} event${linkedEventCount === 1 ? "" : "s"}`} className="inline-flex items-center">
                    <Calendar className="h-3 w-3" strokeWidth={1.8} />
                  </span>
                )}
                {hasMailLink && (
                  <span title="Saved from email" className="inline-flex items-center">
                    <Mail className="h-3 w-3" strokeWidth={1.8} />
                  </span>
                )}
              </span>
            )}
          </div>
        </div>

        <button
          type="button"
          onClick={handleStarClick}
          title={resource.isFavorite ? "Remove from favorites" : "Add to favorites"}
          aria-label={resource.isFavorite ? `Remove ${resource.title} from favorites` : `Add ${resource.title} to favorites`}
          aria-pressed={resource.isFavorite}
          className={`js-press pointer-events-auto relative z-[2] inline-flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-lg transition-[opacity,transform,color,background-color] duration-150 hover:bg-[var(--surface-hover)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring-edge)] ${
            starPop ? "js-star-pop" : ""
          } ${resource.isFavorite ? "text-[var(--warn)]" : "text-[var(--muted)] hover:text-[var(--fg)]"}`}
        >
          <Star className="h-3.5 w-3.5" strokeWidth={1.75} fill={resource.isFavorite ? "currentColor" : "none"} />
        </button>
      </div>
    </article>
  );
});
