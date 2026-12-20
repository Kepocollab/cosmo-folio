import { memo, useCallback, useDeferredValue, useEffect, useMemo, useRef, useState, type DragEvent } from "react";
import { AnimatePresence, motion, useReducedMotion, type Variants } from "motion/react";
import { Upload } from "lucide-react";
import { EASE_OUT } from "../../lib/motion";
import type { CalendarEvent, MailMessage, ResourceItem, ResourceSectionId, ResourceSortMode } from "../../types";
import { AnimatedTabPanel } from "../shared/AnimatedTabPanel";
import { hasFloatingOverlay } from "../shared/ModalShell";
import { NewResourceModal } from "./NewResourceModal";
import { ResourceReaderOverlay } from "./ResourceReaderOverlay";
import { ResourcesFilterBar } from "./ResourcesFilterBar";
import { ResourcesListView } from "./ResourcesListView";
import { ResourcesSections } from "./ResourcesSections";
import {
  collectFolders, computeSectionCounts, filterAndSortResources,
  readDroppedFileAsResource, RESOURCE_SECTION_INDEX, RESOURCE_SECTIONS,
} from "./resourceHelpers";

export interface ResourcesViewProps {
  resources: ResourceItem[];
  events: CalendarEvent[];
  messages: MailMessage[];
  isActive: boolean;
  activeResourceId: string | null;
  newModalOpen: boolean;
  onSelectResource: (id: string | null) => void;
  onCloseNewModal: () => void;
  onAddResource: (input: Omit<ResourceItem, "id" | "createdAt" | "updatedAt">) => ResourceItem;
  onUpdateResource: (
    id: string,
    patch: Partial<Pick<ResourceItem, "title" | "content" | "folder" | "tags" | "sheet" | "isFavorite">>
  ) => void;
  onToggleFavorite: (id: string) => void;
  onDeleteResource: (resource: ResourceItem) => void;
  onOpenEvent: (eventId: string, date: string) => void;
  onOpenMail: (mailId: string) => void;
  onNotify: (msg: string, tone?: "neutral" | "accent" | "danger") => void;
}

const VIEW_MODE_KEY = "cosmo-folio.resources-view-mode";
const PAGE_BATCH = 48;
const isFileDrag = (e: DragEvent): boolean => Array.from(e.dataTransfer?.types ?? []).includes("Files");
const DROP_BANNER_VARIANTS: Variants = {
  initial: { opacity: 0, y: -8, scale: 0.98 },
  animate: { opacity: 1, y: 0, scale: 1, transition: { duration: 0.22, ease: EASE_OUT } },
  exit: { opacity: 0, y: -6, scale: 0.98, transition: { duration: 0.16, ease: EASE_OUT } },
};
const DROP_BANNER_REDUCED: Variants = { initial: { opacity: 0 }, animate: { opacity: 1, transition: { duration: 0.12 } }, exit: { opacity: 0, transition: { duration: 0.1 } } };

export const ResourcesView = memo(function ResourcesView({
  resources, events, messages, isActive, activeResourceId, newModalOpen,
  onSelectResource, onCloseNewModal, onAddResource, onUpdateResource,
  onToggleFavorite, onDeleteResource, onOpenEvent, onOpenMail, onNotify,
}: ResourcesViewProps) {
  const [section, setSection] = useState<ResourceSectionId>("all");
  const [sectionDir, setSectionDir] = useState(0);
  const [viewMode, setViewMode] = useState<"grid" | "list">(() => {
    try { return window.localStorage.getItem(VIEW_MODE_KEY) === "list" ? "list" : "grid"; }
    catch { return "grid"; }
  });
  const [folderFilter, setFolderFilter] = useState("all");
  const [sortMode, setSortMode] = useState<ResourceSortMode>("recent");
  const [favoritesOnly, setFavoritesOnly] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const deferredSearch = useDeferredValue(searchQuery);
  const [visibleLimit, setVisibleLimit] = useState(PAGE_BATCH);
  const [isDraggingOver, setIsDraggingOver] = useState(false);

  const reduced = useReducedMotion();
  const dragDepthRef = useRef(0);
  const loadMoreRef = useRef<HTMLDivElement | null>(null);

  const folders = useMemo(() => collectFolders(resources), [resources]);
  const effectiveFolder = folderFilter === "all" || folders.includes(folderFilter) ? folderFilter : "all";
  const dropTargetFolder = effectiveFolder !== "all" ? effectiveFolder : "Imported";

  const sectionCounts = useMemo(
    () => computeSectionCounts(resources, effectiveFolder, deferredSearch, favoritesOnly),
    [resources, effectiveFolder, deferredSearch, favoritesOnly]
  );
  const sectionOptions = useMemo(
    () => RESOURCE_SECTIONS.map((s) => ({ id: s.id, label: s.label, count: sectionCounts[s.id] })),
    [sectionCounts]
  );
  const filtered = useMemo(
    () => filterAndSortResources(resources, section, effectiveFolder, deferredSearch, sortMode, favoritesOnly),
    [resources, section, effectiveFolder, deferredSearch, sortMode, favoritesOnly]
  );
  const activeResource = useMemo(
    () => (activeResourceId ? resources.find((r) => r.id === activeResourceId) ?? null : null),
    [activeResourceId, resources]
  );
  const hasActiveFilters =
    section !== "all" || effectiveFolder !== "all" || Boolean(searchQuery.trim()) || favoritesOnly;

  useEffect(() => { setVisibleLimit(PAGE_BATCH); }, [section, effectiveFolder, deferredSearch, sortMode, favoritesOnly]);

  useEffect(() => {
    if (!isActive) { dragDepthRef.current = 0; setIsDraggingOver(false); }
  }, [isActive]);

  useEffect(() => {
    if (!isDraggingOver) return;
    const resetDrag = () => { dragDepthRef.current = 0; setIsDraggingOver(false); };
    window.addEventListener("dragend", resetDrag);
    return () => window.removeEventListener("dragend", resetDrag);
  }, [isDraggingOver]);

  useEffect(() => {
    const el = loadMoreRef.current;
    if (!el || (section === "all" && viewMode === "grid") || visibleLimit >= filtered.length) return;
    if (typeof IntersectionObserver === "undefined") { setVisibleLimit(filtered.length); return; }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setVisibleLimit((cur) => Math.min(filtered.length, cur + PAGE_BATCH));
        }
      },
      { rootMargin: "640px" }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [section, viewMode, visibleLimit, filtered.length]);

  const handleSelectSection = useCallback((next: ResourceSectionId) => {
    if (next === section) return;
    setSectionDir(RESOURCE_SECTION_INDEX[next] > RESOURCE_SECTION_INDEX[section] ? 1 : -1);
    setSection(next);
  }, [section]);

  const handleViewModeChange = useCallback((mode: "grid" | "list") => {
    if (mode === viewMode) return;
    setSectionDir(mode === "list" ? 1 : -1);
    setViewMode(mode);
    try { window.localStorage.setItem(VIEW_MODE_KEY, mode); } catch { /* ignore storage restrictions */ }
  }, [viewMode]);

  const handleFolderChange = useCallback((next: string) => { setSectionDir(0); setFolderFilter(next); }, []);
  const handleSortChange = useCallback((next: ResourceSortMode) => { setSectionDir(0); setSortMode(next); }, []);
  const handleToggleFavoritesOnly = useCallback(() => { setSectionDir(0); setFavoritesOnly((p) => !p); }, []);
  const handleShowMore = useCallback(() => setVisibleLimit((cur) => cur + PAGE_BATCH), []);

  const handleResetFilters = useCallback(() => {
    setSectionDir(0);
    setSection("all");
    setFolderFilter("all");
    setFavoritesOnly(false);
    setSearchQuery("");
  }, []);

  const handleCreateResource = useCallback(
    (input: Omit<ResourceItem, "id" | "createdAt" | "updatedAt">) => {
      const created = onAddResource(input);
      onCloseNewModal();
      onSelectResource(created.id);
      onNotify(`Created "${created.title}"`, "accent");
      return created;
    },
    [onAddResource, onCloseNewModal, onSelectResource, onNotify]
  );

  const handleDeleteResource = useCallback((resource: ResourceItem) => {
    if (activeResourceId === resource.id) onSelectResource(null);
    onDeleteResource(resource);
  }, [activeResourceId, onSelectResource, onDeleteResource]);

  const handleDragEnter = useCallback((e: DragEvent<HTMLDivElement>) => {
    if (!isActive || hasFloatingOverlay() || !isFileDrag(e)) return;
    e.preventDefault();
    dragDepthRef.current += 1;
    setIsDraggingOver(true);
  }, [isActive]);

  const handleDragOver = useCallback((e: DragEvent<HTMLDivElement>) => {
    if (!isActive || hasFloatingOverlay() || !isFileDrag(e)) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = "copy";
  }, [isActive]);

  const handleDragLeave = useCallback((e: DragEvent<HTMLDivElement>) => {
    if (!isFileDrag(e)) return;
    dragDepthRef.current = Math.max(0, dragDepthRef.current - 1);
    if (dragDepthRef.current === 0) setIsDraggingOver(false);
  }, []);

  const handleDrop = useCallback(async (e: DragEvent<HTMLDivElement>) => {
    if (!isActive || !isFileDrag(e)) return;
    e.preventDefault();
    dragDepthRef.current = 0;
    setIsDraggingOver(false);
    if (hasFloatingOverlay()) return;

    const created: ResourceItem[] = [];
    for (const file of Array.from(e.dataTransfer.files)) {
      try {
        const draft = await readDroppedFileAsResource(file, dropTargetFolder);
        if (draft) created.push(onAddResource(draft));
      } catch { /* skip unreadable file */ }
    }
    if (created.length === 1) onNotify(`Imported "${created[0].title}" into ${dropTargetFolder}`, "accent");
    else if (created.length > 1) onNotify(`Imported ${created.length} files into ${dropTargetFolder}`, "accent");
    else onNotify("Drop Markdown, text, CSV, SVG, or image files to import", "neutral");
  }, [isActive, dropTargetFolder, onAddResource, onNotify]);

  return (
    <div
      className="js-scroll-page h-full px-4 pt-5 pb-20 sm:px-6 md:px-8"
      onDragEnter={handleDragEnter}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={(e) => { void handleDrop(e); }}
    >
      <AnimatePresence>
        {isDraggingOver && (
          <motion.div
            key="resources-drop-banner"
            variants={reduced ? DROP_BANNER_REDUCED : DROP_BANNER_VARIANTS}
            initial="initial"
            animate="animate"
            exit="exit"
            className="js-glass-popover pointer-events-none fixed inset-x-4 top-16 z-40 mx-auto flex max-w-md items-center justify-center gap-2.5 rounded-[14px] border-2 border-dashed border-[var(--line-strong)] px-5 py-4 text-center text-[14px] font-medium text-[var(--fg)]"
          >
            <Upload className="h-4 w-4 shrink-0 text-[var(--fg)]" strokeWidth={1.8} />
            <span>Drop files to import into {dropTargetFolder}</span>
          </motion.div>
        )}
      </AnimatePresence>

      <div className="mx-auto w-full max-w-[1360px] space-y-5">
        <h1 className="sr-only">Resources</h1>

        <ResourcesFilterBar
          sectionOptions={sectionOptions} section={section} onSelectSection={handleSelectSection}
          viewMode={viewMode} onViewModeChange={handleViewModeChange}
          searchQuery={searchQuery} onSearchChange={setSearchQuery}
          favoritesOnly={favoritesOnly} onToggleFavoritesOnly={handleToggleFavoritesOnly}
          folders={folders} folderFilter={effectiveFolder} onFolderChange={handleFolderChange}
          sortMode={sortMode} onSortChange={handleSortChange}
        />

        <AnimatedTabPanel
          panelKey={`${viewMode}:${section}:${effectiveFolder}:${favoritesOnly ? "fav" : "all"}:${sortMode}`}
          direction={sectionDir}
          minHeight={240}
        >
          {viewMode === "list" ? (
            <div className="space-y-4">
              <ResourcesListView
                items={filtered.slice(0, visibleLimit)} hasActiveFilters={hasActiveFilters}
                onResetFilters={handleResetFilters} onSelectResource={onSelectResource}
                onToggleFavorite={onToggleFavorite} onDeleteResource={handleDeleteResource}
              />
              {visibleLimit < filtered.length && (
                <div ref={loadMoreRef} className="flex justify-center py-4">
                  <button type="button" onClick={handleShowMore} className="js-btn-subtle rounded-full px-4 py-1.5 text-[13.5px] font-medium">
                    Show more
                  </button>
                </div>
              )}
            </div>
          ) : (
            <ResourcesSections
              section={section} filtered={filtered} visibleLimit={visibleLimit} loadMoreRef={loadMoreRef}
              hasActiveFilters={hasActiveFilters} onSelectSection={handleSelectSection}
              onResetFilters={handleResetFilters} onShowMore={handleShowMore}
              onSelectResource={onSelectResource} onToggleFavorite={onToggleFavorite}
              onDeleteResource={handleDeleteResource}
            />
          )}
        </AnimatedTabPanel>
      </div>

      <ResourceReaderOverlay
        resource={activeResource} events={events} messages={messages} onClose={() => onSelectResource(null)}
        onUpdate={onUpdateResource} onToggleFavorite={onToggleFavorite}
        onDelete={handleDeleteResource} onOpenEvent={onOpenEvent} onOpenMail={onOpenMail}
      />

      <NewResourceModal
        open={newModalOpen} folders={folders} onClose={onCloseNewModal} onCreate={handleCreateResource}
      />
    </div>
  );
});
