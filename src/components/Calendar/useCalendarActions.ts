import { useCallback, useEffect, useRef, useState } from "react";
import { exportEventsToIcs, parseIcsToEvents } from "../../lib/ics";
import type { CalendarEvent } from "../../types";
import { hasFloatingOverlay } from "../shared/ModalShell";

export interface LastDroppedState {
  eventId: string;
  targetIso: string;
}

export interface UseCalendarActionsParams {
  events: CalendarEvent[];
  isActive: boolean;
  modalOpen: boolean;
  selectedDate: string;
  stepPeriod: (delta: number) => void;
  jumpToday: () => void;
  openQuickAdd: (iso: string, startTime?: string, endTime?: string) => void;
  onUpsertEventsBatch: (batch: CalendarEvent[]) => void;
  onNotify: (msg: string, tone?: "neutral" | "accent" | "danger") => void;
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

export function useCalendarActions({
  events,
  isActive,
  modalOpen,
  selectedDate,
  stepPeriod,
  jumpToday,
  openQuickAdd,
  onUpsertEventsBatch,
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
    const url = URL.createObjectURL(
      new Blob([exportEventsToIcs(events)], { type: "text/calendar;charset=utf-8" }),
    );
    const link = Object.assign(document.createElement("a"), {
      href: url,
      download: "folio-calendar.ics",
    });
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    onNotify(
      `Exported ${events.length} event${events.length === 1 ? "" : "s"} to .ics`,
      "accent",
    );
  }, [events, onNotify]);

  const handleImportIcs = useCallback(
    async (file: File) => {
      try {
        const imported = parseIcsToEvents(await file.text());
        if (imported.length === 0) {
          onNotify("No valid events found in this .ics file", "danger");
          return;
        }
        const prevById = new Map(events.map((ev) => [ev.id, ev]));
        const merged = imported.map((ev) => {
          const prev = prevById.get(ev.id);
          if (!prev) return ev;
          return {
            ...ev,
            linkedResourceId: ev.linkedResourceId ?? prev.linkedResourceId,
            sourceMailId: ev.sourceMailId ?? prev.sourceMailId,
          };
        });
        onUpsertEventsBatch(merged);
        onNotify(
          `Imported ${merged.length} event${merged.length === 1 ? "" : "s"} from .ics`,
          "accent",
        );
      } catch {
        onNotify("Unable to read .ics file", "danger");
      }
    },
    [events, onUpsertEventsBatch, onNotify],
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
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isActive, modalOpen, stepPeriod, jumpToday, openQuickAdd, selectedDate]);

  return {
    lastDropped,
    triggerDropSettle,
    handleExportIcs,
    handleImportIcsSync,
  };
}
