import { memo, useLayoutEffect, useRef, useState } from "react";
import {
  Archive,
  ArchiveRestore,
  ArrowLeft,
  CalendarPlus,
  Mail,
  MailOpen,
  Reply,
  Star,
  Trash2,
} from "lucide-react";
import type { MailMessage } from "../../types";
import { isMailEventLikely } from "./mailHelpers";

export interface MailReaderToolbarProps {
  message: MailMessage;
  replyOpen: boolean;
  hideAddToCalendar?: boolean;
  onBack?: () => void;
  onToggleRead: () => void;
  onToggleStar: () => void;
  onToggleReply: () => void;
  onAddToCalendar: () => void;
  onToggleArchive: () => void;
  onDelete: () => void;
}

export const MailReaderToolbar = memo(function MailReaderToolbar({
  message,
  replyOpen,
  hideAddToCalendar = false,
  onBack,
  onToggleRead,
  onToggleStar,
  onToggleReply,
  onAddToCalendar,
  onToggleArchive,
  onDelete,
}: MailReaderToolbarProps) {
  const eventLikely = isMailEventLikely(message);
  const prevStarRef = useRef<{ id: string; starred: boolean }>({
    id: message.id,
    starred: message.isStarred,
  });
  const [popState, setPopState] = useState<{ id: string; seq: number }>({
    id: "",
    seq: 0,
  });

  useLayoutEffect(() => {
    const prev = prevStarRef.current;
    if (prev.id === message.id && !prev.starred && message.isStarred) {
      setPopState((cur) => ({ id: message.id, seq: cur.seq + 1 }));
    } else if (prev.id !== message.id || !message.isStarred) {
      setPopState((cur) => (cur.id === "" ? cur : { id: "", seq: cur.seq }));
    }
    prevStarRef.current = { id: message.id, starred: message.isStarred };
  }, [message.id, message.isStarred]);

  const isPoppingStar = message.isStarred && popState.id === message.id && popState.seq > 0;

  return (
    <div
      role="toolbar"
      aria-label="Message actions"
      className="flex shrink-0 items-center justify-between gap-1 border-b border-[var(--line)] bg-[var(--surface)] px-2.5 py-2 sm:px-4"
    >
      <div className="flex min-w-0 items-center gap-0.5 sm:gap-1">
        {onBack && (
          <>
            <button
              type="button"
              onClick={onBack}
              aria-label={message.isArchived ? "Back to archive" : "Back to inbox"}
              className="js-btn-ghost inline-flex h-8 shrink-0 items-center gap-1 rounded-lg px-2 text-[13px] font-medium text-[var(--fg)] md:hidden"
            >
              <ArrowLeft className="h-4 w-4 shrink-0" strokeWidth={1.85} />
              <span>{message.isArchived ? "Archive" : "Inbox"}</span>
            </button>
            <span
              aria-hidden="true"
              className="mx-0.5 h-3.5 w-px shrink-0 bg-[var(--line)] md:hidden"
            />
          </>
        )}

        <button
          type="button"
          onClick={onToggleRead}
          title={message.isUnread ? "Mark as read" : "Mark as unread"}
          aria-label={message.isUnread ? "Mark as read" : "Mark as unread"}
          className="js-btn-ghost inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg"
        >
          {message.isUnread ? (
            <MailOpen className="h-4 w-4" strokeWidth={1.75} />
          ) : (
            <Mail className="h-4 w-4" strokeWidth={1.75} />
          )}
        </button>

        <button
          type="button"
          onClick={onToggleStar}
          title={message.isStarred ? "Remove star" : "Star message"}
          aria-label={message.isStarred ? "Remove star" : "Star message"}
          aria-pressed={message.isStarred}
          className="js-btn-ghost inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg"
        >
          <span className="relative h-4 w-4" aria-hidden="true">
            <Star
              className={`absolute inset-0 h-4 w-4 transition-[opacity,transform] duration-150 ease-[var(--ease-out)] motion-reduce:transition-opacity ${
                message.isStarred
                  ? "scale-90 opacity-0 motion-reduce:scale-100"
                  : "scale-100 opacity-100"
              }`}
              strokeWidth={1.75}
            />
            <Star
              key={isPoppingStar ? `pop-${popState.seq}` : "filled-idle"}
              className={`absolute inset-0 h-4 w-4 fill-[var(--warn)] text-[var(--warn)] transition-[opacity,transform] duration-150 ease-[var(--ease-out)] motion-reduce:transition-opacity ${
                message.isStarred
                  ? `scale-100 opacity-100${isPoppingStar ? " js-star-pop" : ""}`
                  : "scale-90 opacity-0 motion-reduce:scale-100"
              }`}
              strokeWidth={1.75}
            />
          </span>
        </button>

        <span aria-hidden="true" className="mx-0.5 h-3.5 w-px shrink-0 bg-[var(--line)]" />

        <button
          type="button"
          onClick={onToggleReply}
          title="Reply (R)"
          aria-label="Reply"
          aria-expanded={replyOpen}
          className={`js-press inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg px-2 text-[12.5px] font-medium ${
            replyOpen
              ? "bg-[var(--surface-hover)] text-[var(--fg)]"
              : "js-btn-ghost"
          }`}
        >
          <Reply className="h-4 w-4 shrink-0" strokeWidth={1.75} />
          <span className="hidden sm:inline">Reply</span>
        </button>

        {!hideAddToCalendar && (
          <button
            type="button"
            onClick={onAddToCalendar}
            title="Add to Calendar"
            aria-label="Add to Calendar"
            className={`js-btn-ghost inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg px-2 text-[12.5px] font-medium ${
              eventLikely ? "text-[var(--fg)]" : ""
            }`}
          >
            <CalendarPlus className="h-4 w-4 shrink-0" strokeWidth={1.75} />
            <span className="hidden sm:inline">Add to Calendar</span>
          </button>
        )}
      </div>

      <div className="flex shrink-0 items-center gap-0.5 sm:gap-1">
        <button
          type="button"
          onClick={onToggleArchive}
          title={message.isArchived ? "Move to inbox (E)" : "Archive (E)"}
          aria-label={message.isArchived ? "Move to inbox" : "Archive message"}
          className="js-btn-ghost inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg"
        >
          {message.isArchived ? (
            <ArchiveRestore className="h-4 w-4" strokeWidth={1.75} />
          ) : (
            <Archive className="h-4 w-4" strokeWidth={1.75} />
          )}
        </button>

        <span aria-hidden="true" className="mx-0.5 h-3.5 w-px shrink-0 bg-[var(--line)]" />

        <button
          type="button"
          onClick={onDelete}
          title="Delete message"
          aria-label="Delete message"
          className="js-press inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[var(--muted)] hover:bg-[var(--danger-tint)] hover:text-[var(--danger)]"
        >
          <Trash2 className="h-4 w-4" strokeWidth={1.75} />
        </button>
      </div>
    </div>
  );
});
