import { memo, useEffect, useRef } from "react";
import { Send } from "lucide-react";
import { scrollBehavior } from "../../lib/motion";
import { CollapsibleRegion, useCollapsibleMounted } from "../shared/CollapsibleRegion";

export interface MailReplyBoxProps {
  open: boolean;
  recipientLabel: string;
  value: string;
  onChange: (next: string) => void;
  onSend: () => void;
  onCancel: () => void;
}

export const MailReplyBox = memo(function MailReplyBox({
  open,
  recipientLabel,
  value,
  onChange,
  onSend,
  onCancel,
}: MailReplyBoxProps) {
  const mounted = useCollapsibleMounted(open, 180);
  const boxRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const raf = window.requestAnimationFrame(() => {
      textareaRef.current?.focus({ preventScroll: true });
    });
    const timer = window.setTimeout(() => {
      boxRef.current?.scrollIntoView?.({ behavior: scrollBehavior(), block: "nearest" });
    }, 260);
    return () => {
      window.cancelAnimationFrame(raf);
      window.clearTimeout(timer);
    };
  }, [open]);

  const canSend = value.trim().length > 0;

  return (
    <CollapsibleRegion open={open}>
      {mounted && (
        <div ref={boxRef} className="pt-6">
          <div className="border-t border-[var(--line)] pt-4">
            <div className="mb-2.5 flex items-center justify-between gap-2 text-[12px] text-[var(--muted)]">
              <span className="truncate">
                Replying to <strong className="font-medium text-[var(--fg)]">{recipientLabel}</strong>
              </span>
              <span className="hidden shrink-0 sm:inline">⌘↵ to send</span>
            </div>

            <textarea
              ref={textareaRef}
              value={value}
              onChange={(e) => onChange(e.target.value)}
              onKeyDown={(e) => {
                if ((e.metaKey || e.ctrlKey) && e.key === "Enter" && canSend) {
                  e.preventDefault();
                  onSend();
                } else if (e.key === "Escape") {
                  e.preventDefault();
                  e.stopPropagation();
                  onCancel();
                }
              }}
              rows={3}
              placeholder="Write a reply…"
              aria-label={`Reply to ${recipientLabel}`}
              className="js-field block min-h-[84px] max-h-[240px] w-full resize-none rounded-xl px-3.5 py-2.5 text-[14.5px] leading-relaxed text-[var(--fg)] placeholder:text-[var(--muted)] [field-sizing:content]"
            />

            <div className="mt-3 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={onCancel}
                className="js-btn-ghost h-8 rounded-full px-3.5 text-[12.5px] font-medium"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={!canSend}
                onClick={onSend}
                className="js-btn-ink inline-flex h-8 items-center gap-1.5 rounded-full px-3.5 text-[12.5px] font-medium"
              >
                <Send className="h-3.5 w-3.5 shrink-0" strokeWidth={1.9} />
                <span>Send reply</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </CollapsibleRegion>
  );
});
