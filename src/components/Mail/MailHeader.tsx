import { memo, useMemo } from "react";
import { Archive, CheckCheck } from "lucide-react";
import type { MailAccount } from "../../types";
import { AnimatedBanner } from "../shared/AnimatedBanner";
import { AppSelect, type AppSelectOption } from "../shared/AppSelect";

export interface MailHeaderProps {
  accounts: MailAccount[];
  selectedAccountId: string | null;
  showArchived: boolean;
  archivedCount: number;
  unreadCount: number;
  onSelectAccount: (accountId: string | null) => void;
  onToggleArchived: () => void;
  onMarkAllRead: () => void;
}

const ALL_INBOXES_VALUE = "__all__";

export const MailHeader = memo(function MailHeader({
  accounts,
  selectedAccountId,
  showArchived,
  archivedCount,
  unreadCount,
  onSelectAccount,
  onToggleArchived,
  onMarkAllRead,
}: MailHeaderProps) {
  const accountOptions = useMemo<ReadonlyArray<AppSelectOption<string>>>(
    () => [
      { value: ALL_INBOXES_VALUE, label: "All inboxes" },
      ...accounts.map((acc) => ({ value: acc.id, label: acc.label })),
    ],
    [accounts],
  );

  return (
    <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-[var(--line)] bg-[var(--surface)] px-3 py-2 sm:px-4">
      <div className="flex min-w-0 items-center gap-1.5 sm:gap-2">
        <AppSelect
          value={selectedAccountId ?? ALL_INBOXES_VALUE}
          options={accountOptions}
          onChange={(val) => onSelectAccount(val === ALL_INBOXES_VALUE ? null : val)}
          ariaLabel="Mail account"
          size="sm"
          variant="pill"
          triggerClassName="max-w-[144px] sm:max-w-[200px]"
        />

        <button
          type="button"
          onClick={onToggleArchived}
          aria-pressed={showArchived}
          title={showArchived ? "Back to inbox" : "View archived messages"}
          className={`js-press inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg px-2.5 text-[12.5px] font-medium transition-colors duration-150 ${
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

        <span
          title="Sample inbox stored locally in your browser — no external email is sent."
          className="hidden select-none whitespace-nowrap pl-1 text-[11.5px] text-[var(--muted)] sm:inline"
        >
          Local demo
        </span>
      </div>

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
          className="js-btn-ghost inline-flex h-8 shrink-0 items-center justify-center gap-1.5 rounded-lg px-2.5 text-[12.5px] font-medium whitespace-nowrap"
        >
          <CheckCheck className="h-3.5 w-3.5 shrink-0" strokeWidth={1.85} />
          <span>Mark all read</span>
        </button>
      </AnimatedBanner>
    </div>
  );
});
