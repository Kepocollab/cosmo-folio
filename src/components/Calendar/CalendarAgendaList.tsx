import { useMemo, useRef, useState, type KeyboardEvent } from "react";
import { Check, FileText, Plus } from "lucide-react";
import type { CalendarEvent } from "../../types/calendar";
import type { ResourceItem } from "../../types/resources";
import {
  CATEGORY_LABELS,
  formatAriaDate,
  resolveEventSwatch,
  todayIso,
} from "./calendarUtils";

export type AgendaScope = "upcoming" | "month" | "all";

export interface CalendarAgendaListProps {
  events: CalendarEvent[];
  resources: ResourceItem[];
  selectedDate: string;
  cursorYear: number;
  cursorMonth: number;
  onToggleDone: (id: string) => void;
  onSelectEvent: (ev: CalendarEvent) => void;
  onOpenResource: (resourceId: string) => void;
  onQuickAdd: (iso: string) => void;
}

function monthBounds(year: number, monthIndex: number): { first: string; last: string } {
  const mm = String(monthIndex + 1).padStart(2, "0");
  const lastDay = new Date(year, monthIndex + 1, 0).getDate();
  return {
    first: `${year}-${mm}-01`,
    last: `${year}-${mm}-${String(lastDay).padStart(2, "0")}`,
  };
}

function sortAgendaEvents(a: CalendarEvent, b: CalendarEvent): number {
  if (a.date !== b.date) return a.date.localeCompare(b.date);
  const aTime = a.startTime ?? "";
  const bTime = b.startTime ?? "";
  if (aTime !== bTime) return aTime.localeCompare(bTime);
  return a.title.localeCompare(b.title);
}

function groupByDate(events: CalendarEvent[]): Array<{ iso: string; items: CalendarEvent[] }> {
  const map = new Map<string, CalendarEvent[]>();
  for (const ev of events) {
    const bucket = map.get(ev.date);
    if (bucket) bucket.push(ev);
    else map.set(ev.date, [ev]);
  }
  return Array.from(map.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([iso, items]) => ({ iso, items }));
}

export function CalendarAgendaList({
  events,
  resources,
  selectedDate,
  cursorYear,
  cursorMonth,
  onToggleDone,
  onSelectEvent,
  onOpenResource,
  onQuickAdd,
}: CalendarAgendaListProps) {
  const [scope, setScope] = useState<AgendaScope>("upcoming");
  const tabRefs = useRef<Map<AgendaScope, HTMLButtonElement>>(new Map());
  const today = todayIso();

  const resourceMap = useMemo(() => {
    const map = new Map<string, ResourceItem>();
    for (const r of resources) map.set(r.id, r);
    return map;
  }, [resources]);

  const { upcoming, month, all } = useMemo(() => {
    const sorted = [...events].sort(sortAgendaEvents);
    const bounds = monthBounds(cursorYear, cursorMonth);
    return {
      upcoming: sorted.filter((ev) => (ev.endDate ?? ev.date) >= today),
      month: sorted.filter((ev) => {
        const end = ev.endDate ?? ev.date;
        return ev.date <= bounds.last && end >= bounds.first;
      }),
      all: sorted,
    };
  }, [events, cursorYear, cursorMonth, today]);

  const options = useMemo<ReadonlyArray<{ id: AgendaScope; label: string; count: number }>>(
    () => [
      { id: "upcoming", label: "Upcoming", count: upcoming.length },
      { id: "month", label: "Month", count: month.length },
      { id: "all", label: "All", count: all.length },
    ],
    [upcoming.length, month.length, all.length],
  );

  const handleTabKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const idx = options.findIndex((o) => o.id === scope);
    let next = -1;
    if (e.key === "ArrowRight") next = (idx + 1) % options.length;
    else if (e.key === "ArrowLeft") next = (idx - 1 + options.length) % options.length;
    else if (e.key === "Home") next = 0;
    else if (e.key === "End") next = options.length - 1;
    if (next >= 0) {
      e.preventDefault();
      const target = options[next];
      setScope(target.id);
      tabRefs.current.get(target.id)?.focus();
    }
  };

  const visibleEvents = scope === "upcoming" ? upcoming : scope === "month" ? month : all;
  const groups = useMemo(() => groupByDate(visibleEvents), [visibleEvents]);

  return (
    <section className="space-y-3">
      <div
        role="tablist"
        aria-label="Agenda scope"
        onKeyDown={handleTabKeyDown}
        className="flex items-center gap-4 border-b border-[var(--line)]"
      >
        {options.map((opt) => {
          const isActive = scope === opt.id;
          return (
            <button
              key={opt.id}
              ref={(el) => {
                if (el) tabRefs.current.set(opt.id, el);
                else tabRefs.current.delete(opt.id);
              }}
              type="button"
              role="tab"
              tabIndex={isActive ? 0 : -1}
              aria-selected={isActive}
              onClick={() => setScope(opt.id)}
              className={`relative inline-flex min-h-[30px] cursor-pointer items-center gap-1.5 pb-2 text-[13px] transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring-edge)] focus-visible:rounded-sm ${
                isActive
                  ? "font-semibold text-[var(--fg)]"
                  : "font-medium text-[var(--muted)] hover:text-[var(--fg)]"
              }`}
            >
              <span>{opt.label}</span>
              <span className="tabular-nums text-[11.5px] text-[var(--muted)]">{opt.count}</span>
              {isActive && (
                <span
                  aria-hidden="true"
                  className="absolute inset-x-0 bottom-[-1px] h-[2px] rounded-full bg-[var(--fg)]"
                />
              )}
            </button>
          );
        })}
      </div>

      <div key={scope} className="js-tab-glide js-card overflow-hidden rounded-[16px]">
        {groups.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-3 px-6 py-12 text-center">
            <p className="text-[14px] text-[var(--muted)]">
              {scope === "upcoming"
                ? "No upcoming events."
                : scope === "month"
                  ? "No events this month."
                  : "No events scheduled."}
            </p>
            <button
              type="button"
              onClick={() => onQuickAdd(selectedDate)}
              className="js-btn-subtle js-press inline-flex min-h-[32px] items-center gap-1.5 rounded-full px-3.5 text-[13px] font-medium focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring-edge)]"
            >
              <Plus className="h-3.5 w-3.5" strokeWidth={2} />
              <span>Add event</span>
            </button>
          </div>
        ) : (
          <div className="divide-y divide-[var(--line)]">
            {groups.map((group) => (
              <div key={group.iso} className="bg-[var(--surface)]">
                <div className="flex items-center justify-between gap-2 bg-[var(--surface-alt)]/75 px-4 py-2">
                  <div className="flex min-w-0 items-center gap-2">
                    <h2 className="truncate font-display text-[13px] font-semibold tabular-nums text-[var(--fg)]">
                      {formatAriaDate(group.iso)}
                    </h2>
                    <span className="shrink-0 text-[12px] tabular-nums text-[var(--muted)]">
                      {group.items.length}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => onQuickAdd(group.iso)}
                    aria-label={`Add event on ${formatAriaDate(group.iso)}`}
                    className="js-btn-ghost js-press flex h-7 w-7 shrink-0 items-center justify-center rounded-full focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring-edge)]"
                  >
                    <Plus className="h-3.5 w-3.5" strokeWidth={2} />
                  </button>
                </div>

                <ul className="divide-y divide-[var(--line)]">
                  {group.items.map((ev) => {
                    const swatch = resolveEventSwatch(ev.color);
                    const isDone = ev.status === "done";
                    const linked = ev.linkedResourceId ? resourceMap.get(ev.linkedResourceId) : undefined;
                    const timeLabel = ev.startTime
                      ? `${ev.startTime}${ev.endTime ? ` – ${ev.endTime}` : ""}`
                      : "All day";
                    const meta = [
                      timeLabel,
                      ev.location || null,
                      ev.status === "provisional" ? "Provisional" : null,
                    ].filter(Boolean);

                    return (
                      <li
                        key={ev.id}
                        className="js-row-interactive flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3 sm:flex-nowrap"
                      >
                        <button
                          type="button"
                          onClick={() => onToggleDone(ev.id)}
                          aria-label={isDone ? `Mark "${ev.title}" not done` : `Mark "${ev.title}" done`}
                          aria-pressed={isDone}
                          className="js-press flex h-7 w-7 shrink-0 items-center justify-center rounded-full focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring-edge)]"
                        >
                          <span
                            className={`flex h-[18px] w-[18px] items-center justify-center rounded-full border transition-colors duration-150 ${
                              isDone
                                ? "border-[var(--fg)] bg-[var(--fg)] text-[var(--surface)]"
                                : "border-[var(--line-strong)] text-transparent hover:border-[var(--fg)] hover:text-[var(--fg)]"
                            }`}
                          >
                            <Check className="h-2.5 w-2.5" strokeWidth={2.6} />
                          </span>
                        </button>

                        <button
                          type="button"
                          onClick={() => onSelectEvent(ev)}
                          className={`min-w-0 flex-1 border-l-2 pl-2.5 text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring-edge)] focus-visible:rounded-sm ${swatch.border}`}
                        >
                          <div className="min-w-0">
                            <span
                              data-done={isDone ? "true" : "false"}
                              className={`js-strikethrough-line max-w-full truncate align-bottom text-[14px] font-medium transition-colors duration-200 ${
                                isDone ? "text-[var(--muted)]" : "text-[var(--fg)]"
                              }`}
                            >
                              {ev.title}
                            </span>
                          </div>
                          <div className="mt-0.5 truncate text-[12px] tabular-nums text-[var(--muted)]">
                            {meta.join(" · ")}
                          </div>
                        </button>

                        <div className="flex shrink-0 items-center gap-2 pl-10 sm:pl-0">
                          {linked && (
                            <button
                              type="button"
                              onClick={() => onOpenResource(linked.id)}
                              className="js-btn-subtle js-press inline-flex min-h-[26px] max-w-[168px] items-center gap-1.5 rounded-full px-2.5 text-[12px] font-medium focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring-edge)]"
                            >
                              <FileText className="h-3 w-3 shrink-0 text-[var(--muted)]" strokeWidth={1.8} />
                              <span className="truncate">{linked.title}</span>
                            </button>
                          )}
                          <span
                            className={`hidden rounded-full px-2 py-0.5 text-[11.5px] font-medium sm:inline-flex ${swatch.pill} ${swatch.text}`}
                          >
                            {CATEGORY_LABELS[ev.category]}
                          </span>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
