import { memo } from "react";
import { ArrowUpRight, Calendar, CalendarPlus, Check, MapPin } from "lucide-react";
import type { CalendarEvent, MailMessage, MailSuggestedEvent } from "../../types";
import { formatEventDateLabel, resolveMailSuggestedEvent } from "./mailHelpers";

/** Shared saved-bridge pill styling across Mail suggested events, gallery cards, and preview modal. */
export const MAIL_SAVED_PILL_CLASS =
  "js-press inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full border border-[var(--ok)]/25 bg-[var(--ok-tint)] font-medium text-[var(--ok)] transition-colors duration-150 hover:border-[var(--ok)]/40 motion-reduce:transition-none";

export interface MailSuggestedEventCardProps {
  message: MailMessage;
  suggestedEvent?: MailSuggestedEvent | null;
  scheduledEvent?: CalendarEvent;
  onAddToCalendar: (mail: MailMessage) => void;
  onJumpToCalendar?: (dateIso: string, eventId?: string) => void;
}

export const MailSuggestedEventCard = memo(function MailSuggestedEventCard({
  message,
  suggestedEvent,
  scheduledEvent,
  onAddToCalendar,
  onJumpToCalendar,
}: MailSuggestedEventCardProps) {
  const display =
    scheduledEvent ??
    (suggestedEvent !== undefined ? suggestedEvent : resolveMailSuggestedEvent(message));
  if (!display) return null;

  return (
    <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--line)] bg-[var(--surface-alt)] px-4 py-3">
      <div className="flex min-w-0 items-start gap-2.5">
        <Calendar className="mt-0.5 h-4 w-4 shrink-0 text-[var(--fg)]" strokeWidth={1.8} />
        <div className="min-w-0">
          <p className="truncate text-[13.5px] font-medium text-[var(--fg)]">
            {display.title}
          </p>
          <p className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 tabular-nums text-[12px] text-[var(--muted)]">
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
          className={`${MAIL_SAVED_PILL_CLASS} px-3.5 text-[12.5px]`}
        >
          <Check className="js-copy-pop h-3.5 w-3.5 shrink-0" strokeWidth={2.1} />
          <span>In Calendar · View</span>
          <ArrowUpRight className="h-3.5 w-3.5 shrink-0" strokeWidth={2} />
        </button>
      ) : (
        <button
          type="button"
          onClick={() => onAddToCalendar(message)}
          className="js-btn-ink inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full px-3.5 text-[12.5px] font-medium"
        >
          <CalendarPlus className="h-3.5 w-3.5 shrink-0" strokeWidth={1.85} />
          <span>Add to Calendar</span>
        </button>
      )}
    </div>
  );
});
