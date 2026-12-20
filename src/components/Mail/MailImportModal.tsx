import { useEffect, useId, useMemo, useRef, useState, type DragEvent } from "react";
import { FileUp, Upload } from "lucide-react";
import { parseEmlToMailMessage } from "../../lib/emlParser";
import { extractMailSuggestedEvents } from "../../store/mailSentenceParser";
import { workspaceActions } from "../../store/workspaceStore";
import type { MailAccount, MailMessage } from "../../types";
import { AnimatedBanner } from "../shared/AnimatedBanner";
import { AppSelect, type AppSelectOption } from "../shared/AppSelect";
import { ModalShell } from "../shared/ModalShell";
import { SlidingSegmentedControl, type SegmentedOption } from "../shared/SlidingSegmentedControl";

type ImportTab = "paste" | "file";
const MAX_EML_BYTES = 2 * 1024 * 1024;
let importSeq = 1;
const nextImportId = (prefix: string): string =>
  `${prefix}-${Date.now().toString(36)}-${(importSeq += 1)}`;

const TAB_OPTIONS: ReadonlyArray<SegmentedOption<ImportTab>> = [
  { id: "paste", label: "Paste email" },
  { id: "file", label: "Upload .eml" },
];

export interface MailImportModalProps {
  open: boolean;
  accounts: MailAccount[];
  defaultAccountId: string;
  onClose: () => void;
  onImported: (message: MailMessage) => void;
}

export function MailImportModal({
  open,
  accounts,
  defaultAccountId,
  onClose,
  onImported,
}: MailImportModalProps) {
  const [tab, setTab] = useState<ImportTab>("paste");
  const [accountId, setAccountId] = useState(defaultAccountId);
  const [rawText, setRawText] = useState("");
  const [fileName, setFileName] = useState<string | null>(null);
  const [dragActive, setDragActive] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const accountLabelId = useId();
  const textareaId = useId();

  useEffect(() => {
    if (!open) return;
    setTab("paste");
    setAccountId(defaultAccountId || accounts[0]?.id || "acc-campus");
    setRawText("");
    setFileName(null);
    setDragActive(false);
    setError(null);
  }, [open, defaultAccountId, accounts]);

  const accountOptions = useMemo<ReadonlyArray<AppSelectOption<string>>>(
    () => accounts.map((acc) => ({ value: acc.id, label: `${acc.label} — ${acc.email}` })),
    [accounts],
  );

  const handleLoadFile = async (file: File | undefined) => {
    if (!file) return;
    if (file.size > MAX_EML_BYTES) {
      setError("File exceeds 2 MB limit.");
      return;
    }
    try {
      const content = await file.text();
      if (!content.trim()) {
        setError("This file appears empty.");
        return;
      }
      setRawText(content);
      setFileName(file.name);
      setError(null);
    } catch {
      setError("Could not read this file.");
    }
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragActive(false);
    void handleLoadFile(e.dataTransfer.files?.[0]);
  };

  const handleImport = () => {
    const trimmed = rawText.trim();
    if (!trimmed) {
      setError(tab === "file" ? "Choose an .eml file first." : "Paste a raw email or headers + body.");
      return;
    }
    const targetAccount = accountId || accounts[0]?.id || "acc-campus";
    const parsed = parseEmlToMailMessage(trimmed, targetAccount, nextImportId);
    if (!parsed) {
      setError("Could not parse this email payload.");
      return;
    }
    const detected = extractMailSuggestedEvents(parsed);
    const enriched: MailMessage = {
      ...parsed,
      suggestedEvents: detected.length > 0 ? detected : undefined,
      suggestedEvent: detected[0],
    };
    if (!workspaceActions.importMailMessage(enriched)) return;
    onImported(enriched);
    onClose();
  };

  const footer = (
    <div className="flex w-full items-center justify-end gap-2">
      <button type="button" onClick={onClose} className="js-btn-subtle h-8 rounded-full px-4 text-[13px] font-medium">
        Cancel
      </button>
      <button
        type="button"
        disabled={!rawText.trim()}
        onClick={handleImport}
        className="js-btn-ink inline-flex h-8 items-center gap-1.5 rounded-full px-4 text-[13px] font-medium disabled:opacity-45"
      >
        <Upload className="h-3.5 w-3.5 shrink-0" strokeWidth={1.9} />
        <span>Import</span>
      </button>
    </div>
  );

  return (
    <ModalShell open={open} title="Import email" onClose={onClose} maxWidthClassName="max-w-lg" initialFocusRef={textareaRef} footer={footer}>
      <div className="space-y-3.5">
        <AnimatedBanner
          show={Boolean(error)} bannerKey="mail-import-err" role="alert"
          className="rounded-xl border border-[var(--danger)] bg-[var(--danger-tint)] px-3 py-2 text-[12.5px] font-medium text-[var(--danger)]"
        >
          {error ?? ""}
        </AnimatedBanner>

        <SlidingSegmentedControl
          options={TAB_OPTIONS} value={tab} onChange={(next) => { setTab(next); setError(null); }}
          ariaLabel="Import source" className="h-8 w-full" buttonClassName="flex-1 h-full py-0 px-3 text-[12.5px]"
        />

        <div>
          <span id={accountLabelId} className="mb-1.5 block text-[12px] font-medium text-[var(--muted)]">Inbox account</span>
          <AppSelect value={accountId} options={accountOptions} onChange={setAccountId} ariaLabelledBy={accountLabelId} variant="field" size="md" />
        </div>

        {tab === "paste" ? (
          <div>
            <label htmlFor={textareaId} className="mb-1.5 block text-[12px] font-medium text-[var(--muted)]">
              Raw email or .eml text
            </label>
            <textarea
              ref={textareaRef}
              id={textareaId}
              rows={8}
              value={rawText}
              onChange={(e) => { setRawText(e.target.value); setFileName(null); if (error) setError(null); }}
              placeholder={"From: Prof. Lee <lee@oakridge.edu>\nSubject: Lab Check-in\n\nMeet Tuesday from 14:00 to 15:00 in Room 204."}
              className="js-field block w-full resize-none rounded-xl px-3 py-2.5 text-[13.5px] leading-relaxed text-[var(--fg)] placeholder:text-[var(--muted)]"
            />
          </div>
        ) : (
          <div
            onDragOver={(e) => { e.preventDefault(); setDragActive(true); }}
            onDragLeave={() => setDragActive(false)}
            onDrop={handleDrop}
            className={`flex flex-col items-center justify-center gap-2.5 rounded-2xl border border-dashed px-5 py-8 text-center transition-colors ${
              dragActive
                ? "border-[var(--accent)] bg-[var(--accent-tint)]/35"
                : "border-[var(--line-strong)] bg-[var(--surface-alt)]"
            }`}
          >
            <FileUp className="h-6 w-6 text-[var(--muted)]" strokeWidth={1.7} />
            <p className="text-[13.5px] font-medium text-[var(--fg)]">
              {fileName ? `Loaded: ${fileName}` : "Drop an .eml file here"}
            </p>
            <p className="text-[12px] text-[var(--muted)]">
              Supports RFC 5322 headers, attachments, and event detection.
            </p>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="js-btn-subtle h-8 rounded-full px-3.5 text-[12.5px] font-medium"
            >
              Choose file
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept=".eml,.txt,message/rfc822"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.target.value = "";
                void handleLoadFile(file);
              }}
            />
          </div>
        )}
      </div>
    </ModalShell>
  );
}
