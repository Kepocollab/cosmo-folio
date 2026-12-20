import { findMatchingCalendarEvent, findSavedResourceForAttachment, resolveMailSuggestedEvents } from "../components/Mail/mailHelpers";
import { findEventConflicts } from "./scheduleConflicts";
import type {
  CalendarEvent, MailAccount, MailAttachment, MailMessage, MailSuggestedEvent, ResourceKind, WorkspaceState,
} from "../types";

export const AI_DIGEST_STORAGE_KEY = "cosmo-folio.ai-digest.v1";

export interface AiMailFetchStep {
  id: string;
  label: string;
  detail?: string;
  status: "pending" | "active" | "done";
}

export interface AiDigestAttachmentItem {
  resourceId: string;
  mailId: string;
  mailSubject: string;
  fromName: string;
  attachmentId: string;
  filename: string;
  title: string;
  folder: string;
  kind: ResourceKind;
  sizeLabel: string;
  excerpt: string;
  isNew: boolean;
}

export interface AiDigestEventItem {
  key: string;
  mailId: string;
  mailSubject: string;
  fromName: string;
  suggested: MailSuggestedEvent;
  scheduledEventId: string | null;
  conflictTitles: string[];
}

export interface AiDigestHighlight {
  mailId: string;
  subject: string;
  fromName: string;
  accountLabel: string;
  isUnread: boolean;
  summaryLine: string;
  attachmentCount: number;
  pdfCount: number;
  eventCount: number;
}

export interface AiMailDigestReport {
  generatedAt: string;
  accountId: string | null;
  accountScopeLabel: string;
  scannedMailCount: number;
  newlyFetchedMailCount: number;
  totalAttachmentCount: number;
  pdfCount: number;
  newlyFiledResourceCount: number;
  detectedEventCount: number;
  unscheduledEventCount: number;
  conflictCount: number;
  attachments: AiDigestAttachmentItem[];
  events: AiDigestEventItem[];
  highlights: AiDigestHighlight[];
  summaryBullets: string[];
}

function summarizeAttachmentBody(att: MailAttachment): string {
  if (att.slides && att.slides.length > 0) {
    return `${att.slides.length} slides — ${att.slides.map((s) => s.title).slice(0, 3).join(", ")}`;
  }
  if (att.sheet && att.sheet.rows.length > 0) {
    return `${att.sheet.rows.length} rows (${att.sheet.columns.slice(0, 3).join(" · ")})`;
  }
  const lines = att.previewText
    .split(/\r?\n/)
    .map((l) => l.trim().replace(/^[-*•#]+\s*/, ""))
    .filter((l) => l.length > 4 && !l.startsWith("(Binary PDF"));
  return (lines.slice(0, 2).join(" — ") || att.previewText).slice(0, 150);
}

function buildMailSummaryLine(msg: MailMessage): string {
  const firstMeaningful = msg.body
    .split(/\r?\n/)
    .map((l) => l.trim())
    .find((l) => l.length > 24 && !/^(?:hi|hello|hey|dear|warmly|best|regards|cheers|thanks)/i.test(l));
  const raw = firstMeaningful || msg.preview || msg.subject;
  return raw.length > 155 ? `${raw.slice(0, 152).trimEnd()}…` : raw;
}

/**
 * Build a live, structured AI Digest Report across all non-archived messages,
 * their embedded PDFs/slides/CSV attachments, filed Resources, and Calendar conflicts.
 */
export function buildAiMailDigestReport(
  state: WorkspaceState,
  opts: {
    accountId: string | null;
    newlyFetchedMailIds?: ReadonlySet<string>;
    newlyFiledResourceIds?: ReadonlySet<string>;
  },
): AiMailDigestReport {
  const accountsById = new Map<string, MailAccount>(state.mailAccounts.map((a) => [a.id, a]));
  const scopedAccount = opts.accountId ? accountsById.get(opts.accountId) ?? null : null;
  const scanned = state.messages
    .filter((m) => !m.isArchived && (!opts.accountId || m.accountId === opts.accountId))
    .sort((a, b) => Date.parse(b.dateIso) - Date.parse(a.dateIso));

  const newMailIds = opts.newlyFetchedMailIds ?? new Set<string>();
  const newResIds = opts.newlyFiledResourceIds ?? new Set<string>();
  const attachments: AiDigestAttachmentItem[] = [];
  const events: AiDigestEventItem[] = [];
  const highlights: AiDigestHighlight[] = [];
  let pdfCount = 0;

  for (const msg of scanned) {
    const accountLabel = accountsById.get(msg.accountId)?.label ?? "Inbox";
    let msgPdfCount = 0;
    for (const att of msg.attachments) {
      if (att.resourceKind === "pdf") {
        pdfCount += 1;
        msgPdfCount += 1;
      }
      const saved = findSavedResourceForAttachment(state.resources, msg.id, att);
      if (saved) {
        attachments.push({
          resourceId: saved.id,
          mailId: msg.id,
          mailSubject: msg.subject,
          fromName: msg.fromName,
          attachmentId: att.id,
          filename: att.filename,
          title: saved.title,
          folder: saved.folder,
          kind: saved.kind,
          sizeLabel: att.sizeLabel,
          excerpt: summarizeAttachmentBody(att),
          isNew: newResIds.has(saved.id),
        });
      }
    }

    const suggestions = resolveMailSuggestedEvents(msg);
    for (let idx = 0; idx < suggestions.length; idx += 1) {
      const suggested = suggestions[idx];
      const scheduled = findMatchingCalendarEvent(msg.id, suggested, state.events);
      const conflicts: CalendarEvent[] = findEventConflicts(
        { date: suggested.date, startTime: suggested.startTime, endTime: suggested.endTime },
        state.events,
        scheduled?.id,
      );
      events.push({
        key: `${msg.id}::${idx}::${suggested.date}::${suggested.title}`,
        mailId: msg.id,
        mailSubject: msg.subject,
        fromName: msg.fromName,
        suggested,
        scheduledEventId: scheduled?.id ?? null,
        conflictTitles: conflicts.map((c) => c.title),
      });
    }

    if (msg.isUnread || msg.attachments.length > 0 || suggestions.length > 0 || newMailIds.has(msg.id)) {
      highlights.push({
        mailId: msg.id,
        subject: msg.subject,
        fromName: msg.fromName,
        accountLabel,
        isUnread: msg.isUnread,
        summaryLine: buildMailSummaryLine(msg),
        attachmentCount: msg.attachments.length,
        pdfCount: msgPdfCount,
        eventCount: suggestions.length,
      });
    }
  }

  events.sort((a, b) => a.suggested.date.localeCompare(b.suggested.date) || (a.suggested.startTime ?? "").localeCompare(b.suggested.startTime ?? ""));
  const unscheduled = events.filter((e) => !e.scheduledEventId);
  const conflictCount = events.filter((e) => e.conflictTitles.length > 0).length;
  const unreadCount = scanned.filter((m) => m.isUnread).length;

  const summaryBullets: string[] = [
    `Scanned ${scanned.length} active email${scanned.length === 1 ? "" : "s"} (${unreadCount} unread) across ${scopedAccount ? scopedAccount.label : `${state.mailAccounts.length} inboxes`}.`,
    `Extracted and indexed ${attachments.length} attachment${attachments.length === 1 ? "" : "s"} (${pdfCount} PDF${pdfCount === 1 ? "" : "s"}) directly into Resources folders.`,
    unscheduled.length > 0
      ? `Found ${events.length} calendar item${events.length === 1 ? "" : "s"} (${unscheduled.length} ready to schedule${conflictCount > 0 ? `, ${conflictCount} timing overlap${conflictCount === 1 ? "" : "s"}` : ""}).`
      : `All ${events.length} detected email event${events.length === 1 ? "" : "s"} are already on your Calendar.`,
  ];

  return {
    generatedAt: new Date().toISOString(),
    accountId: opts.accountId,
    accountScopeLabel: scopedAccount ? scopedAccount.label : "All inboxes",
    scannedMailCount: scanned.length,
    newlyFetchedMailCount: newMailIds.size,
    totalAttachmentCount: attachments.length,
    pdfCount,
    newlyFiledResourceCount: newResIds.size,
    detectedEventCount: events.length,
    unscheduledEventCount: unscheduled.length,
    conflictCount,
    attachments,
    events,
    highlights: highlights.slice(0, 12),
    summaryBullets,
  };
}

export function refreshAiMailDigestReport(
  state: WorkspaceState,
  previous: AiMailDigestReport | null,
): AiMailDigestReport | null {
  if (!previous) return null;
  const newResIds = new Set(previous.attachments.filter((a) => a.isNew).map((a) => a.resourceId));
  const refreshed = buildAiMailDigestReport(state, { accountId: previous.accountId, newlyFiledResourceIds: newResIds });
  return { ...refreshed, generatedAt: previous.generatedAt, newlyFetchedMailCount: previous.newlyFetchedMailCount };
}

export function readStoredDigestReport(): AiMailDigestReport | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(AI_DIGEST_STORAGE_KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return null;
    const candidate = parsed as Partial<AiMailDigestReport>;
    if (typeof candidate.generatedAt !== "string" || !Array.isArray(candidate.attachments) || !Array.isArray(candidate.events)) {
      return null;
    }
    return candidate as AiMailDigestReport;
  } catch {
    return null;
  }
}

export function persistDigestReport(report: AiMailDigestReport | null): void {
  if (typeof window === "undefined") return;
  try {
    if (!report) window.localStorage.removeItem(AI_DIGEST_STORAGE_KEY);
    else window.localStorage.setItem(AI_DIGEST_STORAGE_KEY, JSON.stringify(report));
  } catch {
    /* ignore storage quota */
  }
}
