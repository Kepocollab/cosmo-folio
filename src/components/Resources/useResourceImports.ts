import { useCallback, type ChangeEvent } from "react";
import { savePdfBlob } from "../../lib/pdfBlobStore";
import { downloadBlobFile, parseFolderPack, serializeFolderPack, slugifyFilename } from "../../lib/workspaceBackup";
import { getEventResourceIds } from "../../store/workspaceLinks";
import { workspaceActions } from "../../store/workspaceStore";
import type { CalendarEvent, ResourceItem, ToastAction } from "../../types";
import { importFileAsResource } from "./resourceHelpers";

type NotifyFn = (msg: string, tone?: "neutral" | "accent" | "danger", action?: ToastAction) => void;

interface UseResourceImportsOptions {
  resources: ResourceItem[];
  events: CalendarEvent[];
  effectiveFolder: string;
  dropTargetFolder: string;
  onNotify: NotifyFn;
}

export function useResourceImports({
  resources,
  events,
  effectiveFolder,
  dropTargetFolder,
  onNotify,
}: UseResourceImportsOptions) {
  const handleExportFolder = useCallback(() => {
    if (effectiveFolder === "all") return;
    const folderRes = resources.filter((r) => r.folder === effectiveFolder);
    const resIds = new Set(folderRes.map((r) => r.id));
    const evIds = new Set(folderRes.flatMap((r) => r.linkedEventIds ?? []));
    const folderEvs = events.filter(
      (ev) => evIds.has(ev.id) || getEventResourceIds(ev).some((id) => resIds.has(id)),
    );
    downloadBlobFile(
      `${slugifyFilename(effectiveFolder, "folder")}-pack.json`,
      serializeFolderPack(effectiveFolder, folderRes, folderEvs),
      "application/json;charset=utf-8",
    );
    onNotify(
      `Exported "${effectiveFolder}" (${folderRes.length} ${folderRes.length === 1 ? "item" : "items"})`,
      "accent",
    );
  }, [effectiveFolder, resources, events, onNotify]);

  const importFilesBatch = useCallback(async (files: File[]) => {
    const created: ResourceItem[] = [];
    const skipped: Array<{ name: string; error: string }> = [];
    let pdfFailures = 0;
    let pdfMetaFailures = 0;
    for (const file of files) {
      try {
        const res = await importFileAsResource(file, dropTargetFolder);
        if (!res.ok) { skipped.push({ name: file.name, error: res.error }); continue; }
        const saved = workspaceActions.addResource(res.draft);
        if (!saved) { skipped.push({ name: file.name, error: "Could not save (browser storage full)." }); continue; }
        created.push(saved);
        if (res.pdfBlob) {
          const ok = await savePdfBlob(saved.id, res.pdfBlob);
          if (!ok) {
            pdfFailures += 1;
            if (!workspaceActions.updateResource(saved.id, { hasLocalPdfBlob: false })) {
              pdfMetaFailures += 1;
            }
          }
        }
      } catch {
        skipped.push({ name: file.name, error: `Could not read "${file.name}".` });
      }
    }
    const pdfWarn = pdfFailures > 0
      ? ` · ${pdfFailures} PDF ${pdfFailures === 1 ? "binary" : "binaries"} failed to save locally${pdfMetaFailures > 0 ? " (metadata update also failed)" : ""}`
      : "";
    const names = skipped.slice(0, 3).map((s) => s.name).join(", ") + (skipped.length > 3 ? ` +${skipped.length - 3}` : "");
    const tone = pdfFailures > 0 || skipped.length > 0 ? "neutral" : "accent";
    if (created.length && skipped.length) onNotify(`Imported ${created.length} into ${dropTargetFolder} · Skipped ${skipped.length}: ${names}${pdfWarn}`, "neutral");
    else if (created.length === 1) onNotify(`Imported "${created[0].title}" into ${dropTargetFolder}${pdfWarn}`, tone);
    else if (created.length > 1) onNotify(`Imported ${created.length} files into ${dropTargetFolder}${pdfWarn}`, tone);
    else if (skipped.length === 1) onNotify(skipped[0].error, "danger");
    else if (skipped.length > 1) onNotify(`Skipped ${skipped.length} files: ${names}`, "danger");
    else onNotify("Drop Markdown, text, CSV, TSV, SVG, image, or PDF files to import", "neutral");
  }, [dropTargetFolder, onNotify]);

  const handleEmptyImport = useCallback((e: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    e.target.value = "";
    if (files.length > 0) void importFilesBatch(files);
  }, [importFilesBatch]);

  const handleImportPackFile = useCallback(async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    try {
      const pack = parseFolderPack(await file.text());
      if (!pack) { onNotify("Selected file isn't a valid Folio folder pack.", "danger"); return; }
      if (pack.resources.length === 0 && pack.events.length === 0) {
        onNotify("This folder pack is empty — nothing to import.", "neutral");
        return;
      }
      if (!workspaceActions.importFolderPack(pack)) {
        onNotify("Could not import folder pack (browser storage full).", "danger");
        return;
      }
      const evSuffix = pack.events.length > 0
        ? `, ${pack.events.length} ${pack.events.length === 1 ? "event" : "events"}`
        : "";
      onNotify(
        `Imported "${pack.folder}" (${pack.resources.length} ${pack.resources.length === 1 ? "item" : "items"}${evSuffix})`,
        "accent",
      );
    } catch {
      onNotify(`Could not read "${file.name}".`, "danger");
    }
  }, [onNotify]);

  return { handleExportFolder, importFilesBatch, handleEmptyImport, handleImportPackFile };
}
