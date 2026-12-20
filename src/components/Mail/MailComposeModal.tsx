import { useEffect, useId, useMemo, useRef, useState, type FormEvent } from "react";
import { Send } from "lucide-react";
import type { MailAccount } from "../../types";
import { AppSelect, type AppSelectOption } from "../shared/AppSelect";
import { CollapsibleRegion } from "../shared/CollapsibleRegion";
import { ModalShell } from "../shared/ModalShell";

export interface MailComposeModalProps {
  open: boolean;
  accounts: MailAccount[];
  defaultAccountId: string;
  onClose: () => void;
  onSend: (input: {
    accountId: string;
    toEmail: string;
    subject: string;
    body: string;
  }) => void;
}

export function MailComposeModal({
  open,
  accounts,
  defaultAccountId,
  onClose,
  onSend,
}: MailComposeModalProps) {
  const [accountId, setAccountId] = useState(defaultAccountId);
  const [toEmail, setToEmail] = useState("");
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [displayError, setDisplayError] = useState<string | null>(null);

  const toInputRef = useRef<HTMLInputElement | null>(null);
  const formId = useId();
  const fromLabelId = useId();
  const toId = useId();
  const subjectId = useId();
  const bodyId = useId();

  useEffect(() => {
    if (!open) return;
    setAccountId(defaultAccountId || accounts[0]?.id || "");
    setToEmail("");
    setSubject("");
    setBody("");
    setError(null);
    setDisplayError(null);
  }, [open, defaultAccountId, accounts]);

  const accountOptions = useMemo<ReadonlyArray<AppSelectOption<string>>>(
    () =>
      accounts.map((acc) => ({
        value: acc.id,
        label: `${acc.label} — ${acc.email}`,
      })),
    [accounts],
  );

  const canSubmit = toEmail.trim().length > 0 && body.trim().length > 0;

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
    onSend({
      accountId: accountId || accounts[0]?.id || "acc-campus",
      toEmail: cleanTo,
      subject: subject.trim(),
      body: cleanBody,
    });
  };

  const handleFormSubmit = (e: FormEvent) => {
    e.preventDefault();
    submitForm();
  };

  return (
    <ModalShell
      open={open}
      title="New message"
      onClose={onClose}
      maxWidthClassName="max-w-lg"
      initialFocusRef={toInputRef}
      footer={
        <div className="flex w-full flex-wrap items-center justify-between gap-2">
          <p className="text-[11.5px] text-[var(--muted)]">
            Saved locally — no external email sent.
          </p>
          <div className="ml-auto flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="js-btn-subtle h-8 rounded-full px-4 text-[13px] font-medium"
            >
              Cancel
            </button>
            <button
              type="submit"
              form={formId}
              disabled={!canSubmit}
              className="js-btn-ink inline-flex h-8 items-center gap-1.5 rounded-full px-4 text-[13px] font-medium"
            >
              <Send className="h-3.5 w-3.5 shrink-0" strokeWidth={1.9} />
              <span>Send</span>
            </button>
          </div>
        </div>
      }
    >
      <form id={formId} onSubmit={handleFormSubmit} className="space-y-3.5" noValidate>
        <div>
          <span
            id={fromLabelId}
            className="mb-1.5 block text-[12.5px] font-medium text-[var(--muted)]"
          >
            From
          </span>
          <AppSelect
            value={accountId}
            options={accountOptions}
            onChange={setAccountId}
            ariaLabelledBy={fromLabelId}
            variant="field"
            size="md"
          />
        </div>

        <div>
          <label
            htmlFor={toId}
            className="mb-1.5 block text-[12.5px] font-medium text-[var(--muted)]"
          >
            To
          </label>
          <input
            ref={toInputRef}
            id={toId}
            type="email"
            value={toEmail}
            onChange={(e) => {
              setToEmail(e.target.value);
              if (error) setError(null);
            }}
            placeholder="recipient@oakridge.edu"
            className="js-field block h-9 w-full rounded-xl px-3 text-[13.5px] text-[var(--fg)] placeholder:text-[var(--muted)]"
          />
        </div>

        <div>
          <label
            htmlFor={subjectId}
            className="mb-1.5 block text-[12.5px] font-medium text-[var(--muted)]"
          >
            Subject
          </label>
          <input
            id={subjectId}
            type="text"
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
            placeholder="Subject"
            className="js-field block h-9 w-full rounded-xl px-3 text-[13.5px] text-[var(--fg)] placeholder:text-[var(--muted)]"
          />
        </div>

        <div>
          <div className="mb-1.5 flex items-center justify-between gap-2">
            <label
              htmlFor={bodyId}
              className="text-[12.5px] font-medium text-[var(--muted)]"
            >
              Message
            </label>
            <span className="hidden text-[12px] text-[var(--muted)] sm:inline">⌘↵ to send</span>
          </div>
          <textarea
            id={bodyId}
            value={body}
            onChange={(e) => {
              setBody(e.target.value);
              if (error) setError(null);
            }}
            onKeyDown={(e) => {
              if ((e.metaKey || e.ctrlKey) && e.key === "Enter" && canSubmit) {
                e.preventDefault();
                submitForm();
              }
            }}
            rows={6}
            placeholder="Write your message…"
            className="js-field block w-full resize-none rounded-xl px-3 py-2.5 text-[14px] leading-relaxed text-[var(--fg)] placeholder:text-[var(--muted)]"
          />
        </div>

        <CollapsibleRegion open={Boolean(error)}>
          {displayError && (
            <p
              role={error ? "alert" : undefined}
              className="pt-0.5 text-[12.5px] font-medium text-[var(--danger)]"
            >
              {displayError}
            </p>
          )}
        </CollapsibleRegion>
      </form>
    </ModalShell>
  );
}
