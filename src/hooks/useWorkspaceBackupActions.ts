import { useCallback, useEffect, useMemo, useRef } from "react";
import { exportEventsToIcs } from "../lib/ics";
import { todayIso } from "../lib/isoDate";
import { deletePdfBlob } from "../lib/pdfBlobStore";
import { downloadBlobFile, parseFolderPack, parseWorkspaceBackup, serializeWorkspaceBackup } from "../lib/workspaceBackup";
import { captureWorkspaceSnapshot } from "../store/undoHistory";
import { workspaceActions } from "../store/useWorkspaceStore";
import { getState } from "../store/workspaceStore";
import type { ToastAction } from "../types";

type ShowToastFn = (message: string, opts?: { tone?: "neutral" | "accent" | "danger"; action?: ToastAction }) => void;

export function useWorkspaceBackupActions({
  showToast,
  resetSelection,
}: {
  showToast: ShowToastFn;
  resetSelection: () => void;
}) {
  const blobTimersRef = useRef<Map<string, number>>(new Map());

  useEffect(() => () => {
    for (const timer of blobTimersRef.current.values()) window.clearTimeout(timer);
    blobTimersRef.current.clear();
  }, []);

  const schedulePdfBlobPrune = useCallback((candidateIds: string[]): number[] => {
    const scheduled: number[] = [];
    for (const id of candidateIds) {
      const prev = blobTimersRef.current.get(id);
      if (prev !== undefined) window.clearTimeout(prev);
      const timer = window.setTimeout(() => {
        blobTimersRef.current.delete(id);
        if (!getState().resources.some((r) => r.id === id && r.hasLocalPdfBlob)) void deletePdfBlob(id);
      }, 8000);
      blobTimersRef.current.set(id, timer);
      scheduled.push(timer);
    }
    return scheduled;
  }, []);

  const showUndoRestore = useCallback((message: string, snapshot: ReturnType<typeof captureWorkspaceSnapshot>, removedPdfIds: string[] = []) => {
    const scheduledIds = removedPdfIds.length > 0 ? schedulePdfBlobPrune(removedPdfIds) : [];
    resetSelection();
    showToast(message, {
      tone: "accent",
      action: {
        label: "Undo",
        onClick: () => {
          if (workspaceActions.restoreWorkspaceSnapshot(snapshot)) {
            for (const timer of scheduledIds) window.clearTimeout(timer);
            for (const id of removedPdfIds) blobTimersRef.current.delete(id);
            showToast("Workspace restored", { tone: "neutral" });
          }
        },
      },
    });
  }, [resetSelection, schedulePdfBlobPrune, showToast]);

  const handleExportIcs = useCallback(() => {
    const events = getState().events;
    downloadBlobFile(`folio-calendar-${todayIso()}.ics`, exportEventsToIcs(events), "text/calendar;charset=utf-8");
    showToast(`Exported ${events.length} ${events.length === 1 ? "event" : "events"} (.ics)`, { tone: "accent" });
  }, [showToast]);

  const handleExportWorkspace = useCallback(() => {
    downloadBlobFile(`folio-backup-${todayIso()}.json`, serializeWorkspaceBackup(getState()), "application/json;charset=utf-8");
    showToast("Workspace backup exported", { tone: "accent" });
  }, [showToast]);

  const handleResetDemoData = useCallback((): boolean => {
    const snapshot = captureWorkspaceSnapshot(getState());
    const pdfIds = snapshot.resources.filter((r) => r.hasLocalPdfBlob).map((r) => r.id);
    if (!workspaceActions.resetDemoData()) return false;
    showUndoRestore("Demo workspace restored", snapshot, pdfIds);
    return true;
  }, [showUndoRestore]);

  const handleStartBlankWorkspace = useCallback((): boolean => {
    const snapshot = captureWorkspaceSnapshot(getState());
    const pdfIds = snapshot.resources.filter((r) => r.hasLocalPdfBlob).map((r) => r.id);
    if (!workspaceActions.startBlankWorkspace()) return false;
    showUndoRestore("Started blank workspace", snapshot, pdfIds);
    return true;
  }, [showUndoRestore]);

  const handleImportWorkspace = useCallback((file: File) => {
    void file.text().then((raw) => {
      const parsed = parseWorkspaceBackup(raw);
      if (!parsed) {
        const pack = parseFolderPack(raw);
        if (!pack) { showToast("Invalid backup or folder-pack JSON file", { tone: "danger" }); return; }
        if (pack.resources.length === 0 && pack.events.length === 0) {
          showToast("This folder pack is empty — nothing to import.", { tone: "neutral" });
          return;
        }
        const snapshot = captureWorkspaceSnapshot(getState());
        if (!workspaceActions.importFolderPack(pack)) return;
        showUndoRestore(
          `Imported "${pack.folder}" (${pack.resources.length} ${pack.resources.length === 1 ? "resource" : "resources"}, ${pack.events.length} ${pack.events.length === 1 ? "event" : "events"})`,
          snapshot,
        );
        return;
      }
      const snapshot = captureWorkspaceSnapshot(getState());
      const keptPdfIds = new Set(parsed.resources.filter((r) => r.hasLocalPdfBlob).map((r) => r.id));
      const removedPdfIds = snapshot.resources.filter((r) => r.hasLocalPdfBlob && !keptPdfIds.has(r.id)).map((r) => r.id);
      if (!workspaceActions.importWorkspaceState(parsed)) return;
      showUndoRestore(`Imported backup (${parsed.resources.length} resources, ${parsed.events.length} events)`, snapshot, removedPdfIds);
    }).catch(() => showToast("Unable to read backup file", { tone: "danger" }));
  }, [showUndoRestore, showToast]);

  return useMemo(() => ({
    handleExportIcs,
    handleExportWorkspace,
    handleResetDemoData,
    handleStartBlankWorkspace,
    handleImportWorkspace,
  }), [
    handleExportIcs,
    handleExportWorkspace,
    handleResetDemoData,
    handleStartBlankWorkspace,
    handleImportWorkspace,
  ]);
}
