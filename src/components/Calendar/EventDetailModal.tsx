import { useRef } from "react";
import { ArrowUpRight, Calendar, Clock, Download, FileText, Mail, MapPin, Trash2 } from "lucide-react";
import { exportEventsToIcs } from "../../lib/ics";
import { downloadBlobFile, slugifyFilename } from "../../lib/workspaceBackup";
import type { CalendarEvent } from "../../types/calendar";
import type { MailMessage } from "../../types/mail";
import type { ResourceItem } from "../../types/resources";
import { ModalShell } from "../shared/ModalShell";
import {
  CATEGORY_LABELS,
  formatAriaDate,
  resolveEventSwatch,
} from "./calendarUtils";

export interface EventDetailModalProps {
  event: CalendarEvent | null;
  resources: ResourceItem[];
  messages?: MailMessage[];
  onToggleDone: (id: string) => void;
  onEdit: (ev: CalendarEvent) => void;
  onDelete: (ev: CalendarEvent) => void;
  onOpenResource: (resourceId: string) => void;
  onOpenMail?: (mailId: string) => void;
  onClose: () => void;
}

export function EventDetailModal({
  event,
  resources,
  messages,
  onToggleDone,
  onEdit,
  onDelete,
  onOpenResource,
  onOpenMail,
  onClose,
}: EventDetailModalProps) {
  const lastEventRef = useRef<CalendarEvent | null>(event);
  if (event) lastEventRef.current = event;
  const shown = event ?? lastEventRef.current;

  const isDone = shown?.status === "done";
  const swatch = shown ? resolveEventSwatch(shown.color) : null;
  const linked = shown?.linkedResourceId
    ? resources.find((r) => r.id === shown.linkedResourceId)
    : undefined;
  const sourceMail = shown?.sourceMailId && messages
    ? messages.find((m) => m.id === shown.sourceMailId)
    : undefined;

  const dateLine = shown
    ? shown.endDate && shown.endDate !== shown.date
      ? `${formatAriaDate(shown.date)} – ${formatAriaDate(shown.endDate)}`
      : formatAriaDate(shown.date)
    : "";

  const timeLine = shown
    ? shown.startTime
      ? `${shown.startTime}${shown.endTime ? ` – ${shown.endTime}` : ""}`
      : "All day"
    : "";

  const footer = shown ? (
    <div className="flex w-full flex-wrap items-center justify-between gap-2">
      <div className="flex items-center gap-1">
        <button
          type="button"
          onClick={() => {
            onDelete(shown);
            onClose();
          }}
          className="js-press inline-flex min-h-[34px] items-center gap-1.5 rounded-full px-3 text-[13px] font-medium text-[var(--danger)] transition-colors hover:bg-[var(--danger-tint)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring-edge)]"
        >
          <Trash2 className="h-3.5 w-3.5" strokeWidth={1.8} />
          <span>Delete</span>
        </button>
        <button
          type="button"
          onClick={() => downloadBlobFile(`${slugifyFilename(shown.title, "event")}.ics`, exportEventsToIcs([shown]), "text/calendar;charset=utf-8")}
          aria-label="Export event as ICS"
          title="Export .ics"
          className="js-btn-ghost js-press inline-flex h-[34px] w-[34px] items-center justify-center rounded-full focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring-edge)]"
        >
          <Download className="h-3.5 w-3.5" strokeWidth={1.85} />
        </button>
      </div>

      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => onToggleDone(shown.id)}
          className="js-btn-subtle js-press min-h-[34px] rounded-full px-3.5 text-[13px] font-medium focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring-edge)]"
        >
          {isDone ? "Mark undone" : "Mark done"}
        </button>
        <button
          type="button"
          onClick={() => onEdit(shown)}
          className="js-btn-ink js-press min-h-[34px] rounded-full px-4 text-[13px] font-medium focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring-edge)]"
        >
          Edit
        </button>
      </div>
    </div>
  ) : undefined;

  return (
    <ModalShell
      open={event !== null}
      title="Event details"
      onClose={onClose}
      footer={footer}
      maxWidthClassName="max-w-[460px]"
    >
      {shown && swatch && (
        <div className="space-y-4">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <span
                className={`inline-flex rounded-full px-2.5 py-0.5 text-[11.5px] font-medium ${swatch.pill} ${swatch.text}`}
              >
                {CATEGORY_LABELS[shown.category]}
              </span>
              {shown.status === "provisional" && (
                <span className="inline-flex rounded-full bg-[var(--surface-alt)] px-2.5 py-0.5 text-[11.5px] font-medium text-[var(--muted)]">
                  Provisional
                </span>
              )}
              {isDone && (
                <span className="inline-flex rounded-full bg-[var(--surface-alt)] px-2.5 py-0.5 text-[11.5px] font-medium text-[var(--muted)]">
                  Done
                </span>
              )}
            </div>

            <h3 className="font-display text-[20px] font-semibold leading-snug tracking-[-0.02em]">
              <span
                data-done={isDone ? "true" : "false"}
                className={`js-strikethrough-line ${isDone ? "text-[var(--muted)]" : "text-[var(--fg)]"}`}
              >
                {shown.title}
              </span>
            </h3>
          </div>

          <div className="divide-y divide-[var(--line)] border-y border-[var(--line)] text-[13.5px]">
            <div className="flex items-center gap-2.5 py-2.5 tabular-nums text-[var(--fg)]">
              <Calendar className="h-4 w-4 shrink-0 text-[var(--muted)]" strokeWidth={1.8} />
              <span>{dateLine}</span>
            </div>

            <div className="flex items-center gap-2.5 py-2.5 tabular-nums text-[var(--fg)]">
              <Clock className="h-4 w-4 shrink-0 text-[var(--muted)]" strokeWidth={1.8} />
              <span>{timeLine}</span>
            </div>

            {shown.location && (
              <div className="flex items-center gap-2.5 py-2.5 text-[var(--fg)]">
                <MapPin className="h-4 w-4 shrink-0 text-[var(--muted)]" strokeWidth={1.8} />
                <span className="min-w-0 break-words">{shown.location}</span>
              </div>
            )}

            {linked && (
              <div className="py-2">
                <button
                  type="button"
                  onClick={() => {
                    onOpenResource(linked.id);
                    onClose();
                  }}
                  className="js-row-interactive flex min-h-[34px] w-full items-center justify-between gap-2 rounded-[10px] px-2 -mx-2 text-left text-[13.5px] font-medium text-[var(--accent)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring-edge)]"
                >
                  <span className="flex min-w-0 items-center gap-2">
                    <FileText className="h-4 w-4 shrink-0" strokeWidth={1.8} />
                    <span className="truncate">{linked.title}</span>
                  </span>
                  <ArrowUpRight className="h-3.5 w-3.5 shrink-0" strokeWidth={1.9} />
                </button>
              </div>
            )}

            {sourceMail && onOpenMail && (
              <div className="py-2">
                <button
                  type="button"
                  onClick={() => {
                    onOpenMail(sourceMail.id);
                    onClose();
                  }}
                  className="js-row-interactive flex min-h-[34px] w-full items-center justify-between gap-2 rounded-[10px] px-2 -mx-2 text-left text-[13.5px] font-medium text-[var(--accent)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring-edge)]"
                >
                  <span className="flex min-w-0 items-center gap-2">
                    <Mail className="h-4 w-4 shrink-0" strokeWidth={1.8} />
                    <span className="truncate">{sourceMail.subject}</span>
                  </span>
                  <ArrowUpRight className="h-3.5 w-3.5 shrink-0" strokeWidth={1.9} />
                </button>
              </div>
            )}
          </div>

          {shown.notes && shown.notes.trim().length > 0 && (
            <p className="whitespace-pre-wrap text-[14px] leading-relaxed text-[var(--fg)]/90">
              {shown.notes}
            </p>
          )}
        </div>
      )}
    </ModalShell>
  );
}
