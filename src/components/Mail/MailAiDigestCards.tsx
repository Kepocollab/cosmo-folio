import { memo } from "react";
import { AlertTriangle, CalendarCheck2, CalendarPlus, Check, Mail } from "lucide-react";
import type { AiDigestAttachmentItem, AiDigestEventItem } from "../../lib/aiMailDigest";
import type { ResourceItem } from "../../types";
import { ResourceCardMedia } from "../Resources/ResourceCardMedia";
import { formatEventDateLabel } from "./mailHelpers";

export const DigestEventsSection = memo(function DigestEventsSection({
  events,
  unscheduledCount,
  onScheduleAll,
  onScheduleOne,
  onOpenMail,
  onJumpToCalendar,
}: {
  events: ReadonlyArray<AiDigestEventItem>;
  unscheduledCount: number;
  onScheduleAll: () => void;
  onScheduleOne: (mailId: string, suggestedIdx: number) => void;
  onOpenMail: (mailId: string) => void;
  onJumpToCalendar: (dateIso: string, eventId?: string) => void;
}) {
  if (events.length === 0) return null;
  return (
    <section aria-label="Detected deadlines and events" className="rounded-2xl border border-[var(--line)] bg-[var(--surface)] px-5 py-4 shadow-[var(--shadow-card)] sm:px-6">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-display tabular-nums text-[15.5px] font-semibold tracking-[-0.015em] text-[var(--fg)]">
          Detected events ({events.length})
        </h3>
        {unscheduledCount > 0 && (
          <button
            type="button"
            onClick={onScheduleAll}
            className="js-btn-ink js-press inline-flex h-8 items-center gap-1.5 rounded-full px-3.5 text-[12.5px] font-medium"
          >
            <CalendarCheck2 className="h-3.5 w-3.5 shrink-0" strokeWidth={1.9} />
            <span>Schedule all ({unscheduledCount})</span>
          </button>
        )}
      </div>

      <div className="divide-y divide-[var(--line)]">
        {events.map((item, idx) => (
          <div key={item.key} className="flex flex-wrap items-center justify-between gap-2.5 py-2.5">
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="truncate text-[13.5px] font-semibold text-[var(--fg)]">
                  {item.suggested.title}
                </span>
                {item.conflictTitles.length > 0 && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-[var(--warn-tint)] px-2 py-0.5 text-[11.5px] font-medium text-[var(--warn)]">
                    <AlertTriangle className="h-3 w-3 shrink-0" strokeWidth={2} />
                    <span>Overlaps {item.conflictTitles[0]}</span>
                  </span>
                )}
              </div>
              <p className="mt-0.5 tabular-nums text-[12px] text-[var(--muted)]">
                {[
                  formatEventDateLabel(item.suggested.date),
                  item.suggested.startTime ? `${item.suggested.startTime}${item.suggested.endTime ? `–${item.suggested.endTime}` : ""}` : "",
                  item.suggested.location,
                  item.fromName,
                ].filter(Boolean).join(" · ")}
              </p>
            </div>

            <div className="flex shrink-0 items-center gap-1.5">
              <button
                type="button"
                onClick={() => onOpenMail(item.mailId)}
                aria-label={`Open source email for ${item.suggested.title}`}
                title="Open source email"
                className="js-btn-ghost js-press inline-flex h-8 w-8 items-center justify-center rounded-full"
              >
                <Mail className="h-3.5 w-3.5" strokeWidth={1.85} />
              </button>
              {item.scheduledEventId ? (
                <button
                  type="button"
                  onClick={() => onJumpToCalendar(item.suggested.date, item.scheduledEventId ?? undefined)}
                  className="js-press inline-flex h-8 items-center gap-1.5 rounded-full bg-[var(--ok-tint)] px-3 text-[12px] font-medium text-[var(--ok)]"
                >
                  <Check className="h-3.5 w-3.5 shrink-0" strokeWidth={2.2} />
                  <span>In Calendar</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => onScheduleOne(item.mailId, idx)}
                  className="js-btn-subtle js-press inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-[12px] font-medium"
                >
                  <CalendarPlus className="h-3.5 w-3.5 shrink-0" strokeWidth={1.85} />
                  <span>Add</span>
                </button>
              )}
            </div>
          </div>
        ))}
      </div>
    </section>
  );
});

export const DigestAttachmentsSection = memo(function DigestAttachmentsSection({
  attachments,
  resourcesById,
  onOpenResource,
  onOpenMail,
}: {
  attachments: ReadonlyArray<AiDigestAttachmentItem>;
  resourcesById: ReadonlyMap<string, ResourceItem>;
  onOpenResource: (resourceId: string) => void;
  onOpenMail: (mailId: string) => void;
}) {
  if (attachments.length === 0) return null;
  return (
    <section aria-label="Extracted PDFs and attachments" className="space-y-3">
      <div className="flex items-center justify-between px-0.5">
        <h3 className="font-display tabular-nums text-[15.5px] font-semibold tracking-[-0.015em] text-[var(--fg)]">
          PDFs &amp; files auto-filed to Resources ({attachments.length})
        </h3>
      </div>

      <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
        {attachments.map((att) => {
          const savedRes = resourcesById.get(att.resourceId);
          return (
            <article key={`${att.mailId}:${att.attachmentId}`} className="js-card js-card-lift group flex flex-col overflow-hidden rounded-2xl">
              <button
                type="button"
                onClick={() => onOpenResource(att.resourceId)}
                aria-label={`Open ${att.title}`}
                className="relative block aspect-[16/10] w-full overflow-hidden bg-[var(--surface-alt)] text-left"
              >
                {savedRes ? (
                  <ResourceCardMedia resource={savedRes} />
                ) : (
                  <div className="flex h-full w-full items-center justify-center text-[12px] text-[var(--muted)]">{att.filename}</div>
                )}
              </button>
              <div className="flex items-center justify-between gap-2 border-t border-[var(--line)] bg-[var(--surface)] px-3 py-2.5">
                <div className="min-w-0 flex-1">
                  <button
                    type="button"
                    onClick={() => onOpenResource(att.resourceId)}
                    className="block max-w-full truncate text-left text-[13.5px] font-semibold text-[var(--fg)] hover:text-[var(--accent)]"
                  >
                    {att.title}
                  </button>
                  <div className="mt-0.5 flex min-h-[18px] items-center gap-1.5">
                    <span className="min-w-0 truncate text-[11.5px] leading-[1.35] text-[var(--muted)]">
                      {att.folder} · {att.sizeLabel}
                    </span>
                    {att.isNew && (
                      <span
                        data-digest-new-badge="true"
                        className="shrink-0 rounded-full bg-[var(--accent-tint)] px-1.5 py-px text-[11.5px] font-semibold leading-[1.3] text-[var(--accent)]"
                      >
                        New
                      </span>
                    )}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onOpenMail(att.mailId)}
                  aria-label={`Open source email ${att.mailSubject}`}
                  title={att.mailSubject}
                  className="js-btn-ghost js-press inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg"
                >
                  <Mail className="h-3.5 w-3.5" strokeWidth={1.8} />
                </button>
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
});
