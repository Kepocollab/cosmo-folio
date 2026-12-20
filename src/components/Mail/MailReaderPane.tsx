import { memo, useEffect, useRef, useState } from "react";
import { ArrowUpRight, Calendar, CalendarPlus, Check, Inbox, MapPin } from "lucide-react";
import type { CalendarEvent, MailAccount, MailAttachment, MailMessage, ResourceItem } from "../../types";
import { formatEventDateLabel, formatMailFullDate, formatMailShortDate } from "./mailHelpers";
import { MailAttachmentGallery } from "./MailAttachmentGallery";
import { MailReaderToolbar } from "./MailReaderToolbar";
import { MailReplyBox } from "./MailReplyBox";
import { MailSenderAvatar } from "./MailSenderAvatar";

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
  onSendReply: (body: string) => void;
  onAddToCalendar: (mail: MailMessage) => void;
  onJumpToCalendar?: (dateIso: string, eventId?: string) => void;
  onPreviewAttachment: (att: MailAttachment) => void;
  onSaveAttachmentToResources: (att: MailAttachment) => void;
  onOpenResource: (resourceId: string) => void;
}

export const MailReaderPane = memo(function MailReaderPane({
  message, account, resources, events, hasVisibleMessages, replyTriggerRev, onBack,
  onToggleRead, onToggleStar, onToggleArchive, onDelete, onSendReply,
  onAddToCalendar, onJumpToCalendar, onPreviewAttachment, onSaveAttachmentToResources, onOpenResource,
}: MailReaderPaneProps) {
  const [replyOpen, setReplyOpen] = useState(false);
  const [replyText, setReplyText] = useState("");
  const draftsRef = useRef<Map<string, string>>(new Map());
  const prevMailIdRef = useRef<string | null>(null);
  const lastReplyTriggerRef = useRef(replyTriggerRev);

  useEffect(() => {
    const prevId = prevMailIdRef.current;
    if (prevId && prevId !== message?.id) {
      if (replyText.trim()) draftsRef.current.set(prevId, replyText);
      else draftsRef.current.delete(prevId);
    }
    prevMailIdRef.current = message?.id ?? null;
    const saved = message?.id ? draftsRef.current.get(message.id) : undefined;
    setReplyOpen(Boolean(saved));
    setReplyText(saved ?? "");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [message?.id]);

  useEffect(() => {
    if (replyTriggerRev === lastReplyTriggerRef.current) return;
    lastReplyTriggerRef.current = replyTriggerRev;
    if (replyTriggerRev > 0 && message) setReplyOpen(true);
  }, [replyTriggerRev, message]);

  if (!message) {
    return (
      <section
        aria-label="Message reader"
        className="flex h-full min-h-0 min-w-0 flex-1 flex-col items-center justify-center bg-[var(--surface)] px-6 text-center"
      >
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
    if (!clean) return;
    onSendReply(clean);
    draftsRef.current.delete(message.id);
    setReplyText("");
    setReplyOpen(false);
  };

  const handleCancelReply = () => {
    draftsRef.current.delete(message.id);
    setReplyText("");
    setReplyOpen(false);
  };

  const paragraphs = message.body.split(/\n{2,}/).map((b) => b.trim()).filter(Boolean);
  const suggested = message.suggestedEvent;
  const scheduledEvent =
    events?.find((ev) => ev.sourceMailId === message.id) ??
    (suggested
      ? events?.find(
          (ev) =>
            ev.date === suggested.date &&
            ev.title.trim().toLowerCase() === suggested.title.trim().toLowerCase(),
        )
      : undefined);
  const metaLineItems = [
    ...(account ? [account.label] : []),
    ...message.labels.filter(
      (label) => !account || label.toLowerCase() !== account.label.toLowerCase(),
    ),
  ];

  return (
    <section
      aria-label="Message reader"
      className="flex h-full min-h-0 min-w-0 flex-1 flex-col bg-[var(--surface)]"
    >
      <MailReaderToolbar
        message={message}
        replyOpen={replyOpen}
        hideAddToCalendar={Boolean(suggested || scheduledEvent)}
        onBack={onBack}
        onToggleRead={onToggleRead}
        onToggleStar={onToggleStar}
        onToggleReply={() => setReplyOpen((open) => !open)}
        onAddToCalendar={() => onAddToCalendar(message)}
        onToggleArchive={onToggleArchive}
        onDelete={onDelete}
      />

      <div className="js-scroll-contain min-h-0 flex-1 overflow-y-auto px-4 py-5 sm:px-8 sm:py-7">
        <article
          key={message.id}
          className="js-mail-sheet-enter mx-auto w-full max-w-[740px]"
        >
          <header className="border-b border-[var(--line)] pb-5">
            <h1 className="font-display text-[20px] font-semibold leading-snug tracking-[-0.02em] text-[var(--fg)] sm:text-[23px]">
              {message.subject}
            </h1>

            {metaLineItems.length > 0 && (
              <p className="mt-1.5 text-[12.5px] font-medium text-[var(--muted)]">
                {metaLineItems.join(" · ")}
              </p>
            )}

            <div className="mt-4 flex flex-wrap items-start justify-between gap-3">
              <div className="flex min-w-0 items-center gap-3">
                <MailSenderAvatar name={message.fromName} email={message.fromEmail} size="md" />
                <div className="min-w-0">
                  <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                    <span className="truncate text-[14.5px] font-semibold text-[var(--fg)]">
                      {message.fromName || message.fromEmail}
                    </span>
                    <span className="truncate text-[12.5px] text-[var(--muted)]">
                      {message.fromEmail}
                    </span>
                  </div>
                  <p className="mt-0.5 truncate text-[12px] text-[var(--muted)]">
                    To {message.toEmail}
                  </p>
                </div>
              </div>

              <time
                dateTime={message.dateIso}
                className="shrink-0 tabular-nums text-[12px] text-[var(--muted)]"
              >
                {formatMailFullDate(message.dateIso)}
              </time>
            </div>
          </header>

          {suggested && (
            <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-[var(--surface-alt)] px-4 py-3">
              <div className="flex min-w-0 items-start gap-2.5">
                <Calendar className="mt-0.5 h-4 w-4 shrink-0 text-[var(--fg)]" strokeWidth={1.8} />
                <div className="min-w-0">
                  <p className="truncate text-[13.5px] font-medium text-[var(--fg)]">
                    {suggested.title}
                  </p>
                  <p className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 tabular-nums text-[12px] text-[var(--muted)]">
                    <span>{formatEventDateLabel(suggested.date)}</span>
                    {suggested.startTime && (
                      <span>
                        · {suggested.startTime}
                        {suggested.endTime ? `–${suggested.endTime}` : ""}
                      </span>
                    )}
                    {suggested.location && (
                      <span className="inline-flex items-center gap-1">
                        · <MapPin className="h-3 w-3 shrink-0" strokeWidth={1.8} />
                        {suggested.location}
                      </span>
                    )}
                  </p>
                </div>
              </div>

              {scheduledEvent && onJumpToCalendar ? (
                <button
                  type="button"
                  onClick={() => onJumpToCalendar(scheduledEvent.date, scheduledEvent.id)}
                  className="js-press inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full border border-[var(--line)] bg-[var(--ok-tint)] px-3.5 text-[12.5px] font-medium text-[var(--ok)] hover:border-[var(--line-strong)]"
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
          )}

          <div className="js-reading-measure mt-5 space-y-4 break-words select-text text-[15.5px] leading-[1.7] text-[var(--fg)] sm:text-[16.5px]">
            {paragraphs.map((para, idx) => (
              <p key={idx} className="whitespace-pre-line">
                {para}
              </p>
            ))}
          </div>

          <MailAttachmentGallery
            mail={message}
            resources={resources}
            onPreview={onPreviewAttachment}
            onSaveToResources={onSaveAttachmentToResources}
            onOpenResource={onOpenResource}
          />

          {message.thread.length > 0 && (
            <section
              aria-label="Conversation replies"
              className="mt-6 space-y-2.5 border-t border-[var(--line)] pt-5"
            >
              <p className="tabular-nums text-[12.5px] font-medium text-[var(--muted)]">
                {message.thread.length} {message.thread.length === 1 ? "reply" : "replies"}
              </p>
              {message.thread.map((reply) => (
                <div
                  key={reply.id}
                  className={`rounded-xl px-4 py-3.5 ${
                    reply.isSelf ? "bg-[var(--surface-alt)]" : "bg-[var(--surface-alt)]/65"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-2">
                      <MailSenderAvatar name={reply.fromName} email={reply.fromEmail} size="xs" />
                      <span className="truncate text-[13.5px] font-medium text-[var(--fg)]">
                        {reply.isSelf ? `${reply.fromName} (You)` : reply.fromName}
                      </span>
                    </div>
                    <time
                      dateTime={reply.dateIso}
                      className="shrink-0 tabular-nums text-[11.5px] text-[var(--muted)]"
                    >
                      {formatMailShortDate(reply.dateIso)}
                    </time>
                  </div>
                  <p className="mt-2 max-w-[68ch] break-words whitespace-pre-line select-text text-[14.5px] leading-[1.65] text-[var(--fg)]/92">
                    {reply.body}
                  </p>
                </div>
              ))}
            </section>
          )}

          <MailReplyBox
            open={replyOpen}
            recipientLabel={message.fromName || message.fromEmail}
            value={replyText}
            onChange={setReplyText}
            onSend={handleSendReply}
            onCancel={handleCancelReply}
          />
        </article>
      </div>
    </section>
  );
});
