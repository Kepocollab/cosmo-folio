import { memo, useMemo } from "react";
import {
  AlertTriangle,
  ArrowUpRight,
  Calendar,
  CalendarCheck2,
  CalendarPlus,
  Check,
  MapPin,
} from "lucide-react";
import { findEventConflicts } from "../../lib/scheduleConflicts";
import type { CalendarEvent, MailMessage, MailSuggestedEvent } from "../../types";
import { formatEventDateLabel } from "./mailHelpers";

/** Shared saved-bridge pill styling across Mail suggested events, gallery cards, and preview modal. */
export const MAIL_SAVED_PILL_CLASS =
  "js-press inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full border border-[var(--ok)]/25 bg-[var(--ok-tint)] font-medium text-[var(--ok)] transition-colors duration-150 hover:border-[var(--ok)]/40 motion-reduce:transition-none";

export interface MailSuggestedEventCardProps {
  message: MailMessage;
  suggestedEvent: MailSuggestedEvent;
  scheduledEvent?: CalendarEvent;
  allEvents?: ReadonlyArray<CalendarEvent>;
  isPulsed?: boolean;
  onAddToCalendar: (mail: MailMessage, suggested?: MailSuggestedEvent) => void;
  onJumpToCalendar?: (dateIso: string, eventId?: string) => void;
}

export const MailSuggestedEventCard = memo(function MailSuggestedEventCard({
  message,
  suggestedEvent,
  scheduledEvent,
  allEvents,
  isPulsed = false,
  onAddToCalendar,
  onJumpToCalendar,
}: MailSuggestedEventCardProps) {
  const display = scheduledEvent ?? suggestedEvent;
  const conflicts = useMemo(
    () =>
      display.startTime && allEvents && allEvents.length > 0
        ? findEventConflicts(
            {
              date: display.date,
              endDate:
                "endDate" in display && typeof display.endDate === "string"
                  ? display.endDate
                  : undefined,
              startTime: display.startTime,
              endTime: display.endTime,
            },
            allEvents,
            scheduledEvent?.id,
          )
        : [],
    [display, allEvents, scheduledEvent?.id],
  );

  const hasTimeSlot = Boolean(display.startTime);
  const conflictLabel =
    conflicts.length === 0
      ? "Free slot"
      : `Overlaps ${conflicts[0].title}${conflicts.length > 1 ? ` +${conflicts.length - 1}` : ""}`;

  return (
    <div
      data-suggestion-date={display.date}
      data-pulse={isPulsed ? "true" : undefined}
      className={`flex flex-wrap items-center justify-between gap-2.5 rounded-xl border px-3.5 py-2 transition-colors duration-300 ease-[var(--ease-out)] motion-reduce:transition-none ${
        isPulsed
          ? "border-[var(--line-strong)] bg-[var(--surface-hover)] outline outline-1 outline-[var(--line-strong)]"
          : "border-[var(--line)] bg-[var(--surface-alt)]"
      }`}
    >
      <div className="flex min-w-0 flex-1 items-start gap-2.5">
        <Calendar className="mt-0.5 h-4 w-4 shrink-0 text-[var(--fg)]" strokeWidth={1.8} />
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
            <p className="truncate text-[13.5px] font-medium text-[var(--fg)]">
              {display.title}
            </p>
            {hasTimeSlot && (!scheduledEvent || conflicts.length > 0) && (
              <span
                title={
                  conflicts.length > 0
                    ? conflicts.map((c) => c.title).join(", ")
                    : "No overlapping timed events"
                }
                className={`inline-flex max-w-[220px] shrink-0 items-center gap-1 text-[11.5px] font-medium ${
                  conflicts.length > 0 ? "text-[var(--warn)]" : "text-[var(--ok)]"
                }`}
              >
                {conflicts.length > 0 ? (
                  <AlertTriangle className="h-3 w-3 shrink-0" strokeWidth={2} />
                ) : (
                  <CalendarCheck2 className="h-3 w-3 shrink-0" strokeWidth={2} />
                )}
                <span className="truncate">{conflictLabel}</span>
              </span>
            )}
          </div>
          <p className="mt-0.5 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 tabular-nums text-[12px] text-[var(--muted)]">
            <span className="whitespace-nowrap">{formatEventDateLabel(display.date)}</span>
            {display.startTime && (
              <span className="whitespace-nowrap">
                {display.startTime}
                {display.endTime ? `–${display.endTime}` : ""}
              </span>
            )}
            {display.location && (
              <span className="inline-flex min-w-0 items-center gap-1">
                <MapPin className="h-3 w-3 shrink-0" strokeWidth={1.8} />
                <span className="truncate">{display.location}</span>
              </span>
            )}
          </p>
        </div>
      </div>

      {scheduledEvent && onJumpToCalendar ? (
        <button
          type="button"
          onClick={() => onJumpToCalendar(scheduledEvent.date, scheduledEvent.id)}
          className={`${MAIL_SAVED_PILL_CLASS} px-3 text-[12px]`}
        >
          <Check className="js-copy-pop h-3.5 w-3.5 shrink-0" strokeWidth={2.1} />
          <span>In Calendar · View</span>
          <ArrowUpRight className="h-3.5 w-3.5 shrink-0" strokeWidth={2} />
        </button>
      ) : (
        <button
          type="button"
          onClick={() => onAddToCalendar(message, suggestedEvent)}
          className="js-btn-ink inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full px-3 text-[12px] font-medium"
        >
          <CalendarPlus className="h-3.5 w-3.5 shrink-0" strokeWidth={1.85} />
          <span>Add to Calendar</span>
        </button>
      )}
    </div>
  );
});
