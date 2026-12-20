import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { CalendarCheck2, Inbox } from "lucide-react";
import { scrollBehavior } from "../../lib/motion";
import { extractDateFromClause, extractTimeFromClause } from "../../store/mailSentenceParser";
import { workspaceActions } from "../../store/workspaceStore";
import type {
  CalendarEvent, MailAccount, MailAttachment, MailMessage, MailSuggestedEvent, ResourceItem, ToastAction,
} from "../../types";
import { MailAttachmentGallery } from "./MailAttachmentGallery";
import { MailBodyParagraphs } from "./MailBodyParagraphs";
import {
  findMatchingCalendarEvent, findSavedResourceForAttachment, formatEventDateLabel, formatMailFullDate, resolveMailSuggestedEvents,
} from "./mailHelpers";
import { MailReaderToolbar } from "./MailReaderToolbar";
import { MailReplyBox } from "./MailReplyBox";
import { MailSenderAvatar } from "./MailSenderAvatar";
import { MailSuggestedEventCard } from "./MailSuggestedEventCard";
import { MailThreadReplies } from "./MailThreadReplies";

const REPLY_KEY_PREFIX = "cosmo-folio.reply.";

function readReplyDraft(mailId: string): string {
  try { return typeof window !== "undefined" ? window.sessionStorage?.getItem(`${REPLY_KEY_PREFIX}${mailId}`) ?? "" : ""; }
  catch { return ""; }
}

function writeReplyDraft(mailId: string, text: string): void {
  try {
    if (typeof window === "undefined") return;
    if (text.trim()) window.sessionStorage?.setItem(`${REPLY_KEY_PREFIX}${mailId}`, text);
    else window.sessionStorage?.removeItem(`${REPLY_KEY_PREFIX}${mailId}`);
  } catch { /* ignore storage quota errors */ }
}

export interface MailReaderPaneProps {
  message: MailMessage | null;
  account: MailAccount | null;
  resources: ResourceItem[];
  events?: CalendarEvent[];
  hasVisibleMessages: boolean;
  replyTriggerRev: number;
  onBack?: () => void;
  onToggleRead: () => void;
  onToggleStar: () => void;
  onToggleArchive: () => void;
  onDelete: () => void;
  onSendReply: (body: string) => boolean | void;
  onAddToCalendar: (mail: MailMessage, suggested?: MailSuggestedEvent) => void;
  onJumpToCalendar?: (dateIso: string, eventId?: string) => void;
  onPreviewAttachment: (att: MailAttachment) => void;
  onSaveAttachmentToResources: (att: MailAttachment) => void;
  onOpenResource: (resourceId: string) => void;
  onNotify?: (msg: string, tone?: "neutral" | "accent" | "danger", action?: ToastAction) => void;
}

export const MailReaderPane = memo(function MailReaderPane({
  message, account, resources, events, hasVisibleMessages, replyTriggerRev, onBack,
  onToggleRead, onToggleStar, onToggleArchive, onDelete, onSendReply,
  onAddToCalendar, onJumpToCalendar, onPreviewAttachment, onSaveAttachmentToResources,
  onOpenResource, onNotify,
}: MailReaderPaneProps) {
  const [replyOpen, setReplyOpen] = useState(false);
  const [replyText, setReplyText] = useState("");
  const [pulsedIdx, setPulsedIdx] = useState<number | null>(null);
  const lastReplyTriggerRef = useRef(replyTriggerRev);
  const pulseTimerRef = useRef<number | null>(null);
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const eventsSectionRef = useRef<HTMLDivElement | null>(null);

  useLayoutEffect(() => {
    if (scrollContainerRef.current) scrollContainerRef.current.scrollTop = 0;
  }, [message?.id]);

  useEffect(() => {
    const saved = message?.id ? readReplyDraft(message.id) : "";
    setReplyOpen(Boolean(saved));
    setReplyText(saved);
    setPulsedIdx(null);
    if (pulseTimerRef.current !== null) { window.clearTimeout(pulseTimerRef.current); pulseTimerRef.current = null; }
  }, [message?.id]);

  useEffect(() => () => { if (pulseTimerRef.current !== null) window.clearTimeout(pulseTimerRef.current); }, []);

  useEffect(() => {
    if (replyTriggerRev === lastReplyTriggerRef.current) return;
    lastReplyTriggerRef.current = replyTriggerRev;
    if (replyTriggerRev > 0 && message) setReplyOpen(true);
  }, [replyTriggerRev, message]);

  const handleReplyChange = useCallback((next: string) => {
    setReplyText(next);
    if (message?.id) writeReplyDraft(message.id, next);
  }, [message?.id]);

  const suggestedEvents = useMemo(() => (message ? resolveMailSuggestedEvents(message) : []), [message]);
  const eventEntries = useMemo(
    () => (message ? suggestedEvents.map((se) => ({ suggested: se, scheduled: findMatchingCalendarEvent(message.id, se, events) })) : []),
    [message, suggestedEvents, events],
  );
  const unscheduled = useMemo(() => eventEntries.filter((entry) => !entry.scheduled).map((entry) => entry.suggested), [eventEntries]);
  const { matchedDateIsos, matchedTimes, matchedLocations } = useMemo(() => {
    const dateIsos = new Set<string>();
    const times = new Set<string>();
    const locations = new Set<string>();
    for (const { suggested, scheduled } of eventEntries) {
      const item = scheduled ?? suggested;
      if (item.date) dateIsos.add(item.date);
      if (item.startTime) times.add(item.startTime);
      if (item.endTime) times.add(item.endTime);
      const loc = item.location?.trim().toLowerCase();
      if (loc) locations.add(loc);
    }
    return { matchedDateIsos: dateIsos, matchedTimes: times, matchedLocations: locations };
  }, [eventEntries]);
  const unsavedAttCount = useMemo(
    () => (message ? message.attachments.filter((att) => !findSavedResourceForAttachment(resources, message.id, att)).length : 0),
    [message, resources],
  );

  const handleInlineMatchClick = useCallback((matchText: string) => {
    if (!message || eventEntries.length === 0 || !eventsSectionRef.current) return;
    const q = matchText.trim().toLowerCase();
    const parsedDate = extractDateFromClause(matchText, message.dateIso);
    const parsedTime = extractTimeFromClause(matchText);
    const cards = eventsSectionRef.current.querySelectorAll<HTMLElement>("[data-suggestion-date]");
    const hitIdx = eventEntries.findIndex(({ suggested, scheduled }) => {
      const item = scheduled ?? suggested;
      if (parsedDate.explicit && item.date === parsedDate.date) return true;
      if (parsedTime.startTime && (item.startTime === parsedTime.startTime || item.endTime === parsedTime.startTime)) return true;
      const fields = [item.date, formatEventDateLabel(item.date), item.startTime, item.endTime, item.location, item.title].filter(Boolean).map((s) => String(s).toLowerCase());
      return fields.some((f) => f.includes(q) || q.includes(f));
    });
    if (hitIdx < 0 || !cards[hitIdx]) return;
    cards[hitIdx].scrollIntoView({ behavior: scrollBehavior(), block: "nearest" });
    setPulsedIdx(hitIdx);
    if (pulseTimerRef.current !== null) window.clearTimeout(pulseTimerRef.current);
    pulseTimerRef.current = window.setTimeout(() => { setPulsedIdx(null); pulseTimerRef.current = null; }, 1200);
  }, [message, eventEntries]);

  const handlePlanEmail = useCallback(() => {
    if (!message) return;
    const canPlan = unscheduled.length > 0 || unsavedAttCount > 0;
    const result = workspaceActions.planMailBundle(message, unscheduled);
    if (!result) { if (!canPlan) onNotify?.("Everything in this email is already planned", "neutral"); return; }
    const parts: string[] = [];
    if (result.createdEvents.length > 0) parts.push(`${result.createdEvents.length} event${result.createdEvents.length === 1 ? "" : "s"}`);
    if (result.savedResources.length > 0) parts.push(`${result.savedResources.length} attachment${result.savedResources.length === 1 ? "" : "s"}`);
    onNotify?.(`Planned ${parts.join(" · ")} — check Calendar & Resources`, "accent", {
      label: "Undo",
      onClick: () => { if (workspaceActions.restoreWorkspaceSnapshot(result.snapshot)) onNotify?.("Undid planned email bundle", "neutral"); },
    });
  }, [message, unscheduled, unsavedAttCount, onNotify]);

  if (!message) {
    return (
      <section aria-label="Message reader" className="flex h-full min-h-0 min-w-0 flex-1 flex-col items-center justify-center bg-[var(--surface)] px-6 text-center">
        <span className="mb-3.5 flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--surface-alt)] text-[var(--muted)]">
          <Inbox className="h-5 w-5" strokeWidth={1.65} />
        </span>
        <h1 className="font-display text-[18px] font-semibold tracking-[-0.02em] text-[var(--fg)]">
          {hasVisibleMessages ? "Select a message" : "No messages to display"}
        </h1>
      </section>
    );
  }

  const handleSendReply = () => {
    const clean = replyText.trim();
    if (!clean || onSendReply(clean) === false) return;
    writeReplyDraft(message.id, "");
    setReplyText("");
    setReplyOpen(false);
  };

  const handleCancelReply = () => {
    writeReplyDraft(message.id, "");
    setReplyText("");
    setReplyOpen(false);
  };

  const canPlanBundle = unscheduled.length > 0 || unsavedAttCount > 0;
  const planParts: string[] = [];
  if (unscheduled.length > 0) planParts.push(`${unscheduled.length} event${unscheduled.length === 1 ? "" : "s"}`);
  if (unsavedAttCount > 0) planParts.push(`${unsavedAttCount} attachment${unsavedAttCount === 1 ? "" : "s"}`);

  const metaLineItems = [
    ...(account ? [account.label] : []),
    ...message.labels.filter((label) => !account || label.toLowerCase() !== account.label.toLowerCase()),
  ];

  return (
    <section aria-label="Message reader" className="flex h-full min-h-0 min-w-0 flex-1 flex-col bg-[var(--surface)]">
      <MailReaderToolbar
        message={message} replyOpen={replyOpen} hasSuggestions={unscheduled.length > 0} onBack={onBack}
        onToggleRead={onToggleRead} onToggleStar={onToggleStar}
        onToggleReply={() => setReplyOpen((open) => !open)}
        onAddToCalendar={() => onAddToCalendar(message, unscheduled[0] ?? suggestedEvents[0])}
        onToggleArchive={onToggleArchive} onDelete={onDelete}
      />

      <div ref={scrollContainerRef} className="js-scroll-contain min-h-0 flex-1 overflow-y-auto px-4 py-3 sm:px-7 sm:py-3">
        <article key={message.id} className="js-mail-sheet-enter mx-auto w-full max-w-[740px]">
          <header className="border-b border-[var(--line)] pb-2.5">
            <h1 className="font-display text-[19px] font-semibold leading-snug tracking-[-0.02em] text-[var(--fg)] sm:text-[21px]">
              {message.subject}
            </h1>
            {metaLineItems.length > 0 && (
              <p className="mt-0.5 text-[12px] font-medium text-[var(--muted)]">{metaLineItems.join(" · ")}</p>
            )}
            <div className="mt-2 flex flex-wrap items-start justify-between gap-2">
              <div className="flex min-w-0 items-center gap-2.5">
                <MailSenderAvatar name={message.fromName} email={message.fromEmail} size="md" />
                <div className="min-w-0">
                  <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                    <span className="truncate text-[14px] font-semibold text-[var(--fg)]">{message.fromName || message.fromEmail}</span>
                    <span className="truncate text-[12px] text-[var(--muted)]">{message.fromEmail}</span>
                  </div>
                  <p className="truncate text-[12px] text-[var(--muted)]">To {message.toEmail}</p>
                </div>
              </div>
              <time dateTime={message.dateIso} className="shrink-0 tabular-nums text-[12px] text-[var(--muted)]">
                {formatMailFullDate(message.dateIso)}
              </time>
            </div>
          </header>

          {(eventEntries.length > 0 || canPlanBundle) && (
            <div ref={eventsSectionRef} id="mail-suggested-events" className="mt-2.5 space-y-1.5">
              {canPlanBundle && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--line)] bg-[var(--surface)] px-3.5 py-2">
                  <span className="text-[12px] font-medium text-[var(--muted)] tabular-nums">
                    Ready to plan: {planParts.join(" · ")}
                  </span>
                  <button
                    type="button"
                    onClick={handlePlanEmail}
                    className="js-btn-ink inline-flex h-7 shrink-0 items-center gap-1.5 rounded-full px-3 text-[12px] font-medium"
                  >
                    <CalendarCheck2 className="h-3.5 w-3.5 shrink-0" strokeWidth={1.9} />
                    <span>Plan this email</span>
                  </button>
                </div>
              )}
              {eventEntries.map(({ suggested, scheduled }, idx) => (
                <MailSuggestedEventCard
                  key={`${message.id}-ev-${idx}-${suggested.date}-${suggested.title}`}
                  message={message}
                  suggestedEvent={suggested}
                  scheduledEvent={scheduled}
                  allEvents={events}
                  isPulsed={pulsedIdx === idx}
                  onAddToCalendar={onAddToCalendar}
                  onJumpToCalendar={onJumpToCalendar}
                />
              ))}
            </div>
          )}

          <MailBodyParagraphs
            body={message.body}
            dateIso={message.dateIso}
            hasSuggestions={eventEntries.length > 0}
            matchedDateIsos={matchedDateIsos}
            matchedTimes={matchedTimes}
            matchedLocations={matchedLocations}
            onMatchClick={handleInlineMatchClick}
          />

          <MailAttachmentGallery
            mail={message} resources={resources} onPreview={onPreviewAttachment}
            onSaveToResources={onSaveAttachmentToResources} onOpenResource={onOpenResource}
          />
          <MailThreadReplies mailId={message.id} thread={message.thread} />
          <MailReplyBox
            open={replyOpen} recipientLabel={message.fromName || message.fromEmail}
            value={replyText} onChange={handleReplyChange} onSend={handleSendReply} onCancel={handleCancelReply}
          />
        </article>
      </div>
    </section>
  );
});
