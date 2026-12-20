import { memo, useMemo } from "react";
import { useReducedMotion } from "motion/react";
import { Archive, Inbox, Search, X } from "lucide-react";
import type { MailAccount, MailFilter, MailMessage } from "../../types";
import { AnimatedBanner } from "../shared/AnimatedBanner";
import { SlidingSegmentedControl, type SegmentedOption } from "../shared/SlidingSegmentedControl";
import { resolveAccountLabel } from "./mailHelpers";
import { MailMessageRow } from "./MailMessageRow";

export interface MailMessageListProps {
  messages: MailMessage[];
  accountsById: ReadonlyMap<string, MailAccount>;
  showAccountBadge: boolean;
  showArchived: boolean;
  selectedMessageId: string | null;
  isMobileList: boolean;
  filter: MailFilter;
  unreadCount: number;
  starredCount: number;
  searchQuery: string;
  onFilterChange: (filter: MailFilter) => void;
  onSearchChange: (query: string) => void;
  onSelectMessage: (msg: MailMessage) => void;
  onDeleteMessage: (msg: MailMessage) => void;
  onResetFilters: () => void;
}

export const MailMessageList = memo(function MailMessageList({
  messages,
  accountsById,
  showAccountBadge,
  showArchived,
  selectedMessageId,
  isMobileList,
  filter,
  unreadCount,
  starredCount,
  searchQuery,
  onFilterChange,
  onSearchChange,
  onSelectMessage,
  onDeleteMessage,
  onResetFilters,
}: MailMessageListProps) {
  const reduced = Boolean(useReducedMotion());

  const filterOptions = useMemo<ReadonlyArray<SegmentedOption<MailFilter>>>(
    () => [
      { id: "all", label: "All" },
      { id: "unread", label: "Unread", count: unreadCount > 0 ? unreadCount : undefined },
      { id: "starred", label: "Starred", count: starredCount > 0 ? starredCount : undefined },
    ],
    [unreadCount, starredCount],
  );

  const hasActiveFilter = filter !== "all" || searchQuery.trim().length > 0;
  const listKey = `${showArchived ? "arch" : "inbox"}-${filter}`;

  return (
    <aside
      aria-label={showArchived ? "Archived messages" : "Inbox messages"}
      className="flex h-full min-h-0 w-full flex-col border-r border-[var(--line)] bg-[var(--surface)]"
    >
      <div className="shrink-0 space-y-2 border-b border-[var(--line)] px-3 py-2.5">
        <div className="js-field flex h-9 items-center gap-2 rounded-xl px-2.5">
          <Search className="h-3.5 w-3.5 shrink-0 text-[var(--muted)]" strokeWidth={1.85} />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder={showArchived ? "Search archive…" : "Search mail…"}
            aria-label="Search mail"
            className="min-w-0 flex-1 bg-transparent text-[13.5px] text-[var(--fg)] placeholder:text-[var(--muted)] focus:outline-none"
          />
          <AnimatedBanner
            show={searchQuery.length > 0}
            bannerKey="mail-search-clear"
            variant="pill"
            className="shrink-0"
          >
            <button
              type="button"
              onClick={() => onSearchChange("")}
              aria-label="Clear search"
              className="js-btn-ghost flex h-6 w-6 shrink-0 items-center justify-center rounded-md"
            >
              <X className="h-3.5 w-3.5" strokeWidth={2} />
            </button>
          </AnimatedBanner>
        </div>

        <SlidingSegmentedControl
          options={filterOptions}
          value={filter}
          onChange={onFilterChange}
          ariaLabel="Message filter"
          className="h-8 w-full"
          buttonClassName="flex-1 h-full py-0 px-2 text-[12.5px]"
        />
      </div>

      <div className="js-scroll-page min-h-0 flex-1">
        {messages.length === 0 ? (
          <div className="flex h-full min-h-[240px] flex-col items-center justify-center px-6 text-center">
            <span className="mb-3 flex h-11 w-11 items-center justify-center rounded-2xl border border-[var(--line)] bg-[var(--surface-alt)] text-[var(--muted)]">
              {hasActiveFilter ? (
                <Search className="h-5 w-5" strokeWidth={1.65} />
              ) : showArchived ? (
                <Archive className="h-5 w-5" strokeWidth={1.65} />
              ) : (
                <Inbox className="h-5 w-5" strokeWidth={1.65} />
              )}
            </span>
            <p className="text-[14px] font-medium text-[var(--fg)]">
              {hasActiveFilter
                ? "No matching messages"
                : showArchived
                  ? "Archive is empty"
                  : "Inbox is clear"}
            </p>
            {hasActiveFilter && (
              <button
                type="button"
                onClick={onResetFilters}
                className="js-btn-subtle mt-3 h-8 rounded-full px-3.5 text-[12.5px] font-medium"
              >
                Reset filters
              </button>
            )}
          </div>
        ) : (
          <div key={listKey} className="js-mail-list-enter divide-y divide-[var(--line)]">
            {messages.map((msg) => (
              <MailMessageRow
                key={msg.id}
                message={msg}
                accountLabel={resolveAccountLabel(accountsById, msg.accountId)}
                showAccountBadge={showAccountBadge}
                selected={msg.id === selectedMessageId}
                isMobileList={isMobileList}
                reduced={reduced}
                onSelect={onSelectMessage}
                onDelete={onDeleteMessage}
              />
            ))}
          </div>
        )}
      </div>
    </aside>
  );
});
