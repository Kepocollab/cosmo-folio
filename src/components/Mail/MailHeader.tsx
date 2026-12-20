import { memo, useMemo } from "react";
import { Archive, CheckCheck, CloudDownload, FileText, Upload } from "lucide-react";
import type { MailAccount } from "../../types";
import { AnimatedBanner } from "../shared/AnimatedBanner";
import { AppSelect, type AppSelectOption } from "../shared/AppSelect";

export interface MailHeaderProps {
  accounts: MailAccount[];
  selectedAccountId: string | null;
  showArchived: boolean;
  archivedCount: number;
  unreadCount: number;
  digestFetching?: boolean;
  hasDigest?: boolean;
  showingDigest?: boolean;
  onSelectAccount: (accountId: string | null) => void;
  onToggleArchived: () => void;
  onOpenImport: () => void;
  onMarkAllRead: () => void;
  onFetchAllMail?: () => void;
  onToggleDigest?: () => void;
}

const ALL_INBOXES_VALUE = "__all__";

export const MailHeader = memo(function MailHeader({
  accounts,
  selectedAccountId,
  showArchived,
  archivedCount,
  unreadCount,
  digestFetching = false,
  hasDigest = false,
  showingDigest = false,
  onSelectAccount,
  onToggleArchived,
  onOpenImport,
  onMarkAllRead,
  onFetchAllMail,
  onToggleDigest,
}: MailHeaderProps) {
  const accountOptions = useMemo<ReadonlyArray<AppSelectOption<string>>>(
    () => [
      { value: ALL_INBOXES_VALUE, label: "All inboxes" },
      ...accounts.map((acc) => ({ value: acc.id, label: acc.label })),
    ],
    [accounts],
  );

  return (
    <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-[var(--line)] bg-[var(--surface)] px-2.5 py-2 sm:px-4">
      <div className="flex min-w-0 items-center gap-1.5 sm:gap-2">
        <AppSelect
          value={selectedAccountId ?? ALL_INBOXES_VALUE}
          options={accountOptions}
          onChange={(val) => onSelectAccount(val === ALL_INBOXES_VALUE ? null : val)}
          ariaLabel="Mail account"
          size="sm"
          variant="pill"
          triggerClassName="max-w-[116px] sm:max-w-[200px]"
        />

        <button
          type="button"
          onClick={onToggleArchived}
          aria-pressed={showArchived}
          title={showArchived ? "Back to inbox" : "View archived messages"}
          className={`js-press inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg px-2 text-[12.5px] font-medium transition-colors duration-150 sm:px-2.5 ${
            showArchived
              ? "bg-[var(--surface-hover)] text-[var(--fg)]"
              : "js-btn-ghost"
          }`}
        >
          <Archive className="h-3.5 w-3.5 shrink-0" strokeWidth={1.8} />
          <span>Archive</span>
          {archivedCount > 0 && (
            <span className="tabular-nums text-[11.5px] text-[var(--muted)]">
              {archivedCount}
            </span>
          )}
        </button>

        <span aria-hidden="true" className="h-3.5 w-px shrink-0 bg-[var(--line)]" />

        <span
          title="Sample inbox stored locally in your browser — no external email is sent."
          className="inline-flex shrink-0 select-none items-center whitespace-nowrap rounded-md border border-[var(--line)] bg-[var(--surface-alt)] px-1.5 py-0.5 text-[11.5px] font-medium leading-none text-[var(--muted)]"
        >
          Demo
        </span>

        <button
          type="button"
          onClick={onOpenImport}
          title="Import email (.eml or paste)"
          aria-label="Import email"
          className="js-btn-ghost js-press inline-flex h-8 w-8 shrink-0 items-center justify-center gap-1.5 rounded-lg text-[12.5px] font-medium whitespace-nowrap sm:w-auto sm:px-2.5"
        >
          <Upload className="h-3.5 w-3.5 shrink-0" strokeWidth={1.85} />
          <span className="hidden sm:inline">Import</span>
        </button>

        {hasDigest && onToggleDigest && (
          <button
            type="button"
            onClick={onToggleDigest}
            aria-pressed={showingDigest}
            aria-label="AI Mail Digest"
            className={`js-press inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full ps-2.5 pe-3 text-[12.5px] font-medium whitespace-nowrap ${
              showingDigest ? "js-btn-ink" : "js-btn-ghost"
            }`}
          >
            <FileText className="h-3.5 w-3.5 shrink-0" strokeWidth={1.85} />
            <span className="hidden md:inline">AI Digest</span>
          </button>
        )}
      </div>

      <div className="flex shrink-0 items-center gap-1.5">
        <AnimatedBanner
          show={!showArchived && unreadCount > 0}
          bannerKey="mail-mark-all-read"
          variant="pill"
          className="flex shrink-0 items-center"
        >
          <button
            type="button"
            onClick={onMarkAllRead}
            title="Mark all inbox messages as read"
            aria-label="Mark all read"
            className="js-btn-ghost inline-flex h-8 w-8 shrink-0 items-center justify-center gap-1.5 rounded-lg text-[12.5px] font-medium whitespace-nowrap sm:w-auto sm:px-2.5"
          >
            <CheckCheck className="h-3.5 w-3.5 shrink-0" strokeWidth={1.85} />
            <span className="hidden lg:inline">Mark all read</span>
          </button>
        </AnimatedBanner>

        {onFetchAllMail && (
          <button
            type="button"
            disabled={digestFetching}
            onClick={onFetchAllMail}
            aria-label="Fetch mail and PDFs"
            title="Fetch all emails and extract embedded PDFs into Resources"
            className="js-btn-primary js-press inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full ps-2.5 pe-3 text-[12.5px] font-medium whitespace-nowrap"
          >
            <CloudDownload className="h-3.5 w-3.5 shrink-0" strokeWidth={2} />
            <span className="hidden sm:inline">{digestFetching ? "Fetching…" : "Fetch mail & PDFs"}</span>
            <span className="sm:hidden">{digestFetching ? "Sync…" : "Fetch"}</span>
          </button>
        )}
      </div>
    </div>
  );
});
