import { memo, useMemo, useRef } from "react";
import { ArrowLeft, ArrowUpRight, Check, CloudDownload, FileText, Upload } from "lucide-react";
import type { AiMailDigestReport, AiMailFetchStep } from "../../lib/aiMailDigest";
import type { ResourceItem } from "../../types";
import { DigestAttachmentsSection, DigestEventsSection } from "./MailAiDigestCards";

export interface MailAiDigestViewProps {
  report: AiMailDigestReport | null;
  resources: ReadonlyArray<ResourceItem>;
  fetching: boolean;
  steps: ReadonlyArray<AiMailFetchStep>;
  onClose: () => void;
  onRefetch: () => void;
  onBulkImportFiles: (files: FileList | File[]) => void;
  onScheduleAll: () => void;
  onScheduleOne: (mailId: string, suggestedIdx: number) => void;
  onOpenResource: (resourceId: string) => void;
  onOpenMail: (mailId: string) => void;
  onJumpToCalendar: (dateIso: string, eventId?: string) => void;
}

function formatSyncLabel(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "Just now";
  return d.toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit", hour12: false });
}

export const MailAiDigestView = memo(function MailAiDigestView({
  report, resources, fetching, steps, onClose, onRefetch, onBulkImportFiles,
  onScheduleAll, onScheduleOne, onOpenResource, onOpenMail, onJumpToCalendar,
}: MailAiDigestViewProps) {
  const bulkInputRef = useRef<HTMLInputElement | null>(null);
  const resourcesById = useMemo(() => new Map(resources.map((r) => [r.id, r])), [resources]);

  return (
    <section aria-label="AI Mail Digest" className="flex min-h-0 min-w-0 flex-1 flex-col bg-[var(--bg)]">
      <input
        ref={bulkInputRef}
        type="file"
        multiple
        accept=".eml,.mbox,.txt,message/rfc822"
        className="hidden"
        onChange={(e) => {
          if (e.target.files && e.target.files.length > 0) onBulkImportFiles(e.target.files);
          e.target.value = "";
        }}
      />

      <div className="js-scroll-contain min-h-0 flex-1 overflow-y-auto px-4 py-5 sm:px-8">
        <div className="mx-auto w-full max-w-[920px] space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="js-btn-ghost js-press inline-flex h-8 items-center gap-1.5 rounded-lg ps-2 pe-3 text-[13px] font-medium text-[var(--fg)]"
            >
              <ArrowLeft className="h-3.5 w-3.5 shrink-0" strokeWidth={1.9} />
              <span>Back to inbox</span>
            </button>

            <div className="flex flex-wrap items-center gap-2">
              {report && (
                <span className="tabular-nums text-[12px] text-[var(--muted)]">
                  Synced · {formatSyncLabel(report.generatedAt)}
                </span>
              )}
              <button
                type="button"
                onClick={() => bulkInputRef.current?.click()}
                className="js-btn-subtle js-press inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-[12.5px] font-medium"
              >
                <Upload className="h-3.5 w-3.5 shrink-0" strokeWidth={1.85} />
                <span>Import .eml / .mbox</span>
              </button>
              <button
                type="button"
                disabled={fetching}
                onClick={onRefetch}
                className="js-btn-primary js-press inline-flex h-8 items-center gap-1.5 rounded-full ps-3 pe-3.5 text-[12.5px] font-medium"
              >
                <CloudDownload className="h-3.5 w-3.5 shrink-0" strokeWidth={2} />
                <span>{fetching ? "Fetching…" : "Fetch mail & PDFs"}</span>
              </button>
            </div>
          </div>

          {steps.length > 0 && fetching && (
            <div className="rounded-2xl border border-[var(--line)] bg-[var(--surface)] px-5 py-4 shadow-[var(--shadow-card)]">
              <div className="space-y-2">
                {steps.map((step) => (
                  <div key={step.id} className="flex items-center gap-2.5 text-[13px]">
                    <span className={`inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full border ${
                      step.status === "done"
                        ? "border-[var(--ok)] bg-[var(--ok-tint)] text-[var(--ok)]"
                        : step.status === "active"
                          ? "border-[var(--accent)] bg-[var(--accent-tint)] text-[var(--accent)]"
                          : "border-[var(--line)] text-[var(--muted)]"
                    }`}>
                      {step.status === "done" ? <Check className="h-3 w-3" strokeWidth={2.4} /> : <span className="h-1.5 w-1.5 rounded-full bg-current" />}
                    </span>
                    <span className={step.status === "pending" ? "text-[var(--muted)]" : "font-medium text-[var(--fg)]"}>{step.label}</span>
                    {step.detail && <span className="truncate text-[12px] text-[var(--muted)]">{step.detail}</span>}
                  </div>
                ))}
              </div>
            </div>
          )}

          {!report ? (
            <div className="flex flex-col items-center justify-center gap-3 rounded-2xl border border-[var(--line)] bg-[var(--surface)] px-6 py-14 text-center shadow-[var(--shadow-card)]">
              <FileText className="h-7 w-7 text-[var(--muted)]" strokeWidth={1.65} />
              <h2 className="font-display text-[18px] font-semibold tracking-[-0.02em] text-[var(--fg)]">
                Fetch all emails &amp; embedded PDFs
              </h2>
              <button
                type="button"
                disabled={fetching}
                onClick={onRefetch}
                className="js-btn-primary js-press mt-1 inline-flex h-9 items-center gap-2 rounded-full px-4 text-[13px] font-medium"
              >
                <CloudDownload className="h-4 w-4 shrink-0" strokeWidth={2} />
                <span>Fetch mail &amp; PDFs</span>
              </button>
            </div>
          ) : (
            <>
              <article className="js-mail-sheet-enter rounded-2xl border border-[var(--line)] bg-[var(--surface)] px-5 py-5 shadow-[var(--shadow-card)] sm:px-7">
                <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-[var(--line)] pb-3.5">
                  <h2 className="font-display text-[20px] font-semibold tracking-[-0.025em] text-[var(--fg)]">
                    AI Mail &amp; PDF Digest · {report.accountScopeLabel}
                  </h2>
                  <span className="tabular-nums text-[12.5px] font-medium text-[var(--muted)]">
                    {report.scannedMailCount} emails · {report.totalAttachmentCount} files · {report.detectedEventCount} events
                  </span>
                </div>

                <ul className="mt-4 max-w-[68ch] space-y-2 text-[14.5px] leading-[1.6] text-[var(--fg)]">
                  {report.summaryBullets.map((line, idx) => (
                    <li key={idx} className="flex items-start gap-2.5">
                      <span aria-hidden="true" className="mt-1 text-[var(--muted)]">•</span>
                      <span>{line}</span>
                    </li>
                  ))}
                </ul>

                {report.highlights.length > 0 && (
                  <div className="mt-5 border-t border-[var(--line)] pt-4">
                    <h3 className="mb-2.5 text-[12px] font-semibold text-[var(--muted)]">Key threads scanned</h3>
                    <div className="divide-y divide-[var(--line)]">
                      {report.highlights.slice(0, 6).map((hl) => (
                        <div key={hl.mailId} className="flex items-start justify-between gap-3 py-2.5">
                          <div className="min-w-0 flex-1">
                            <button
                              type="button"
                              onClick={() => onOpenMail(hl.mailId)}
                              className="inline-flex max-w-full items-center gap-1.5 text-left text-[13.5px] font-semibold text-[var(--fg)] hover:text-[var(--accent)]"
                            >
                              <span className="truncate">{hl.subject}</span>
                              <ArrowUpRight className="h-3.5 w-3.5 shrink-0 text-[var(--muted)]" strokeWidth={1.9} />
                            </button>
                            <p className="mt-0.5 line-clamp-2 max-w-[68ch] text-[13px] text-[var(--muted)]">{hl.summaryLine}</p>
                          </div>
                          <span className="shrink-0 tabular-nums text-[11.5px] font-medium text-[var(--muted)]">
                            {[hl.fromName, hl.attachmentCount > 0 ? `${hl.attachmentCount} file${hl.attachmentCount === 1 ? "" : "s"}` : ""].filter(Boolean).join(" · ")}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </article>

              <DigestEventsSection
                events={report.events} unscheduledCount={report.unscheduledEventCount}
                onScheduleAll={onScheduleAll} onScheduleOne={onScheduleOne}
                onOpenMail={onOpenMail} onJumpToCalendar={onJumpToCalendar}
              />

              <DigestAttachmentsSection
                attachments={report.attachments} resourcesById={resourcesById}
                onOpenResource={onOpenResource} onOpenMail={onOpenMail}
              />
            </>
          )}
        </div>
      </div>
    </section>
  );
});
