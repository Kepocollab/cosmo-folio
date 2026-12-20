import { useMemo, useRef, useState } from "react";
import { Check, Plus } from "lucide-react";
import { getEventResourceIds } from "../../store/workspaceLinks";
import type { CalendarEvent } from "../../types/calendar";
import type { ResourceItem } from "../../types/resources";
import { ResourceKindIcon } from "../Resources/ResourceCardMedia";
import { AnimatedTabPanel } from "../shared/AnimatedTabPanel";
import { SlidingUnderlineTabs } from "./SlidingUnderlineTabs";
import {
  CATEGORY_LABELS,
  formatAriaDate,
  formatShortDate,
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
  navDir?: number;
  scope?: AgendaScope;
  onScopeChange?: (next: AgendaScope) => void;
  onToggleDone: (id: string) => void;
  onSelectEvent: (ev: CalendarEvent) => void;
  onOpenResource: (resourceId: string) => void;
  onQuickAdd: (iso: string) => void;
}

const SCOPE_ORDER: Record<AgendaScope, number> = { upcoming: 0, month: 1, all: 2 };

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
  navDir = 0,
  scope: controlledScope,
  onScopeChange,
  onToggleDone,
  onSelectEvent,
  onOpenResource,
  onQuickAdd,
}: CalendarAgendaListProps) {
  const [localScope, setLocalScope] = useState<AgendaScope>("upcoming");
  const scope = controlledScope ?? localScope;
  const setScope = onScopeChange ?? setLocalScope;

  const prevScopeRef = useRef<AgendaScope>(scope);
  const prevMonthRef = useRef(`${cursorYear}-${cursorMonth}`);
  const panelDirRef = useRef(0);
  const curMonthKey = `${cursorYear}-${cursorMonth}`;
  if (prevScopeRef.current !== scope) {
    panelDirRef.current = SCOPE_ORDER[scope] > SCOPE_ORDER[prevScopeRef.current] ? 1 : -1;
    prevScopeRef.current = scope;
    prevMonthRef.current = curMonthKey;
  } else if (scope === "month" && prevMonthRef.current !== curMonthKey) {
    panelDirRef.current = navDir;
    prevMonthRef.current = curMonthKey;
  }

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

  const visibleEvents = scope === "upcoming" ? upcoming : scope === "month" ? month : all;
  const groups = useMemo(() => groupByDate(visibleEvents), [visibleEvents]);
  const panelKey = scope === "month" ? `month-${curMonthKey}` : scope;

  return (
    <section className="space-y-3">
      <SlidingUnderlineTabs
        options={options}
        value={scope}
        onChange={setScope}
        ariaLabel="Agenda scope"
      />

      <AnimatedTabPanel panelKey={panelKey} direction={panelDirRef.current}>
        <div className="js-card overflow-hidden rounded-[16px]">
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
                      {group.iso === today && (
                        <span className="shrink-0 text-[11.5px] font-semibold text-[var(--accent)]">
                          Today
                        </span>
                      )}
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
                      const linkedList = getEventResourceIds(ev)
                        .map((id) => resourceMap.get(id))
                        .filter((item): item is ResourceItem => Boolean(item));
                      const dateRange =
                        ev.endDate && ev.endDate > ev.date
                          ? `${formatShortDate(ev.date)} – ${formatShortDate(ev.endDate)}`
                          : null;
                      const timeLabel = ev.startTime
                        ? `${ev.startTime}${ev.endTime ? ` – ${ev.endTime}` : ""}`
                        : "All day";
                      const meta = [
                        dateRange,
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
                              <Check
                                className={`h-2.5 w-2.5 transition-transform duration-150 ease-[var(--ease-out)] motion-reduce:transition-none ${
                                  isDone ? "scale-100" : "scale-75"
                                }`}
                                strokeWidth={2.6}
                              />
                            </span>
                          </button>

                          <button
                            type="button"
                            onClick={() => onSelectEvent(ev)}
                            className={`min-w-0 flex-1 border-l-2 pl-2.5 text-left focus:outline-none focus-visible:rounded-sm focus-visible:ring-2 focus-visible:ring-[var(--focus-ring-edge)] ${swatch.border}`}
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

                          <div className="flex shrink-0 flex-wrap items-center gap-1.5 pl-10 sm:pl-0">
                            {linkedList.map((res) => (
                              <button
                                key={res.id} type="button" onClick={() => onOpenResource(res.id)}
                                className="js-btn-subtle js-press inline-flex min-h-[26px] max-w-[168px] items-center gap-1.5 rounded-full px-2.5 text-[12px] font-medium focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring-edge)]"
                              >
                                <ResourceKindIcon kind={res.kind} className="h-3 w-3 shrink-0 text-[var(--muted)]" />
                                <span className="truncate">{res.title}</span>
                              </button>
                            ))}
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
      </AnimatedTabPanel>
    </section>
  );
}
