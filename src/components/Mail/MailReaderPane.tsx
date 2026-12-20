import { memo, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Inbox } from "lucide-react";
import type { CalendarEvent, MailAccount, MailAttachment, MailMessage, ResourceItem } from "../../types";
import { formatMailFullDate, resolveMailSuggestedEvent } from "./mailHelpers";
import { MailAttachmentGallery } from "./MailAttachmentGallery";
import { MailReaderToolbar } from "./MailReaderToolbar";
import { MailReplyBox } from "./MailReplyBox";
import { MailSenderAvatar } from "./MailSenderAvatar";
import { MailSuggestedEventCard } from "./MailSuggestedEventCard";
import { MailThreadReplies } from "./MailThreadReplies";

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
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);

  useLayoutEffect(() => {
    if (scrollContainerRef.current) {
      scrollContainerRef.current.scrollTop = 0;
    }
  }, [message?.id]);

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

  const suggested = useMemo(
    () => (message ? resolveMailSuggestedEvent(message) : null),
    [message],
  );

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
  const suggestedTitleKey = suggested?.title.trim().toLowerCase();
  const scheduledEvent =
    (suggestedTitleKey
      ? events?.find(
          (ev) =>
            ev.sourceMailId === message.id &&
            ev.title.trim().toLowerCase() === suggestedTitleKey,
        )
      : undefined) ??
    events?.find((ev) => ev.sourceMailId === message.id) ??
    (suggested && suggestedTitleKey
      ? events?.find(
          (ev) =>
            ev.date === suggested.date &&
            ev.title.trim().toLowerCase() === suggestedTitleKey,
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

      <div
        ref={scrollContainerRef}
        className="js-scroll-contain min-h-0 flex-1 overflow-y-auto px-4 py-5 sm:px-8 sm:py-7"
      >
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

          <MailSuggestedEventCard
            message={message}
            suggestedEvent={suggested}
            scheduledEvent={scheduledEvent}
            onAddToCalendar={onAddToCalendar}
            onJumpToCalendar={onJumpToCalendar}
          />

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

          <MailThreadReplies mailId={message.id} thread={message.thread} />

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
