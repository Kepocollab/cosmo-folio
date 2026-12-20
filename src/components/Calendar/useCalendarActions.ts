import { useCallback, useEffect, useRef, useState } from "react";
import { exportEventsToIcs, parseIcsWithReport } from "../../lib/ics";
import { downloadBlobFile } from "../../lib/workspaceBackup";
import { captureWorkspaceSnapshot } from "../../store/undoHistory";
import { mergeImportedIcsEvents } from "../../store/workspaceLinks";
import { getState, workspaceActions } from "../../store/workspaceStore";
import type { CalendarEvent, CalendarViewMode, ToastAction } from "../../types";
import { hasFloatingOverlay } from "../shared/ModalShell";

export interface LastDroppedState {
  eventId: string;
  targetIso: string;
}

export type CalendarNotifyFn = (
  msg: string,
  tone?: "neutral" | "accent" | "danger",
  action?: ToastAction,
) => void;

export interface UseCalendarActionsParams {
  events: CalendarEvent[];
  isActive: boolean;
  modalOpen: boolean;
  selectedDate: string;
  stepPeriod: (delta: number) => void;
  jumpToday: () => void;
  openQuickAdd: (iso: string, startTime?: string, endTime?: string) => void;
  onViewModeChange: (mode: CalendarViewMode) => void;
  onNotify: CalendarNotifyFn;
}

function isEditableTarget(el: HTMLElement | null): boolean {
  return Boolean(
    el &&
      (el.isContentEditable ||
        el.tagName === "INPUT" ||
        el.tagName === "TEXTAREA" ||
        el.tagName === "SELECT"),
  );
}

function focusGlobalSearch(): void {
  if (typeof document === "undefined") return;
  const searchBtn = document.querySelector<HTMLButtonElement>(
    'header button[aria-label="Search (⌘K)"]',
  );
  searchBtn?.click();
}

export function useCalendarActions({
  events,
  isActive,
  modalOpen,
  selectedDate,
  stepPeriod,
  jumpToday,
  openQuickAdd,
  onViewModeChange,
  onNotify,
}: UseCalendarActionsParams) {
  const [lastDropped, setLastDropped] = useState<LastDroppedState | null>(null);
  const dropTimerRef = useRef<number | null>(null);

  useEffect(
    () => () => {
      if (dropTimerRef.current !== null) window.clearTimeout(dropTimerRef.current);
    },
    [],
  );

  const triggerDropSettle = useCallback((eventId: string, targetIso: string) => {
    setLastDropped({ eventId, targetIso });
    if (dropTimerRef.current !== null) window.clearTimeout(dropTimerRef.current);
    dropTimerRef.current = window.setTimeout(() => {
      setLastDropped(null);
      dropTimerRef.current = null;
    }, 450);
  }, []);

  const handleExportIcs = useCallback(() => {
    downloadBlobFile(
      "folio-calendar.ics",
      exportEventsToIcs(events),
      "text/calendar;charset=utf-8",
    );
    onNotify(
      `Exported ${events.length} event${events.length === 1 ? "" : "s"} to .ics`,
      "accent",
    );
  }, [events, onNotify]);

  const handleImportIcs = useCallback(
    async (file: File) => {
      try {
        const report = parseIcsWithReport(await file.text());
        const snapshot = captureWorkspaceSnapshot(getState());
        const cancelledSet = new Set(report.cancelledIds);
        const matchedCancelCount = snapshot.events.filter((ev) => cancelledSet.has(ev.id)).length;
        let removedCount = 0;
        for (const id of cancelledSet) {
          if (workspaceActions.deleteEvent(id)) removedCount += 1;
        }
        const survivingEvents = snapshot.events.filter((ev) => !cancelledSet.has(ev.id));
        const incoming = report.events.filter((ev) => !cancelledSet.has(ev.id));
        if (incoming.length === 0 && removedCount === 0) {
          if (matchedCancelCount === 0) onNotify("No valid events found in this .ics file", "danger");
          return;
        }
        const merged = mergeImportedIcsEvents(survivingEvents, incoming);
        const importedCount = merged.length > 0 ? workspaceActions.upsertEventsBatch(merged) : 0;
        if (merged.length > 0 && importedCount === 0) {
          if (removedCount > 0) {
            onNotify(`Cancelled ${removedCount} event${removedCount === 1 ? "" : "s"}, but new events could not be saved`, "danger", {
              label: "Undo",
              onClick: () => { if (workspaceActions.restoreWorkspaceSnapshot(snapshot)) onNotify("Calendar import undone", "neutral"); },
            });
          }
          return;
        }

        const notes: string[] = [];
        if (importedCount > 0) notes.push(`Imported ${importedCount} event${importedCount === 1 ? "" : "s"}`);
        if (removedCount > 0) notes.push(`${removedCount} cancelled`);
        if (report.recurringExpandedCount > 0) notes.push(`${report.recurringExpandedCount} recurring`);
        if (report.skippedCount > 0) notes.push(`${report.skippedCount} skipped`);
        if (report.timezoneWarnings > 0) notes.push(`${report.timezoneWarnings} timezone warning${report.timezoneWarnings === 1 ? "" : "s"}`);

        onNotify(notes.join(" · "), "accent", {
          label: "Undo",
          onClick: () => {
            if (workspaceActions.restoreWorkspaceSnapshot(snapshot)) onNotify("Calendar import undone", "neutral");
          },
        });
      } catch {
        onNotify("Unable to read .ics file", "danger");
      }
    },
    [onNotify],
  );

  const handleImportIcsSync = useCallback(
    (file: File) => {
      void handleImportIcs(file);
    },
    [handleImportIcs],
  );

  useEffect(() => {
    if (!isActive) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.metaKey ||
        e.ctrlKey ||
        e.altKey ||
        e.defaultPrevented ||
        modalOpen ||
        hasFloatingOverlay()
      ) {
        return;
      }
      const target = e.target as HTMLElement | null;
      if (isEditableTarget(target)) return;
      const key = e.key.toLowerCase();
      if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
        if (target?.closest('[role="tablist"]')) return;
        e.preventDefault();
        stepPeriod(e.key === "ArrowRight" ? 1 : -1);
      } else if (key === "t") {
        e.preventDefault();
        jumpToday();
      } else if (key === "n") {
        e.preventDefault();
        openQuickAdd(selectedDate);
      } else if (key === "m") {
        e.preventDefault();
        onViewModeChange("month");
      } else if (key === "w") {
        e.preventDefault();
        onViewModeChange("week");
      } else if (key === "a") {
        e.preventDefault();
        onViewModeChange("agenda");
      } else if (e.key === "/") {
        e.preventDefault();
        focusGlobalSearch();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isActive, modalOpen, stepPeriod, jumpToday, openQuickAdd, selectedDate, onViewModeChange]);

  return {
    lastDropped,
    triggerDropSettle,
    handleExportIcs,
    handleImportIcsSync,
  };
}
