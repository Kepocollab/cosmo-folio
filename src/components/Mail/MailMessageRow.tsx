import { memo, useEffect, useLayoutEffect, useRef, useState } from "react";
import { AnimatePresence, motion, type Variants } from "motion/react";
import { Archive, ArchiveRestore, Paperclip, Star, Trash2, X } from "lucide-react";
import { EASE_OUT, POPOVER_VARIANTS, REDUCED_FADE } from "../../lib/motion";
import type { MailMessage } from "../../types";
import { formatMailShortDate } from "./mailHelpers";
import { MailSenderAvatar } from "./MailSenderAvatar";

const TRASH_VARIANTS: Variants = {
  initial: { opacity: 0, x: 4 },
  animate: { opacity: 1, x: 0, transition: { duration: 0.12, ease: EASE_OUT } },
  exit: { opacity: 0, x: 4, transition: { duration: 0.1, ease: EASE_OUT } },
};

export interface MailMessageRowProps {
  message: MailMessage;
  accountLabel: string | null;
  showAccountBadge: boolean;
  selected: boolean;
  isMobileList: boolean;
  reduced: boolean;
  onSelect: (message: MailMessage) => void;
  onArchive?: (message: MailMessage) => void;
  onDelete: (message: MailMessage) => void;
}

export const MailMessageRow = memo(function MailMessageRow({
  message,
  accountLabel,
  showAccountBadge,
  selected,
  isMobileList,
  reduced,
  onSelect,
  onArchive,
  onDelete,
}: MailMessageRowProps) {
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleteFocused, setDeleteFocused] = useState(false);
  const rowRef = useRef<HTMLDivElement | null>(null);
  const prevStarRef = useRef<{ id: string; starred: boolean }>({ id: message.id, starred: message.isStarred });
  const [starPop, setStarPop] = useState<{ id: string; seq: number }>({ id: "", seq: 0 });
  const attachmentCount = message.attachments.length;
  const senderLabel = message.fromName || message.fromEmail;

  useLayoutEffect(() => {
    const prev = prevStarRef.current;
    if (prev.id === message.id && !prev.starred && message.isStarred) {
      setStarPop((cur) => ({ id: message.id, seq: cur.seq + 1 }));
    } else if (prev.id !== message.id || !message.isStarred) {
      setStarPop((cur) => (cur.id === "" ? cur : { id: "", seq: cur.seq }));
    }
    prevStarRef.current = { id: message.id, starred: message.isStarred };
  }, [message.id, message.isStarred]);
  const isPoppingStar = message.isStarred && starPop.id === message.id && starPop.seq > 0;

  useEffect(() => {
    if (selected) rowRef.current?.scrollIntoView?.({ block: "nearest" });
  }, [selected]);

  useEffect(() => {
    if (!confirmDelete) return;
    const onPointerDown = (e: PointerEvent) => {
      if (rowRef.current && !rowRef.current.contains(e.target as Node)) {
        setConfirmDelete(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        setConfirmDelete(false);
        window.requestAnimationFrame(() => {
          rowRef.current
            ?.querySelector<HTMLElement>('[data-mail-trash-btn="true"]')
            ?.focus({ preventScroll: true });
        });
      }
    };
    window.addEventListener("pointerdown", onPointerDown, true);
    window.addEventListener("keydown", onKeyDown, true);
    return () => {
      window.removeEventListener("pointerdown", onPointerDown, true);
      window.removeEventListener("keydown", onKeyDown, true);
    };
  }, [confirmDelete]);

  const rowBgClass = selected
    ? isMobileList
      ? "hover:bg-[var(--surface-alt)] md:bg-[var(--accent-tint)]"
      : "bg-[var(--accent-tint)]"
    : "hover:bg-[var(--surface-alt)]";

  return (
    <div
      ref={rowRef}
      className={`js-mail-row js-mail-row-card group relative flex w-full items-center select-none ${rowBgClass}`}
    >
      {selected && (
        <span
          aria-hidden="true"
          className={`${isMobileList ? "hidden md:block " : ""}absolute bottom-0 left-0 top-0 w-[2.5px] bg-[var(--accent)]`}
        />
      )}

      <span
        aria-hidden="true"
        className={`pointer-events-none absolute bottom-2.5 left-0 top-2.5 w-[2.5px] origin-center rounded-r-full bg-[var(--fg)]/55 ${
          reduced ? "" : "transition-[transform,opacity] duration-[180ms] ease-[var(--ease-out)] "
        }${
          message.isUnread
            ? selected
              ? isMobileList
                ? "scale-y-100 opacity-100 md:scale-y-[0.3] md:opacity-0"
                : "scale-y-[0.3] opacity-0"
              : "scale-y-100 opacity-100"
            : "scale-y-[0.3] opacity-0"
        }`}
      />

      <button
        type="button"
        onClick={() => {
          if (confirmDelete) {
            setConfirmDelete(false);
            return;
          }
          onSelect(message);
        }}
        aria-current={selected ? "true" : undefined}
        className="flex min-w-0 flex-1 items-start gap-3 py-3 pl-4 pr-3.5 text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--focus-ring-edge)]"
      >
        <MailSenderAvatar
          name={message.fromName}
          email={message.fromEmail}
          size="sm"
          className="mt-0.5"
        />

        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between gap-2">
            <span
              title={showAccountBadge && accountLabel ? `${senderLabel} · ${accountLabel}` : undefined}
              className={`min-w-0 truncate text-[13.5px] ${
                message.isUnread
                  ? "font-semibold text-[var(--fg)]"
                  : "font-medium text-[var(--fg)]/85"
              }`}
            >
              {senderLabel}
            </span>

            <span
              className={`shrink-0 tabular-nums text-[11.5px] text-[var(--muted)] ${
                reduced ? "" : "transition-opacity duration-150 "
              }${confirmDelete || deleteFocused ? "opacity-0" : "group-hover:opacity-0"}`}
            >
              {formatMailShortDate(message.dateIso)}
            </span>
          </div>

          <div className="mt-0.5 flex items-center justify-between gap-2">
            <span
              className={`truncate text-[13px] ${
                message.isUnread ? "font-medium text-[var(--fg)]" : "text-[var(--fg)]/80"
              }`}
            >
              {message.subject}
            </span>

            {(attachmentCount > 0 || message.isStarred) && (
              <span className="flex shrink-0 items-center gap-1.5 text-[var(--muted)]">
                {attachmentCount > 0 && (
                  <span
                    title={`${attachmentCount} attachment${attachmentCount > 1 ? "s" : ""}`}
                    aria-label={`${attachmentCount} attachment${attachmentCount > 1 ? "s" : ""}`}
                    className="inline-flex shrink-0 items-center"
                  >
                    <Paperclip className="h-3.5 w-3.5" strokeWidth={1.85} />
                  </span>
                )}
                {message.isStarred && (
                  <Star
                    key={isPoppingStar ? `pop-${starPop.seq}` : "star-idle"}
                    aria-label="Starred"
                    className={`h-3.5 w-3.5 fill-[var(--warn)] text-[var(--warn)]${isPoppingStar ? " js-star-pop" : ""}`}
                    strokeWidth={1.8}
                  />
                )}
              </span>
            )}
          </div>

          <p className="mt-0.5 line-clamp-1 text-[12px] text-[var(--muted)]">
            {message.preview}
          </p>
        </div>
      </button>

      <AnimatePresence initial={false}>
        {confirmDelete ? (
          <motion.div
            key="mail-confirm-del"
            variants={reduced ? REDUCED_FADE : POPOVER_VARIANTS}
            initial="initial"
            animate="animate"
            exit="exit"
            onClick={(e) => e.stopPropagation()}
            className="absolute right-2 top-2.5 z-10 flex items-center gap-1 rounded-lg border border-[var(--line)] bg-[var(--surface)] px-1.5 py-0.5 shadow-[var(--shadow-popover)]"
          >
            <button
              type="button"
              data-confirm-mail-del="true"
              onClick={() => { setConfirmDelete(false); onDelete(message); }}
              className="js-btn-danger inline-flex h-6 items-center rounded-md px-2 text-[11.5px] font-medium"
            >
              Delete
            </button>
            <button
              type="button"
              onClick={() => {
                setConfirmDelete(false);
                window.requestAnimationFrame(() => {
                  rowRef.current?.querySelector<HTMLElement>('[data-mail-trash-btn="true"]')?.focus({ preventScroll: true });
                });
              }}
              aria-label="Cancel delete"
              className="js-btn-ghost flex h-6 w-6 items-center justify-center rounded-md"
            >
              <X className="h-3 w-3" strokeWidth={2} />
            </button>
          </motion.div>
        ) : (
        <motion.span
          key="mail-trash-wrap"
          variants={reduced ? REDUCED_FADE : TRASH_VARIANTS}
          initial="initial"
          animate="animate"
          exit="exit"
          className="pointer-events-none absolute right-2 top-2.5 z-10 flex items-center gap-0.5"
        >
          {onArchive && (
            <button
              type="button"
              onFocus={() => setDeleteFocused(true)}
              onBlur={() => setDeleteFocused(false)}
              onClick={(e) => { e.stopPropagation(); onArchive(message); }}
              title={message.isArchived ? "Move to inbox" : "Archive message"}
              aria-label={message.isArchived ? `Unarchive ${message.subject}` : `Archive ${message.subject}`}
              className={`js-touch-visible js-press flex h-7 w-7 items-center justify-center rounded-md bg-[var(--surface)]/85 text-[var(--muted)] opacity-0 ${
                reduced ? "" : "translate-x-1 transition-[transform,opacity,color,background-color] duration-150 ease-[var(--ease-out)] "
              }group-hover:pointer-events-auto group-hover:translate-x-0 group-hover:opacity-100 hover:bg-[var(--surface-hover)] hover:text-[var(--fg)] focus-visible:pointer-events-auto focus-visible:translate-x-0 focus-visible:opacity-100`}
            >
              {message.isArchived ? <ArchiveRestore className="h-3.5 w-3.5" strokeWidth={1.85} /> : <Archive className="h-3.5 w-3.5" strokeWidth={1.85} />}
            </button>
          )}
          <button
            type="button"
            data-mail-trash-btn="true"
            onFocus={() => setDeleteFocused(true)}
            onBlur={() => setDeleteFocused(false)}
            onClick={(e) => {
              e.stopPropagation();
              setDeleteFocused(false);
              setConfirmDelete(true);
              window.requestAnimationFrame(() => {
                rowRef.current?.querySelector<HTMLElement>('[data-confirm-mail-del="true"]')?.focus({ preventScroll: true });
              });
            }}
            title="Delete message"
            aria-label={`Delete message ${message.subject}`}
            className={`js-touch-visible js-press flex h-7 w-7 items-center justify-center rounded-md bg-[var(--surface)]/85 text-[var(--muted)] opacity-0 ${
              reduced ? "" : "translate-x-1 transition-[transform,opacity,color,background-color] duration-150 ease-[var(--ease-out)] "
            }group-hover:pointer-events-auto group-hover:translate-x-0 group-hover:opacity-100 hover:bg-[var(--danger-tint)] hover:text-[var(--danger)] focus-visible:pointer-events-auto focus-visible:translate-x-0 focus-visible:opacity-100`}
          >
            <Trash2 className="h-3.5 w-3.5" strokeWidth={1.85} />
          </button>
        </motion.span>
        )}
      </AnimatePresence>
    </div>
  );
});
