import type { CSSProperties } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import type { CalendarPrefs, CalendarViewMode } from "../../types";
import { SlidingSegmentedControl } from "../shared/SlidingSegmentedControl";
import { CalendarPrefsPopover } from "./CalendarPrefsPopover";
import "./calendar-week.css";

const VIEW_OPTIONS: ReadonlyArray<{ id: CalendarViewMode; label: string }> = [
  { id: "month", label: "Month" },
  { id: "week", label: "Week" },
  { id: "agenda", label: "Agenda" },
];

export interface CalendarToolbarProps {
  title: string;
  titleKey: string;
  navDir: number;
  isAtToday?: boolean;
  viewMode: CalendarViewMode;
  prefs: CalendarPrefs;
  onViewModeChange: (mode: CalendarViewMode) => void;
  onStepPeriod: (delta: number) => void;
  onJumpToday: () => void;
  onUpdatePrefs: (next: CalendarPrefs) => void;
  onImportIcs: (file: File) => void;
  onExportIcs: () => void;
}

export function CalendarToolbar({
  title,
  titleKey,
  navDir,
  isAtToday = true,
  viewMode,
  prefs,
  onViewModeChange,
  onStepPeriod,
  onJumpToday,
  onUpdatePrefs,
  onImportIcs,
  onExportIcs,
}: CalendarToolbarProps) {
  const prevLabel = viewMode === "week" ? "Previous week" : "Previous month";
  const nextLabel = viewMode === "week" ? "Next week" : "Next month";
  const shiftPx = navDir === 0 ? "0px" : navDir > 0 ? "8px" : "-8px";

  return (
    <div className="flex flex-wrap items-center justify-between gap-2.5 sm:gap-3">
      <div className="flex min-w-0 flex-wrap items-center gap-2.5 sm:gap-3.5">
        <div className="relative flex min-h-8 min-w-[144px] shrink-0 items-center sm:min-h-9 sm:min-w-[208px]">
          <h1
            key={titleKey}
            style={{ "--cal-shift": shiftPx } as CSSProperties}
            className="cal-month-enter font-display whitespace-nowrap tabular-nums text-[22px] leading-8 font-semibold tracking-[-0.025em] text-[var(--fg)] sm:text-[26px] sm:leading-9"
          >
            {title}
          </h1>
        </div>

        <div className="inline-flex h-8 shrink-0 items-center gap-0.5 rounded-full border border-[var(--line)] bg-[var(--surface)] p-0.5 sm:h-7">
          <button
            type="button"
            onClick={() => onStepPeriod(-1)}
            title={prevLabel}
            aria-label={prevLabel}
            className="js-press inline-flex h-7 w-7 items-center justify-center rounded-full text-[var(--fg)] hover:bg-[var(--surface-alt)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring-edge)] sm:h-6 sm:w-6"
          >
            <ChevronLeft className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={onJumpToday}
            className={`js-press inline-flex h-7 items-center justify-center rounded-full px-2.5 text-[12px] font-medium leading-none transition-colors hover:bg-[var(--surface-alt)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring-edge)] sm:h-6 ${
              isAtToday ? "text-[var(--fg)]" : "text-[var(--accent)]"
            }`}
          >
            Today
          </button>
          <button
            type="button"
            onClick={() => onStepPeriod(1)}
            title={nextLabel}
            aria-label={nextLabel}
            className="js-press inline-flex h-7 w-7 items-center justify-center rounded-full text-[var(--fg)] hover:bg-[var(--surface-alt)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring-edge)] sm:h-6 sm:w-6"
          >
            <ChevronRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      <div className="flex max-w-full flex-wrap items-center gap-2">
        <SlidingSegmentedControl
          options={VIEW_OPTIONS}
          value={viewMode}
          onChange={onViewModeChange}
          variant="bar"
          ariaLabel="Calendar view"
          className="h-7"
          buttonClassName="h-6 px-2.5 py-0.5 text-[12px] leading-none sm:px-3"
        />

        <CalendarPrefsPopover
          prefs={prefs}
          onUpdatePrefs={onUpdatePrefs}
          onImportIcs={onImportIcs}
          onExportIcs={onExportIcs}
        />
      </div>
    </div>
  );
}
