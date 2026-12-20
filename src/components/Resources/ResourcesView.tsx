import { memo, useCallback, useDeferredValue, useEffect, useMemo, useRef, useState, type ChangeEvent, type DragEvent } from "react";
import { AnimatePresence, motion, useReducedMotion, type Variants } from "motion/react";
import { Upload } from "lucide-react";
import { EASE_OUT, REDUCED_FADE } from "../../lib/motion";
import { deletePdfBlob, savePdfBlob } from "../../lib/pdfBlobStore";
import { downloadBlobFile, serializeFolderPack, slugifyFilename } from "../../lib/workspaceBackup";
import { captureWorkspaceSnapshot } from "../../store/undoHistory";
import { getEventResourceIds } from "../../store/workspaceLinks";
import { getState, workspaceActions } from "../../store/workspaceStore";
import type { CalendarEvent, MailAttachment, MailMessage, ResourceItem, ResourceSectionId, ResourceSortMode, ToastAction } from "../../types";
import { AnimatedTabPanel } from "../shared/AnimatedTabPanel";
import { hasFloatingOverlay } from "../shared/ModalShell";
import { NewResourceModal } from "./NewResourceModal";
import { ResourceReaderOverlay, type ResourceUpdatePatch } from "./ResourceReaderOverlay";
import { ResourcesFilterBar } from "./ResourcesFilterBar";
import { ResourcesListView } from "./ResourcesListView";
import { ResourcesSections } from "./ResourcesSections";
import {
  collectFolders, computeLinkIndices, computeSectionCounts, filterAndSortResources, importFileAsResource,
  RESOURCE_IMPORT_ACCEPT, RESOURCE_SECTION_INDEX, RESOURCE_SECTIONS, type ResourceDraft,
} from "./resourceHelpers";
import { useResourcesKeyboardShortcuts } from "./useResourcesKeyboardShortcuts";

type NotifyFn = (msg: string, tone?: "neutral" | "accent" | "danger", action?: ToastAction) => void;
type ComposeDraftRequest = { toEmail?: string; subject?: string; body?: string; attachments?: MailAttachment[] };
export interface ResourcesViewProps {
  resources: ResourceItem[];
  events: CalendarEvent[];
  messages: MailMessage[];
  isActive: boolean;
  activeResourceId: string | null;
  openInEdit?: boolean;
  newModalOpen: boolean;
  onSelectResource: (id: string | null, edit?: boolean) => void;
  onCloseNewModal: () => void;
  onOpenEvent: (eventId: string, date: string) => void;
  onOpenMail: (mailId: string) => void;
  onOpenEventDraft: (draft: CalendarEvent) => void;
  onOpenComposeDraft: (draft: ComposeDraftRequest) => void;
  onNotify: NotifyFn;
}

const VIEW_MODE_KEY = "cosmo-folio.resources-view-mode";
const PAGE_BATCH = 48;
const isFileDrag = (e: DragEvent): boolean => Array.from(e.dataTransfer?.types ?? []).includes("Files");
const DROP_VARIANTS: Variants = {
  initial: { opacity: 0, y: -8, scale: 0.98 },
  animate: { opacity: 1, y: 0, scale: 1, transition: { duration: 0.22, ease: EASE_OUT } },
  exit: { opacity: 0, y: -6, scale: 0.98, transition: { duration: 0.16, ease: EASE_OUT } },
};

export const ResourcesView = memo(function ResourcesView({
  resources, events, messages, isActive, activeResourceId, openInEdit = false, newModalOpen,
  onSelectResource, onCloseNewModal, onOpenEvent, onOpenMail,
  onOpenEventDraft, onOpenComposeDraft, onNotify,
}: ResourcesViewProps) {
  const [section, setSection] = useState<ResourceSectionId>("all");
  const [sectionDir, setSectionDir] = useState(0);
  const [viewMode, setViewMode] = useState<"grid" | "list">(() => {
    try { return window.localStorage.getItem(VIEW_MODE_KEY) === "list" ? "list" : "grid"; } catch { return "grid"; }
  });
  const [folderFilter, setFolderFilter] = useState("all");
  const [sortMode, setSortMode] = useState<ResourceSortMode>("recent");
  const [favoritesOnly, setFavoritesOnly] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const deferredSearch = useDeferredValue(searchQuery);
  const [visibleLimit, setVisibleLimit] = useState(PAGE_BATCH);
  const [isDraggingOver, setIsDraggingOver] = useState(false);
  const [localNewOpen, setLocalNewOpen] = useState(false);
  const [focusedId, setFocusedId] = useState<string | null>(null);
  const [hoveredId, setHoveredId] = useState<string | null>(null);

  const reduced = useReducedMotion();
  const dragDepthRef = useRef(0);
  const loadMoreRef = useRef<HTMLDivElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const filePickerRef = useRef<HTMLInputElement | null>(null);
  const blobTimersRef = useRef<Map<string, number>>(new Map());
  const isNewOpen = newModalOpen || localNewOpen;
  useEffect(() => () => { for (const t of blobTimersRef.current.values()) window.clearTimeout(t); blobTimersRef.current.clear(); }, []);
  const scheduleBlobPrune = useCallback((ids: string[]): number[] => ids.map((id) => {
    const prev = blobTimersRef.current.get(id); if (prev !== undefined) window.clearTimeout(prev);
    const t = window.setTimeout(() => { blobTimersRef.current.delete(id); if (!getState().resources.some((r) => r.id === id && r.hasLocalPdfBlob)) void deletePdfBlob(id); }, 8000);
    blobTimersRef.current.set(id, t); return t;
  }), []);
  const cancelBlobPrune = useCallback((ids: string[], timers: number[]) => {
    for (const t of timers) window.clearTimeout(t); for (const id of ids) blobTimersRef.current.delete(id);
  }, []);

  const folders = useMemo(() => collectFolders(resources), [resources]);
  const effectiveFolder = folderFilter === "all" || folders.includes(folderFilter) ? folderFilter : "all";
  const dropTargetFolder = effectiveFolder !== "all" ? effectiveFolder : "Imported";
  const { linkedEventCounts, mailLinkedIds } = useMemo(() => computeLinkIndices(resources, events), [resources, events]);
  const sectionCounts = useMemo(() => computeSectionCounts(resources, effectiveFolder, deferredSearch, favoritesOnly), [resources, effectiveFolder, deferredSearch, favoritesOnly]);
  const sectionOptions = useMemo(() => RESOURCE_SECTIONS.map((s) => ({ id: s.id, label: s.label, count: sectionCounts[s.id] })), [sectionCounts]);
  const filtered = useMemo(() => filterAndSortResources(resources, section, effectiveFolder, deferredSearch, sortMode, favoritesOnly), [resources, section, effectiveFolder, deferredSearch, sortMode, favoritesOnly]);
  const activeResource = useMemo(() => (activeResourceId ? resources.find((r) => r.id === activeResourceId) ?? null : null), [activeResourceId, resources]);
  const hasActiveFilters = section !== "all" || effectiveFolder !== "all" || Boolean(searchQuery.trim()) || favoritesOnly;

  useEffect(() => { setVisibleLimit(PAGE_BATCH); }, [section, effectiveFolder, deferredSearch, sortMode, favoritesOnly]);
  useEffect(() => { if (!isActive) { dragDepthRef.current = 0; setIsDraggingOver(false); } }, [isActive]);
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
    const observer = new IntersectionObserver((entries) => {
      if (entries.some((entry) => entry.isIntersecting)) setVisibleLimit((cur) => Math.min(filtered.length, cur + PAGE_BATCH));
    }, { rootMargin: "640px" });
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
    try { window.localStorage.setItem(VIEW_MODE_KEY, mode); } catch { /* ignore */ }
  }, [viewMode]);
  const handleOpenResource = useCallback((id: string, edit = false) => onSelectResource(id, edit), [onSelectResource]);
  const handleCloseNew = useCallback(() => { setLocalNewOpen(false); if (newModalOpen) onCloseNewModal(); }, [newModalOpen, onCloseNewModal]);
  const handleOpenNew = useCallback(() => setLocalNewOpen(true), []);
  const handleToggleFavorite = useCallback((id: string) => workspaceActions.toggleResourceFavorite(id), []);
  const handleUpdateResource = useCallback((id: string, patch: ResourceUpdatePatch): boolean => Boolean(workspaceActions.updateResource(id, patch)), []);
  const handleLinkEvent = useCallback((resId: string, evId: string) => { workspaceActions.linkResourceToEvent(resId, evId); }, []);
  const handleUnlinkEvent = useCallback((resId: string, evId: string) => { workspaceActions.unlinkResourceFromEvent(resId, evId); }, []);
  const handleRestoreSample = useCallback(() => {
    const snapshot = captureWorkspaceSnapshot(getState());
    const pdfIds = snapshot.resources.filter((r) => r.hasLocalPdfBlob).map((r) => r.id);
    if (!workspaceActions.resetDemoData()) return;
    const timers = pdfIds.length ? scheduleBlobPrune(pdfIds) : [];
    onNotify("Sample workspace restored", "accent", { label: "Undo", onClick: () => { cancelBlobPrune(pdfIds, timers); workspaceActions.restoreWorkspaceSnapshot(snapshot); } });
  }, [cancelBlobPrune, onNotify, scheduleBlobPrune]);
  const handleResetFilters = useCallback(() => { setSectionDir(0); setSection("all"); setFolderFilter("all"); setFavoritesOnly(false); setSearchQuery(""); }, []);

  const handleCreateResource = useCallback((input: ResourceDraft, options?: { pdfBlob?: Blob; openInEdit?: boolean }) => {
    const created = workspaceActions.addResource(input);
    if (!created) return null;
    if (options?.pdfBlob) {
      void savePdfBlob(created.id, options.pdfBlob).then((ok) => {
        if (!ok) { workspaceActions.updateResource(created.id, { hasLocalPdfBlob: false }); onNotify(`Saved "${created.title}", but PDF binary storage failed.`, "neutral"); }
      });
    }
    handleCloseNew();
    onSelectResource(created.id, Boolean(options?.openInEdit));
    onNotify(`Created "${created.title}"`, "accent");
    return created;
  }, [handleCloseNew, onSelectResource, onNotify]);

  const handleDeleteResource = useCallback((resource: ResourceItem) => {
    const idx = resources.findIndex((r) => r.id === resource.id);
    const extraEventIds = events.filter((ev) => getEventResourceIds(ev).includes(resource.id)).map((ev) => ev.id);
    const removed = workspaceActions.deleteResource(resource.id);
    if (!removed) return;
    if (activeResourceId === resource.id) onSelectResource(null);
    const pdfIds = removed.hasLocalPdfBlob ? [removed.id] : [];
    const timers = pdfIds.length ? scheduleBlobPrune(pdfIds) : [];
    onNotify(`Deleted "${removed.title}"`, "neutral", {
      label: "Undo",
      onClick: () => { cancelBlobPrune(pdfIds, timers); workspaceActions.restoreResource(removed, idx >= 0 ? idx : 0, extraEventIds); },
    });
  }, [resources, events, activeResourceId, cancelBlobPrune, onSelectResource, onNotify, scheduleBlobPrune]);

  const handleExportFolder = useCallback(() => {
    if (effectiveFolder === "all") return;
    const folderRes = resources.filter((r) => r.folder === effectiveFolder);
    const resIds = new Set(folderRes.map((r) => r.id));
    const evIds = new Set(folderRes.flatMap((r) => r.linkedEventIds ?? []));
    const folderEvs = events.filter((ev) => evIds.has(ev.id) || getEventResourceIds(ev).some((id) => resIds.has(id)));
    downloadBlobFile(`${slugifyFilename(effectiveFolder, "folder")}-pack.json`, serializeFolderPack(effectiveFolder, folderRes, folderEvs), "application/json;charset=utf-8");
    onNotify(`Exported "${effectiveFolder}" (${folderRes.length} ${folderRes.length === 1 ? "item" : "items"})`, "accent");
  }, [effectiveFolder, resources, events, onNotify]);

  const importFilesBatch = useCallback(async (files: File[]) => {
    const created: ResourceItem[] = [];
    const skipped: Array<{ name: string; error: string }> = [];
    for (const file of files) {
      try {
        const res = await importFileAsResource(file, dropTargetFolder);
        if (!res.ok) { skipped.push({ name: file.name, error: res.error }); continue; }
        const saved = workspaceActions.addResource(res.draft);
        if (!saved) { skipped.push({ name: file.name, error: "Could not save (browser storage full)." }); continue; }
        created.push(saved);
        if (res.pdfBlob) void savePdfBlob(saved.id, res.pdfBlob).then((ok) => { if (!ok) workspaceActions.updateResource(saved.id, { hasLocalPdfBlob: false }); });
      } catch { skipped.push({ name: file.name, error: `Could not read "${file.name}".` }); }
    }
    const names = skipped.slice(0, 3).map((s) => s.name).join(", ") + (skipped.length > 3 ? ` +${skipped.length - 3}` : "");
    if (created.length && skipped.length) onNotify(`Imported ${created.length} into ${dropTargetFolder} · Skipped ${skipped.length}: ${names}`, "neutral");
    else if (created.length === 1) onNotify(`Imported "${created[0].title}" into ${dropTargetFolder}`, "accent");
    else if (created.length > 1) onNotify(`Imported ${created.length} files into ${dropTargetFolder}`, "accent");
    else if (skipped.length === 1) onNotify(skipped[0].error, "danger");
    else if (skipped.length > 1) onNotify(`Skipped ${skipped.length} files: ${names}`, "danger");
    else onNotify("Drop Markdown, text, CSV, TSV, SVG, image, or PDF files to import", "neutral");
  }, [dropTargetFolder, onNotify]);

  const handleEmptyImport = useCallback((e: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    e.target.value = "";
    if (files.length > 0) void importFilesBatch(files);
  }, [importFilesBatch]);

  useResourcesKeyboardShortcuts({
    enabled: isActive && !activeResourceId && !isNewOpen,
    items: filtered, focusedId, hoveredId, searchInputRef,
    onFocusChange: setFocusedId, onOpenResource: (id) => handleOpenResource(id, false),
    onOpenNewModal: handleOpenNew, onToggleFavorite: handleToggleFavorite, onChangeViewMode: handleViewModeChange,
  });

  const handleDragEnter = useCallback((e: DragEvent<HTMLDivElement>) => {
    if (!isActive || hasFloatingOverlay() || !isFileDrag(e)) return;
    e.preventDefault(); dragDepthRef.current += 1; setIsDraggingOver(true);
  }, [isActive]);
  const handleDragOver = useCallback((e: DragEvent<HTMLDivElement>) => {
    if (!isActive || hasFloatingOverlay() || !isFileDrag(e)) return;
    e.preventDefault(); e.dataTransfer.dropEffect = "copy";
  }, [isActive]);
  const handleDragLeave = useCallback((e: DragEvent<HTMLDivElement>) => {
    if (!isFileDrag(e)) return;
    dragDepthRef.current = Math.max(0, dragDepthRef.current - 1);
    if (dragDepthRef.current === 0) setIsDraggingOver(false);
  }, []);
  const handleDrop = useCallback((e: DragEvent<HTMLDivElement>) => {
    if (!isActive || !isFileDrag(e)) return;
    e.preventDefault(); dragDepthRef.current = 0; setIsDraggingOver(false);
    if (!hasFloatingOverlay()) void importFilesBatch(Array.from(e.dataTransfer.files));
  }, [isActive, importFilesBatch]);

  const sharedListProps = {
    hasActiveFilters, linkedEventCounts, mailLinkedIds, focusedId, onHoverResource: setHoveredId,
    onResetFilters: handleResetFilters, onNewResource: handleOpenNew,
    onImportFile: () => filePickerRef.current?.click(), onRestoreSample: handleRestoreSample,
    onSelectResource: (id: string) => handleOpenResource(id, false),
    onToggleFavorite: handleToggleFavorite, onDeleteResource: handleDeleteResource,
  };

  return (
    <div className="js-scroll-page h-full px-4 pt-5 pb-20 sm:px-6 md:px-8" onDragEnter={handleDragEnter} onDragOver={handleDragOver} onDragLeave={handleDragLeave} onDrop={handleDrop}>
      <input ref={filePickerRef} type="file" multiple accept={RESOURCE_IMPORT_ACCEPT} className="hidden" onChange={handleEmptyImport} />
      <AnimatePresence>
        {isDraggingOver && (
          <motion.div key="resources-drop-banner" variants={reduced ? REDUCED_FADE : DROP_VARIANTS} initial="initial" animate="animate" exit="exit" className="js-glass-popover pointer-events-none fixed inset-x-4 top-16 z-40 mx-auto flex max-w-md items-center justify-center gap-2.5 rounded-[14px] border-2 border-dashed border-[var(--line-strong)] px-5 py-4 text-center text-[14px] font-medium text-[var(--fg)]">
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
          searchQuery={searchQuery} onSearchChange={setSearchQuery} searchInputRef={searchInputRef}
          favoritesOnly={favoritesOnly} onToggleFavoritesOnly={() => { setSectionDir(0); setFavoritesOnly((p) => !p); }}
          folders={folders} folderFilter={effectiveFolder} onFolderChange={(next) => { setSectionDir(0); setFolderFilter(next); }}
          onExportFolder={handleExportFolder} sortMode={sortMode} onSortChange={(next) => { setSectionDir(0); setSortMode(next); }}
        />
        <AnimatedTabPanel panelKey={`${viewMode}:${section}:${effectiveFolder}:${favoritesOnly ? "fav" : "all"}:${sortMode}`} direction={sectionDir} minHeight={240}>
          {viewMode === "list" ? (
            <div className="space-y-4">
              <ResourcesListView items={filtered.slice(0, visibleLimit)} {...sharedListProps} />
              {visibleLimit < filtered.length && (
                <div ref={loadMoreRef} className="flex justify-center py-4">
                  <button type="button" onClick={() => setVisibleLimit((cur) => cur + PAGE_BATCH)} className="js-btn-subtle rounded-full px-4 py-1.5 text-[13.5px] font-medium">Show more</button>
                </div>
              )}
            </div>
          ) : (
            <ResourcesSections section={section} filtered={filtered} visibleLimit={visibleLimit} loadMoreRef={loadMoreRef} onSelectSection={handleSelectSection} onShowMore={() => setVisibleLimit((cur) => cur + PAGE_BATCH)} {...sharedListProps} />
          )}
        </AnimatedTabPanel>
      </div>
      <ResourceReaderOverlay
        resource={activeResource} allResources={resources} events={events} messages={messages}
        initialEdit={openInEdit} onClose={() => onSelectResource(null)} onSelectResource={handleOpenResource}
        onUpdate={handleUpdateResource} onToggleFavorite={handleToggleFavorite} onDelete={handleDeleteResource}
        onOpenEvent={onOpenEvent} onOpenMail={onOpenMail} onOpenEventDraft={onOpenEventDraft}
        onOpenComposeDraft={onOpenComposeDraft} onLinkEvent={handleLinkEvent} onUnlinkEvent={handleUnlinkEvent} onNotify={onNotify}
      />
      <NewResourceModal open={isNewOpen} folders={folders} defaultFolder={effectiveFolder} onClose={handleCloseNew} onCreate={handleCreateResource} />
    </div>
  );
});
