import { memo, useLayoutEffect, useRef, useState } from "react";
import type { MailReplyMessage } from "../../types";
import { formatMailShortDate } from "./mailHelpers";
import { MailSenderAvatar } from "./MailSenderAvatar";

export interface MailThreadRepliesProps {
  mailId: string;
  thread: MailReplyMessage[];
}

export const MailThreadReplies = memo(function MailThreadReplies({
  mailId,
  thread,
}: MailThreadRepliesProps) {
  const prevStateRef = useRef<{ mailId: string; count: number }>({
    mailId,
    count: thread.length,
  });
  const [animatedIds, setAnimatedIds] = useState<ReadonlySet<string>>(() => new Set());

  useLayoutEffect(() => {
    const prev = prevStateRef.current;
    if (prev.mailId !== mailId) {
      prevStateRef.current = { mailId, count: thread.length };
      setAnimatedIds((cur) => (cur.size === 0 ? cur : new Set()));
      return;
    }
    if (thread.length > prev.count) {
      const added = new Set(thread.slice(prev.count).map((reply) => reply.id));
      prevStateRef.current = { mailId, count: thread.length };
      setAnimatedIds(added);
      return;
    }
    prevStateRef.current = { mailId, count: thread.length };
  }, [mailId, thread]);

  if (thread.length === 0) return null;

  return (
    <section
      aria-label="Conversation replies"
      className="mt-6 space-y-2.5 border-t border-[var(--line)] pt-5"
    >
      <p className="tabular-nums text-[12.5px] font-medium text-[var(--muted)]">
        {thread.length} {thread.length === 1 ? "reply" : "replies"}
      </p>
      {thread.map((reply) => {
        const isNewlyAdded = animatedIds.has(reply.id);
        return (
          <div
            key={reply.id}
            className={`rounded-xl px-4 py-3.5 ${
              reply.isSelf ? "bg-[var(--surface-alt)]" : "bg-[var(--surface-alt)]/65"
            }${isNewlyAdded ? " js-mail-block-fade" : ""}`}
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
        );
      })}
    </section>
  );
});
