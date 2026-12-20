import { useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { ArrowUpRight, Calendar, Check, Clock, Download, FilePlus2, Mail, MapPin, Reply, Trash2 } from "lucide-react";
import { exportEventsToIcs } from "../../lib/ics";
import { EASE_OUT, PILL_VARIANTS, REDUCED_FADE } from "../../lib/motion";
import { downloadBlobFile, slugifyFilename } from "../../lib/workspaceBackup";
import { getEventResourceIds } from "../../store/workspaceLinks";
import { workspaceActions } from "../../store/workspaceStore";
import type { CalendarEvent } from "../../types/calendar";
import type { MailAttachment, MailMessage } from "../../types/mail";
import type { ResourceItem } from "../../types/resources";
import { ResourceKindIcon } from "../Resources/ResourceCardMedia";
import { ModalShell } from "../shared/ModalShell";
import { CATEGORY_LABELS, resolveEventSwatch } from "./calendarUtils";
import { formatEventDateLine, formatEventTimeLine, useEscapeCancel } from "./eventEditorHelpers";

export interface EventDetailComposeDraft {
  toEmail?: string;
  subject?: string;
  body?: string;
  attachments?: MailAttachment[];
}

export interface EventDetailModalProps {
  event: CalendarEvent | null;
  resources: ResourceItem[];
  messages?: MailMessage[];
  onToggleDone: (id: string) => void;
  onEdit: (ev: CalendarEvent) => void;
  onDelete: (ev: CalendarEvent) => boolean | void;
  onOpenResource: (resourceId: string, edit?: boolean) => void;
  onOpenMail?: (mailId: string) => void;
  onOpenComposeDraft?: (draft: EventDetailComposeDraft) => void;
  onNotify?: (msg: string, tone?: "neutral" | "accent" | "danger") => void;
  onClose: () => void;
}

const ARROW_CLS =
  "h-3.5 w-3.5 shrink-0 transition-transform duration-150 ease-[var(--ease-out)] group-hover:translate-x-[1.5px] group-hover:-translate-y-[1.5px] motion-reduce:transition-none motion-reduce:group-hover:translate-x-0 motion-reduce:group-hover:translate-y-0";
const RING_CLS = "focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring-edge)]";

export function EventDetailModal({
  event, resources, messages, onToggleDone, onEdit, onDelete, onOpenResource, onOpenMail, onOpenComposeDraft, onNotify, onClose,
}: EventDetailModalProps) {
  const reduced = useReducedMotion();
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [exportedIcs, setExportedIcs] = useState(false);
  const exportTimerRef = useRef<number | null>(null);
  const lastEventRef = useRef<CalendarEvent | null>(event);
  if (event) lastEventRef.current = event;
  const shown = event ?? lastEventRef.current;

  const cancelDelete = useCallback(() => setConfirmDelete(false), []);
  useEscapeCancel(Boolean(event) && confirmDelete, cancelDelete);

  useEffect(() => {
    setConfirmDelete(false);
    setExportedIcs(false);
    if (exportTimerRef.current !== null) { window.clearTimeout(exportTimerRef.current); exportTimerRef.current = null; }
  }, [event?.id, event === null]);

  useEffect(() => () => { if (exportTimerRef.current !== null) window.clearTimeout(exportTimerRef.current); }, []);

  const isDone = shown?.status === "done";
  const swatch = shown ? resolveEventSwatch(shown.color) : null;
  const linkedResources = shown
    ? getEventResourceIds(shown)
        .map((id) => resources.find((r) => r.id === id))
        .filter((r): r is ResourceItem => Boolean(r))
    : [];
  const sourceMail = shown?.sourceMailId && messages ? messages.find((m) => m.id === shown.sourceMailId) : undefined;

  const deriveFolder = (ev: CalendarEvent): string => {
    const folders = Array.from(new Set(resources.map((r) => r.folder.trim()).filter(Boolean)));
    const code = /\b([A-Za-z]{2,5})\s*(\d{3})\b/.exec(ev.title);
    if (code) {
      const norm = `${code[1].toUpperCase()} ${code[2]}`;
      return folders.find((f) => f.toUpperCase().replace(/\s+/g, " ").includes(norm)) ?? norm;
    }
    if (linkedResources[0]?.folder.trim()) return linkedResources[0].folder.trim();
    const catHint = ev.category === "community" ? /community|pantry|aid/i : ev.category === "club" ? /club|robotics/i : null;
    if (catHint) { const hit = folders.find((f) => catHint.test(f)); if (hit) return hit; }
    return folders.find((f) => f.toLowerCase() === CATEGORY_LABELS[ev.category].toLowerCase()) ?? "General";
  };

  const handleCreateLinkedNote = () => {
    if (!shown) return;
    const dateLine = formatEventDateLine(shown);
    const timeLine = formatEventTimeLine(shown);
    const item = workspaceActions.addResource({
      title: `${shown.title} Notes`, kind: "note", folder: deriveFolder(shown), tags: ["event-note"], isFavorite: false,
      excerpt: `Notes for ${shown.title}`,
      content: `# ${shown.title}\n\n- Date: ${dateLine}\n- Time: ${timeLine}${shown.location ? `\n- Location: ${shown.location}` : ""}\n\n## Notes\n\n`,
      linkedEventIds: [shown.id],
    });
    if (!item) return;
    if (!workspaceActions.linkResourceToEvent(item.id, shown.id)) onNotify?.("Note created, but linking to event failed.", "danger");
    onClose();
    onOpenResource(item.id, true);
  };

  const handleReplyOrganizer = () => {
    if (!sourceMail || !onOpenComposeDraft || !shown) return;
    const subject = /^re:/i.test(sourceMail.subject.trim()) ? sourceMail.subject : `Re: ${sourceMail.subject}`;
    onClose();
    onOpenComposeDraft({
      toEmail: sourceMail.fromEmail,
      subject,
      body: `Hi ${sourceMail.fromName || "there"},\n\nRegarding "${shown.title}" (${formatEventDateLine(shown)}):\n\n`,
    });
  };

  const handleExportSingle = () => {
    if (!shown) return;
    downloadBlobFile(`${slugifyFilename(shown.title, "event")}.ics`, exportEventsToIcs([shown]), "text/calendar;charset=utf-8");
    setExportedIcs(true);
    if (exportTimerRef.current !== null) window.clearTimeout(exportTimerRef.current);
    exportTimerRef.current = window.setTimeout(() => { setExportedIcs(false); exportTimerRef.current = null; }, 1600);
  };

  const swapTransition = reduced ? { duration: 0.1 } : { duration: 0.15, ease: EASE_OUT };
  const swapInitial = reduced ? { opacity: 0 } : { opacity: 0, y: 3 };
  const swapExit = reduced ? { opacity: 0 } : { opacity: 0, y: -3 };

  const footer = shown ? (
    <div className="flex w-full flex-wrap items-center justify-between gap-2">
      <div className="grid items-center">
        <AnimatePresence initial={false}>
          {!confirmDelete ? (
            <motion.div
              key="detail-delete-idle" initial={swapInitial} animate={{ opacity: 1, y: 0 }} exit={swapExit}
              transition={swapTransition} className="[grid-area:1/1] flex items-center gap-1"
            >
              <button
                type="button" onClick={() => setConfirmDelete(true)}
                className={`js-press inline-flex min-h-[34px] items-center gap-1.5 rounded-full px-3 text-[13px] font-medium text-[var(--danger)] transition-colors hover:bg-[var(--danger-tint)] ${RING_CLS}`}
              >
                <Trash2 className="h-3.5 w-3.5" strokeWidth={1.8} />
                <span>Delete</span>
              </button>
              <button
                type="button" onClick={handleExportSingle} aria-label="Export event as ICS"
                title={exportedIcs ? "Exported .ics" : "Export .ics"}
                className={`js-btn-ghost js-press inline-flex h-[34px] w-[34px] items-center justify-center rounded-full ${RING_CLS}`}
              >
                {exportedIcs ? <Check className="h-3.5 w-3.5 js-copy-pop text-[var(--ok)]" strokeWidth={2.2} /> : <Download className="h-3.5 w-3.5" strokeWidth={1.85} />}
              </button>
            </motion.div>
          ) : (
            <motion.div
              key="detail-delete-confirm" initial={swapInitial} animate={{ opacity: 1, y: 0 }} exit={swapExit}
              transition={swapTransition} className="[grid-area:1/1] flex items-center gap-1.5"
            >
              <button
                type="button" onClick={() => { setConfirmDelete(false); if (onDelete(shown) !== false) onClose(); }}
                className={`js-press inline-flex min-h-[34px] items-center rounded-full bg-[var(--danger-btn)] px-3 text-[13px] font-medium text-[var(--danger-fg)] transition-colors hover:bg-[var(--danger-btn-hover)] ${RING_CLS}`}
              >
                Confirm delete
              </button>
              <button
                type="button" onClick={cancelDelete}
                className={`js-btn-ghost js-press inline-flex min-h-[34px] items-center rounded-full px-2.5 text-[13px] font-medium text-[var(--muted)] ${RING_CLS}`}
              >
                Cancel
              </button>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      <div className="flex items-center gap-2">
        <button type="button" onClick={() => onToggleDone(shown.id)} className={`js-btn-subtle js-press min-h-[34px] rounded-full px-3.5 text-[13px] font-medium ${RING_CLS}`}>
          {isDone ? "Mark undone" : "Mark done"}
        </button>
        <button type="button" onClick={() => onEdit(shown)} className={`js-btn-ink js-press min-h-[34px] rounded-full px-4 text-[13px] font-medium ${RING_CLS}`}>
          Edit
        </button>
      </div>
    </div>
  ) : undefined;

  return (
    <ModalShell open={event !== null} title="Event details" onClose={onClose} footer={footer} maxWidthClassName="max-w-[460px]">
      {shown && swatch && (
        <div className="space-y-4">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className={`inline-flex rounded-full px-2.5 py-0.5 text-[11.5px] font-medium ${swatch.pill} ${swatch.text}`}>
                {CATEGORY_LABELS[shown.category]}
              </span>
              {shown.status === "provisional" && (
                <span className="inline-flex rounded-full bg-[var(--surface-alt)] px-2.5 py-0.5 text-[11.5px] font-medium text-[var(--muted)]">
                  Provisional
                </span>
              )}
              <AnimatePresence initial={false}>
                {isDone && (
                  <motion.span
                    key="ev-done-badge" variants={reduced ? REDUCED_FADE : PILL_VARIANTS}
                    initial="initial" animate="animate" exit="exit"
                    className="inline-flex rounded-full bg-[var(--surface-alt)] px-2.5 py-0.5 text-[11.5px] font-medium text-[var(--muted)]"
                  >
                    Done
                  </motion.span>
                )}
              </AnimatePresence>
            </div>

            <h3 className="font-display text-[20px] font-semibold leading-snug tracking-[-0.02em]">
              <span data-done={isDone ? "true" : "false"} className={`js-strikethrough-line ${isDone ? "text-[var(--muted)]" : "text-[var(--fg)]"}`}>
                {shown.title}
              </span>
            </h3>
          </div>

          <div className="divide-y divide-[var(--line)] border-y border-[var(--line)] text-[13.5px]">
            <div className="flex items-center gap-2.5 py-2.5 tabular-nums text-[var(--fg)]">
              <Calendar className="h-4 w-4 shrink-0 text-[var(--muted)]" strokeWidth={1.8} />
              <span>{formatEventDateLine(shown)}</span>
            </div>
            <div className="flex items-center gap-2.5 py-2.5 tabular-nums text-[var(--fg)]">
              <Clock className="h-4 w-4 shrink-0 text-[var(--muted)]" strokeWidth={1.8} />
              <span>{formatEventTimeLine(shown)}</span>
            </div>
            {shown.location && (
              <div className="flex items-center gap-2.5 py-2.5 text-[var(--fg)]">
                <MapPin className="h-4 w-4 shrink-0 text-[var(--muted)]" strokeWidth={1.8} />
                <span className="min-w-0 break-words">{shown.location}</span>
              </div>
            )}
            {linkedResources.length > 0 && (
              <div className="space-y-0.5 py-1.5">
                {linkedResources.map((res) => (
                  <button
                    key={res.id}
                    type="button" onClick={() => { onOpenResource(res.id); onClose(); }}
                    className={`group js-row-interactive -mx-2 flex min-h-[34px] w-[calc(100%+1rem)] items-center justify-between gap-2 rounded-[10px] px-2 text-left text-[13.5px] font-medium text-[var(--accent)] ${RING_CLS}`}
                  >
                    <span className="flex min-w-0 items-center gap-2">
                      <ResourceKindIcon kind={res.kind} className="h-4 w-4 shrink-0" />
                      <span className="truncate">{res.title}</span>
                    </span>
                    <ArrowUpRight className={ARROW_CLS} strokeWidth={1.9} />
                  </button>
                ))}
              </div>
            )}
            <div className="flex flex-wrap items-center gap-1.5 py-2">
              <button
                type="button" onClick={handleCreateLinkedNote}
                className={`js-btn-subtle js-press inline-flex min-h-[30px] items-center gap-1.5 rounded-full px-3 text-[12px] font-medium ${RING_CLS}`}
              >
                <FilePlus2 className="h-3.5 w-3.5 shrink-0" strokeWidth={1.85} />
                <span>Create linked note</span>
              </button>
              {sourceMail && onOpenComposeDraft && (
                <button
                  type="button" onClick={handleReplyOrganizer}
                  className={`js-btn-subtle js-press inline-flex min-h-[30px] items-center gap-1.5 rounded-full px-3 text-[12px] font-medium ${RING_CLS}`}
                >
                  <Reply className="h-3.5 w-3.5 shrink-0" strokeWidth={1.85} />
                  <span>Reply to organizer</span>
                </button>
              )}
            </div>
            {sourceMail && onOpenMail && (
              <div className="py-2">
                <button
                  type="button" onClick={() => { onOpenMail(sourceMail.id); onClose(); }}
                  className={`group js-row-interactive -mx-2 flex min-h-[34px] w-[calc(100%+1rem)] items-center justify-between gap-2 rounded-[10px] px-2 py-1 text-left text-[13.5px] font-medium text-[var(--accent)] ${RING_CLS}`}
                >
                  <span className="flex min-w-0 items-center gap-2">
                    <Mail className="h-4 w-4 shrink-0" strokeWidth={1.8} />
                    <span className="min-w-0">
                      <span className="block truncate">{sourceMail.subject}</span>
                      {sourceMail.fromName && (
                        <span className="block truncate text-[11.5px] font-normal text-[var(--muted)]">{sourceMail.fromName}</span>
                      )}
                    </span>
                  </span>
                  <ArrowUpRight className={ARROW_CLS} strokeWidth={1.9} />
                </button>
              </div>
            )}
          </div>

          {shown.notes && shown.notes.trim().length > 0 && (
            <p className="whitespace-pre-wrap text-[14px] leading-relaxed text-[var(--fg)]/90">{shown.notes}</p>
          )}
        </div>
      )}
    </ModalShell>
  );
}
