import { memo } from "react";
import { Calendar, ChevronRight, Folder, Mail, Star } from "lucide-react";
import { formatEventDateLabel } from "../Mail/mailHelpers";
import { ResourceKindIcon } from "../Resources/ResourceCardMedia";
import { CollapsibleRegion } from "../shared/CollapsibleRegion";
import type { CalendarEvent, MailAccount, MailMessage, ResourceItem } from "../../types";

export interface FolderGroup {
  name: string;
  items: ResourceItem[];
}

export const SidebarInboxesSection = memo(function SidebarInboxesSection({
  accounts,
  messages,
  onOpenInboxAccount,
}: {
  accounts: ReadonlyArray<MailAccount>;
  messages: ReadonlyArray<MailMessage>;
  onOpenInboxAccount: (accountId: string | null) => void;
}) {
  return (
    <section aria-label="Inboxes" className="space-y-1">
      <div className="px-2 text-[11.5px] font-semibold text-[var(--muted)]">Inboxes</div>
      <div className="space-y-0.5">
        {accounts.map((acc) => {
          const unread = messages.filter((m) => !m.isArchived && m.accountId === acc.id && m.isUnread).length;
          return (
            <button
              key={acc.id}
              type="button"
              onClick={() => onOpenInboxAccount(acc.id)}
              className="js-press flex h-8 w-full items-center justify-between gap-2 rounded-[9px] px-2 text-left text-[13px] font-medium text-[var(--fg)] transition-colors hover:bg-[var(--surface-hover)]"
            >
              <span className="flex min-w-0 items-center gap-2">
                <Mail className="h-3.5 w-3.5 shrink-0 text-[var(--muted)]" strokeWidth={1.75} />
                <span className="truncate">{acc.label}</span>
              </span>
              {unread > 0 && (
                <span className="shrink-0 tabular-nums text-[11.5px] font-semibold text-[var(--muted)]">
                  {unread}
                </span>
              )}
            </button>
          );
        })}
      </div>
    </section>
  );
});

export const SidebarFavoritesSection = memo(function SidebarFavoritesSection({
  favorites,
  activeResourceId,
  onOpenResource,
}: {
  favorites: ReadonlyArray<ResourceItem>;
  activeResourceId: string | null;
  onOpenResource: (resourceId: string) => void;
}) {
  if (favorites.length === 0) return null;
  return (
    <section aria-label="Favorites" className="space-y-1">
      <div className="px-2 text-[11.5px] font-semibold text-[var(--muted)]">Favorites</div>
      <div className="space-y-0.5">
        {favorites.slice(0, 6).map((item) => {
          const active = item.id === activeResourceId;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onOpenResource(item.id)}
              className={`js-press flex h-8 w-full items-center gap-2 rounded-[9px] px-2 text-left text-[13px] transition-colors ${
                active
                  ? "bg-[var(--surface-hover)] font-semibold text-[var(--fg)]"
                  : "font-medium text-[var(--fg)] hover:bg-[var(--surface-hover)]"
              }`}
            >
              <Star className="h-3.5 w-3.5 shrink-0 fill-[var(--warn)] text-[var(--warn)]" strokeWidth={1.7} />
              <span className="min-w-0 flex-1 truncate">{item.title}</span>
            </button>
          );
        })}
      </div>
    </section>
  );
});

export const SidebarFoldersSection = memo(function SidebarFoldersSection({
  folders,
  expandedFolders,
  activeResourceId,
  onToggleFolder,
  onOpenResource,
}: {
  folders: ReadonlyArray<FolderGroup>;
  expandedFolders: Readonly<Record<string, boolean>>;
  activeResourceId: string | null;
  onToggleFolder: (folderName: string) => void;
  onOpenResource: (resourceId: string) => void;
}) {
  return (
    <section aria-label="Folders" className="space-y-1">
      <div className="px-2 text-[11.5px] font-semibold text-[var(--muted)]">Folders</div>
      <div className="space-y-0.5">
        {folders.map((group) => {
          const isOpen = Boolean(expandedFolders[group.name]);
          return (
            <div key={group.name}>
              <button
                type="button"
                aria-expanded={isOpen}
                onClick={() => onToggleFolder(group.name)}
                className="js-press flex h-8 w-full items-center gap-1.5 rounded-[9px] px-2 text-left text-[13px] font-medium text-[var(--fg)] transition-colors hover:bg-[var(--surface-hover)]"
              >
                <ChevronRight
                  className={`h-3.5 w-3.5 shrink-0 text-[var(--muted)] transition-transform duration-200 ease-[var(--ease-out)] motion-reduce:transition-none ${
                    isOpen ? "rotate-90" : "rotate-0"
                  }`}
                  strokeWidth={1.9}
                />
                <Folder className="h-3.5 w-3.5 shrink-0 text-[var(--muted)]" strokeWidth={1.75} />
                <span className="min-w-0 flex-1 truncate">{group.name}</span>
                <span className="shrink-0 tabular-nums text-[11.5px] text-[var(--muted)]">{group.items.length}</span>
              </button>

              <CollapsibleRegion open={isOpen} className="pl-5">
                <div className="space-y-0.5 py-0.5">
                  {group.items.map((item) => {
                    const active = item.id === activeResourceId;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => onOpenResource(item.id)}
                        className={`js-press flex h-7 w-full items-center gap-2 rounded-[8px] px-2 text-left text-[12.5px] transition-colors ${
                          active
                            ? "bg-[var(--surface-hover)] font-semibold text-[var(--fg)]"
                            : "text-[var(--fg)]/90 hover:bg-[var(--surface-hover)]"
                        }`}
                      >
                        <ResourceKindIcon kind={item.kind} className="h-3.5 w-3.5 shrink-0 text-[var(--muted)]" />
                        <span className="min-w-0 flex-1 truncate">{item.title}</span>
                      </button>
                    );
                  })}
                </div>
              </CollapsibleRegion>
            </div>
          );
        })}
      </div>
    </section>
  );
});

export const SidebarUpcomingSection = memo(function SidebarUpcomingSection({
  events,
  onJumpToCalendar,
}: {
  events: ReadonlyArray<CalendarEvent>;
  onJumpToCalendar: (dateIso: string, eventId?: string) => void;
}) {
  if (events.length === 0) return null;
  return (
    <section aria-label="Upcoming schedule" className="space-y-1">
      <div className="px-2 text-[11.5px] font-semibold text-[var(--muted)]">Upcoming</div>
      <div className="space-y-0.5">
        {events.slice(0, 4).map((ev) => (
          <button
            key={ev.id}
            type="button"
            onClick={() => onJumpToCalendar(ev.date, ev.id)}
            className="js-press flex min-h-8 w-full items-center justify-between gap-2 rounded-[9px] px-2 py-1 text-left transition-colors hover:bg-[var(--surface-hover)]"
          >
            <span className="flex min-w-0 items-center gap-2">
              <Calendar className="h-3.5 w-3.5 shrink-0 text-[var(--muted)]" strokeWidth={1.75} />
              <span className="truncate text-[12.5px] font-medium text-[var(--fg)]">{ev.title}</span>
            </span>
            <span className="shrink-0 tabular-nums text-[11.5px] text-[var(--muted)]">
              {formatEventDateLabel(ev.date)}
            </span>
          </button>
        ))}
      </div>
    </section>
  );
});
