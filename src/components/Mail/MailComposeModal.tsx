import { useEffect, useId, useMemo, useRef, useState, type FormEvent } from "react";
import { Send } from "lucide-react";
import type { MailAccount, MailAttachment, ResourceItem, ToastAction } from "../../types";
import { AppSelect, type AppSelectOption } from "../shared/AppSelect";
import { CollapsibleRegion } from "../shared/CollapsibleRegion";
import { ModalShell } from "../shared/ModalShell";
import { MailComposeAttachments } from "./MailComposeAttachments";

const COMPOSE_DRAFT_KEY = "cosmo-folio.compose-draft";

export interface ComposeDraftData {
  accountId?: string;
  toEmail?: string;
  subject?: string;
  body?: string;
  attachments?: MailAttachment[];
}

interface StoredDraft {
  accountId: string;
  toEmail: string;
  subject: string;
  body: string;
  attachments: MailAttachment[];
}

function readStoredDraft(): StoredDraft | null {
  try {
    const raw = typeof window !== "undefined" ? window.sessionStorage?.getItem(COMPOSE_DRAFT_KEY) : null;
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredDraft>;
    return {
      accountId: typeof parsed.accountId === "string" ? parsed.accountId : "",
      toEmail: typeof parsed.toEmail === "string" ? parsed.toEmail : "",
      subject: typeof parsed.subject === "string" ? parsed.subject : "",
      body: typeof parsed.body === "string" ? parsed.body : "",
      attachments: Array.isArray(parsed.attachments) ? parsed.attachments : [],
    };
  } catch { return null; }
}

function writeStoredDraft(draft: StoredDraft | null): void {
  try {
    if (typeof window === "undefined") return;
    if (!draft) window.sessionStorage?.removeItem(COMPOSE_DRAFT_KEY);
    else window.sessionStorage?.setItem(COMPOSE_DRAFT_KEY, JSON.stringify(draft));
  } catch { /* ignore storage quota errors */ }
}

const isDraftDirty = (d: StoredDraft): boolean =>
  Boolean(d.toEmail.trim() || d.subject.trim() || d.body.trim() || d.attachments.length > 0);

export interface MailComposeModalProps {
  open: boolean;
  accounts: MailAccount[];
  resources: ResourceItem[];
  defaultAccountId: string;
  draftRequest?: ComposeDraftData | null;
  onClose: () => void;
  onRestoreDraft?: () => void;
  onNotify?: (msg: string, tone?: "neutral" | "accent" | "danger", action?: ToastAction) => void;
  onSend: (input: {
    accountId: string;
    toEmail: string;
    subject: string;
    body: string;
    attachments?: MailAttachment[];
  }) => boolean | void;
}

export function MailComposeModal({
  open, accounts, resources, defaultAccountId, draftRequest,
  onClose, onRestoreDraft, onNotify, onSend,
}: MailComposeModalProps) {
  const [accountId, setAccountId] = useState(defaultAccountId);
  const [toEmail, setToEmail] = useState("");
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [attachments, setAttachments] = useState<MailAttachment[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [displayError, setDisplayError] = useState<string | null>(null);
  const initializedRef = useRef(false);
  const requestModeRef = useRef(false);
  const userEditedRef = useRef(false);

  const toInputRef = useRef<HTMLInputElement | null>(null);
  const formId = useId();
  const fromLabelId = useId();
  const toId = useId();
  const subjectId = useId();
  const bodyId = useId();

  useEffect(() => {
    if (!open) { initializedRef.current = false; return; }
    const fallbackAcc = defaultAccountId || accounts[0]?.id || "";
    if (draftRequest) {
      requestModeRef.current = true;
      userEditedRef.current = false;
      setAccountId(draftRequest.accountId || fallbackAcc);
      setToEmail(draftRequest.toEmail ?? "");
      setSubject(draftRequest.subject ?? "");
      setBody(draftRequest.body ?? "");
      setAttachments(draftRequest.attachments ? structuredClone(draftRequest.attachments) : []);
    } else {
      requestModeRef.current = false;
      userEditedRef.current = true;
      const saved = readStoredDraft();
      setAccountId(saved?.accountId || fallbackAcc);
      setToEmail(saved?.toEmail ?? "");
      setSubject(saved?.subject ?? "");
      setBody(saved?.body ?? "");
      setAttachments(saved?.attachments ?? []);
    }
    setError(null);
    setDisplayError(null);
    initializedRef.current = true;
  }, [open, defaultAccountId, accounts, draftRequest]);

  useEffect(() => {
    if (!open || !initializedRef.current || (requestModeRef.current && !userEditedRef.current)) return;
    const draft: StoredDraft = { accountId, toEmail, subject, body, attachments };
    writeStoredDraft(isDraftDirty(draft) ? draft : null);
  }, [open, accountId, toEmail, subject, body, attachments]);

  const accountOptions = useMemo<ReadonlyArray<AppSelectOption<string>>>(
    () => accounts.map((acc) => ({ value: acc.id, label: `${acc.label} — ${acc.email}` })),
    [accounts],
  );

  const currentDraft: StoredDraft = { accountId, toEmail, subject, body, attachments };
  const dirty = isDraftDirty(currentDraft);
  const canSubmit = toEmail.trim().length > 0 && body.trim().length > 0;
  const shouldPersistDraft = () => !requestModeRef.current || userEditedRef.current;

  const handleCloseKeepDraft = () => {
    if (dirty && shouldPersistDraft()) {
      writeStoredDraft(currentDraft);
      onNotify?.("Draft saved", "neutral", { label: "Discard", onClick: () => writeStoredDraft(null) });
    }
    onClose();
  };

  const handleDiscard = () => {
    const previous: StoredDraft = structuredClone(currentDraft);
    const persist = shouldPersistDraft();
    if (persist) writeStoredDraft(null);
    setToEmail(""); setSubject(""); setBody(""); setAttachments([]); setError(null);
    onClose();
    if (persist && isDraftDirty(previous)) {
      onNotify?.("Draft discarded", "neutral", { label: "Undo", onClick: () => { writeStoredDraft(previous); onRestoreDraft?.(); } });
    }
  };

  const submitForm = () => {
    const cleanTo = toEmail.trim();
    const cleanBody = body.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(cleanTo)) {
      const msg = "Enter a valid recipient email address.";
      setError(msg);
      setDisplayError(msg);
      toInputRef.current?.focus();
      return;
    }
    if (!cleanBody) {
      const msg = "Write a message before sending.";
      setError(msg);
      setDisplayError(msg);
      return;
    }
    setError(null);
    const sent = onSend({
      accountId: accountId || accounts[0]?.id || "acc-campus",
      toEmail: cleanTo,
      subject: subject.trim(),
      body: cleanBody,
      attachments: attachments.length > 0 ? attachments : undefined,
    });
    if (sent === false) return;
    if (shouldPersistDraft()) writeStoredDraft(null);
  };

  const handleFormSubmit = (e: FormEvent) => { e.preventDefault(); submitForm(); };

  return (
    <ModalShell
      open={open} title="New message" onClose={handleCloseKeepDraft} maxWidthClassName="max-w-lg" initialFocusRef={toInputRef}
      footer={
        <div className="flex w-full flex-wrap items-center justify-between gap-2">
          {dirty ? (
            <button type="button" onClick={handleDiscard} className="js-press inline-flex h-8 items-center rounded-full px-3 text-[12.5px] font-medium text-[var(--danger)] transition-colors hover:bg-[var(--danger-tint)]">
              Discard
            </button>
          ) : (
            <p className="text-[11.5px] text-[var(--muted)]">Saved locally — no external email sent.</p>
          )}
          <div className="ml-auto flex items-center gap-2">
            <button type="button" onClick={handleCloseKeepDraft} className="js-btn-subtle h-8 rounded-full px-4 text-[13px] font-medium">
              Cancel
            </button>
            <button type="submit" form={formId} disabled={!canSubmit} className="js-btn-ink inline-flex h-8 items-center gap-1.5 rounded-full px-4 text-[13px] font-medium">
              <Send className="h-3.5 w-3.5 shrink-0" strokeWidth={1.9} />
              <span>Send</span>
            </button>
          </div>
        </div>
      }
    >
      <form id={formId} onSubmit={handleFormSubmit} className="space-y-3" noValidate>
        <div>
          <span id={fromLabelId} className="mb-1 block text-[12.5px] font-medium text-[var(--muted)]">From</span>
          <AppSelect value={accountId} options={accountOptions} onChange={(next) => { userEditedRef.current = true; setAccountId(next); }} ariaLabelledBy={fromLabelId} variant="field" size="md" />
        </div>
        <div>
          <label htmlFor={toId} className="mb-1 block text-[12.5px] font-medium text-[var(--muted)]">To</label>
          <input
            ref={toInputRef} id={toId} type="email" value={toEmail}
            onChange={(e) => { userEditedRef.current = true; setToEmail(e.target.value); if (error) setError(null); }}
            placeholder="recipient@oakridge.edu"
            className="js-field block h-9 w-full rounded-xl px-3 text-[13.5px] text-[var(--fg)] placeholder:text-[var(--muted)]"
          />
        </div>
        <div>
          <label htmlFor={subjectId} className="mb-1 block text-[12.5px] font-medium text-[var(--muted)]">Subject</label>
          <input
            id={subjectId} type="text" value={subject} onChange={(e) => { userEditedRef.current = true; setSubject(e.target.value); }}
            placeholder="Subject"
            className="js-field block h-9 w-full rounded-xl px-3 text-[13.5px] text-[var(--fg)] placeholder:text-[var(--muted)]"
          />
        </div>
        <div>
          <div className="mb-1 flex items-center justify-between gap-2">
            <label htmlFor={bodyId} className="text-[12.5px] font-medium text-[var(--muted)]">Message</label>
            <span className="hidden text-[12px] text-[var(--muted)] sm:inline">⌘↵ to send</span>
          </div>
          <textarea
            id={bodyId} value={body}
            onChange={(e) => { userEditedRef.current = true; setBody(e.target.value); if (error) setError(null); }}
            onKeyDown={(e) => { if ((e.metaKey || e.ctrlKey) && e.key === "Enter" && canSubmit) { e.preventDefault(); submitForm(); } }}
            rows={5}
            placeholder="Write your message…"
            className="js-field block w-full resize-none rounded-xl px-3 py-2.5 text-[14px] leading-relaxed text-[var(--fg)] placeholder:text-[var(--muted)]"
          />
        </div>

        <MailComposeAttachments resources={resources} attachments={attachments} onChange={(next) => { userEditedRef.current = true; setAttachments(next); }} />

        <CollapsibleRegion open={Boolean(error)}>
          {displayError && (
            <p role={error ? "alert" : undefined} className="pt-0.5 text-[12.5px] font-medium text-[var(--danger)]">
              {displayError}
            </p>
          )}
        </CollapsibleRegion>
      </form>
    </ModalShell>
  );
}
