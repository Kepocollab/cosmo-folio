import { Fragment, memo, useEffect, useRef, type ReactNode } from "react";
import { ArrowUpRight, Calendar, Check, CloudDownload, FileText, Mail } from "lucide-react";
import type { AiActionOffer, AiChatMessage, AiCitation } from "../../lib/aiAssistantTypes";
import { FolioAiGlyph } from "../shared/FolioAiGlyph";

function renderInlineBold(text: string): ReactNode {
  const parts = text.split(/(\*\*[^*]+\*\*|\*[^*]+\*)/g);
  return parts.map((part, idx) => {
    if (part.startsWith("**") && part.endsWith("**") && part.length > 4) {
      return <strong key={idx} className="font-semibold text-[var(--fg)]">{part.slice(2, -2)}</strong>;
    }
    if (part.startsWith("*") && part.endsWith("*") && part.length > 2) {
      return <em key={idx} className="italic">{part.slice(1, -1)}</em>;
    }
    return <Fragment key={idx}>{part}</Fragment>;
  });
}

function ReplyContent({ content }: { content: string }) {
  const lines = content.split(/\r?\n/);
  return (
    <div className="space-y-1.5 text-[13.5px] leading-[1.55] text-[var(--fg)]">
      {lines.map((raw, idx) => {
        const line = raw.trim();
        if (!line) return null;
        if (line.startsWith("### ")) {
          return <h3 key={idx} className="font-display text-[14.5px] font-semibold tracking-[-0.015em] text-[var(--fg)]">{line.slice(4)}</h3>;
        }
        if (line.startsWith("#### ")) {
          return <h4 key={idx} className="pt-1 text-[12.5px] font-semibold text-[var(--muted)]">{line.slice(5)}</h4>;
        }
        if (line.startsWith("> ")) {
          return <p key={idx} className="border-l-2 border-[var(--line-strong)] pl-2.5 text-[12.5px] text-[var(--muted)]">{renderInlineBold(line.slice(2))}</p>;
        }
        if (line.startsWith("- ")) {
          return (
            <div key={idx} className="flex items-start gap-2">
              <span aria-hidden="true" className="mt-0.5 text-[var(--muted)]">•</span>
              <span className="min-w-0 flex-1">{renderInlineBold(line.slice(2))}</span>
            </div>
          );
        }
        return <p key={idx}>{renderInlineBold(line)}</p>;
      })}
    </div>
  );
}

const QUICK_PROMPTS = [
  "Fetch all emails & PDFs",
  "What exams & deadlines are coming up?",
  "Summarize my attached PDFs & CSVs",
] as const;

export interface DockMessagesProps {
  messages: ReadonlyArray<AiChatMessage>;
  busy: boolean;
  activeMailCount: number;
  attachmentCount: number;
  onSendPrompt: (prompt: string) => void;
  onOpenCitation: (cite: AiCitation) => void;
  onRunAction: (action: AiActionOffer) => void;
}

export const DockMessages = memo(function DockMessages({
  messages, busy, activeMailCount, attachmentCount, onSendPrompt, onOpenCitation, onRunAction,
}: DockMessagesProps) {
  const endRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: "end", behavior: "auto" });
  }, [messages.length, busy]);

  return (
    <div className="js-dock-messages-scroll min-h-0 flex-1 overflow-y-auto overscroll-contain px-3.5 py-3">
      {messages.length === 0 ? (
        <div className="flex h-full min-h-[180px] flex-col items-center justify-center gap-3 px-2 text-center">
          <span className="flex h-10 w-10 items-center justify-center rounded-2xl border border-[var(--line)] bg-[var(--surface-alt)] text-[var(--fg)]">
            <FolioAiGlyph className="h-5 w-5" />
          </span>
          <div className="space-y-1">
            <p className="font-display text-[15px] font-semibold tracking-[-0.015em] text-[var(--fg)]">
              Mail, PDFs &amp; Calendar in one thread
            </p>
            <p className="tabular-nums text-[12px] text-[var(--muted)]">
              {activeMailCount} active emails · {attachmentCount} attachments indexed
            </p>
          </div>
          <div className="mt-1 flex w-full max-w-[320px] flex-col gap-1.5">
            {QUICK_PROMPTS.map((prompt) => (
              <button
                key={prompt}
                type="button"
                onClick={() => onSendPrompt(prompt)}
                className="js-btn-subtle js-press flex min-h-8 w-full items-center justify-between gap-2 rounded-xl px-3 py-1.5 text-left text-[12.5px] font-medium"
              >
                <span className="truncate">{prompt}</span>
                <ArrowUpRight className="h-3.5 w-3.5 shrink-0 text-[var(--muted)]" strokeWidth={1.8} />
              </button>
            ))}
          </div>
        </div>
      ) : (
        <div className="space-y-3.5">
          {messages.map((msg) => (
            <div key={msg.id} className={`js-dock-msg-enter flex flex-col ${msg.role === "user" ? "items-end" : "items-start"}`}>
              {msg.role === "user" ? (
                <div className="js-dock-user-bubble max-w-[88%] rounded-[15px] px-3.5 py-2 text-[13.5px] leading-snug">
                  {msg.content}
                </div>
              ) : (
                <div className="w-full space-y-2.5">
                  {msg.steps && msg.steps.length > 0 && (
                    <div className="space-y-1 rounded-xl border border-[var(--line)] bg-[var(--surface-alt)] px-3 py-2">
                      {msg.steps.map((step, idx) => (
                        <div key={idx} className="flex items-center gap-2 text-[12px] text-[var(--muted)]">
                          <Check className="h-3 w-3 shrink-0 text-[var(--ok)]" strokeWidth={2.2} />
                          <span className="truncate">{step}</span>
                        </div>
                      ))}
                    </div>
                  )}

                  <ReplyContent content={msg.content} />

                  {msg.actions && msg.actions.length > 0 && (
                    <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                      {msg.actions.map((act, idx) => (
                        <button
                          key={`${act.kind}-${idx}`}
                          type="button"
                          onClick={() => onRunAction(act)}
                          className={`${idx === 0 ? "js-btn-primary" : "js-btn-subtle"} js-press inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-[12px] font-medium`}
                        >
                          {act.kind === "fetch-mail" && <CloudDownload className="h-3.5 w-3.5 shrink-0" strokeWidth={1.9} />}
                          {act.kind === "open-digest" && <FileText className="h-3.5 w-3.5 shrink-0" strokeWidth={1.9} />}
                          <span>{act.label}</span>
                        </button>
                      ))}
                    </div>
                  )}

                  {msg.citations && msg.citations.length > 0 && (
                    <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                      {msg.citations.map((cite) => (
                        <button
                          key={`${cite.kind}:${cite.id}`}
                          type="button"
                          onClick={() => onOpenCitation(cite)}
                          className="js-dock-chip js-press inline-flex h-7 max-w-[220px] items-center gap-1.5 rounded-full px-2.5 text-[11.5px] font-medium text-[var(--fg)] hover:bg-[var(--surface-hover)]"
                        >
                          {cite.kind === "mail" && <Mail className="h-3 w-3 shrink-0 text-[var(--muted)]" strokeWidth={1.8} />}
                          {cite.kind === "resource" && <FileText className="h-3 w-3 shrink-0 text-[var(--muted)]" strokeWidth={1.8} />}
                          {cite.kind === "event" && <Calendar className="h-3 w-3 shrink-0 text-[var(--muted)]" strokeWidth={1.8} />}
                          <span className="truncate">{cite.label}</span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          ))}

          {busy && (
            <div className="rounded-xl border border-[var(--line)] bg-[var(--surface-alt)] px-3 py-2 text-[12.5px] font-medium text-[var(--muted)]">
              Scanning emails, PDFs &amp; calendar…
            </div>
          )}
          <div ref={endRef} />
        </div>
      )}
    </div>
  );
});
