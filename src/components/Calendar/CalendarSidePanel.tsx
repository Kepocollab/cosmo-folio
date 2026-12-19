import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { Check, FileText, Plus } from "lucide-react";
import { prefersReducedMotion } from "../../lib/motion";
import type { CalendarEvent } from "../../types/calendar";
import type { ResourceItem } from "../../types/resources";
import {
  compactEventTitle,
  formatAriaDate,
  formatShortDate,
  resolveEventSwatch,
  todayIso,
} from "./calendarUtils";

export interface CalendarSidePanelProps {
  selectedDate: string;
  selectedDayEvents: CalendarEvent[];
  upcomingEvents: CalendarEvent[];
  resources: ResourceItem[];
  onQuickAdd: (iso: string) => void;
  onToggleDone: (id: string) => void;
  onSelectEvent: (ev: CalendarEvent) => void;
  onOpenResource: (resourceId: string) => void;
}

function relativeDateLabel(ev: CalendarEvent, today: string): string {
  if (ev.date < today && ev.endDate && ev.endDate >= today) return "Ongoing";
  const [ay, am, ad] = today.split("-").map(Number);
  const [by, bm, bd] = ev.date.split("-").map(Number);
  const aUtc = Date.UTC(ay, am - 1, ad);
  const bUtc = Date.UTC(by, bm - 1, bd);
  const diff = Math.round((bUtc - aUtc) / 86_400_000);
  if (diff === 0) return "Today";
  if (diff === 1) return "Tomorrow";
  if (diff > 1 && diff <= 6) return `In ${diff}d`;
  return formatShortDate(ev.date);
}

const DAY_GLIDE_STYLE = { "--view-shift": "6px" } as CSSProperties;

export function CalendarSidePanel({
  selectedDate,
  selectedDayEvents,
  upcomingEvents,
  resources,
  onQuickAdd,
  onToggleDone,
  onSelectEvent,
  onOpenResource,
}: CalendarSidePanelProps) {
  const [completingIds, setCompletingIds] = useState<Set<string>>(() => new Set());
  const pendingTimersRef = useRef<Map<string, number>>(new Map());
  const cleanupTimersRef = useRef<Set<number>>(new Set());
  const onToggleDoneRef = useRef(onToggleDone);
  onToggleDoneRef.current = onToggleDone;

  const resourceMap = useMemo(() => {
    const map = new Map<string, ResourceItem>();
    for (const r of resources) map.set(r.id, r);
    return map;
  }, [resources]);

  useEffect(() => {
    const pending = pendingTimersRef.current;
    const cleanup = cleanupTimersRef.current;
    return () => {
      for (const [pendingId, timer] of pending.entries()) {
        window.clearTimeout(timer);
        onToggleDoneRef.current(pendingId);
      }
      pending.clear();
      cleanup.forEach((t) => window.clearTimeout(t));
      cleanup.clear();
    };
  }, []);

  const handleCompleteUpcoming = (id: string) => {
    if (completingIds.has(id) || pendingTimersRef.current.has(id)) return;
    setCompletingIds((prev) => new Set(prev).add(id));
    const delay = prefersReducedMotion() ? 40 : 300;
    const t1 = window.setTimeout(() => {
      pendingTimersRef.current.delete(id);
      onToggleDoneRef.current(id);
      const t2 = window.setTimeout(() => {
        cleanupTimersRef.current.delete(t2);
        setCompletingIds((prev) => {
          const next = new Set(prev);
          next.delete(id);
          return next;
        });
      }, 220);
      cleanupTimersRef.current.add(t2);
    }, delay);
    pendingTimersRef.current.set(id, t1);
  };

  const today = todayIso();

  return (
    <section className="grid grid-cols-1 items-start gap-4 md:grid-cols-2">
      <div className="js-card overflow-hidden rounded-[16px] p-4">
        <div className="flex items-center justify-between gap-2 border-b border-[var(--hairline)] pb-3">
          <h2 className="min-w-0 truncate font-display text-[15.5px] font-semibold tabular-nums text-[var(--fg)]">
            {formatAriaDate(selectedDate)}
          </h2>
          <button
            type="button"
            onClick={() => onQuickAdd(selectedDate)}
            aria-label="Add event for selected day"
            title="Add event for selected day"
            className="js-btn-ghost js-press inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring-edge)]"
          >
            <Plus className="h-3.5 w-3.5" strokeWidth={2} />
          </button>
        </div>

        <div key={selectedDate} style={DAY_GLIDE_STYLE} className="js-view-glide">
          {selectedDayEvents.length === 0 ? (
            <p className="py-6 text-center text-[13.5px] text-[var(--muted)]">
              Nothing scheduled.
            </p>
          ) : (
            <div className="mt-1 divide-y divide-[var(--line)]">
              {selectedDayEvents.map((ev) => {
                const swatch = resolveEventSwatch(ev.color);
                const isDone = ev.status === "done";
                const linked = ev.linkedResourceId ? resourceMap.get(ev.linkedResourceId) : undefined;
                const meta = [
                  ev.startTime ? `${ev.startTime}${ev.endTime ? ` – ${ev.endTime}` : ""}` : "All day",
                  ev.status === "provisional" ? "Provisional" : null,
                  ev.location || null,
                ].filter(Boolean);

                return (
                  <div
                    key={ev.id}
                    className="flex items-start gap-2 py-2.5 first:pt-2 last:pb-1"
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

                    <div className={`min-w-0 flex-1 border-l-2 pl-2.5 ${swatch.border}`}>
                      <button
                        type="button"
                        onClick={() => onSelectEvent(ev)}
                        className="min-h-[28px] w-full text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring-edge)] focus-visible:rounded-sm"
                      >
                        <div className="min-w-0">
                          <span
                            data-done={isDone ? "true" : "false"}
                            className={`js-strikethrough-line max-w-full truncate align-bottom text-[13.5px] font-medium transition-colors duration-200 ${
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

                      {linked && (
                        <button
                          type="button"
                          onClick={() => onOpenResource(linked.id)}
                          className="js-btn-ghost js-press mt-1 inline-flex min-h-[24px] max-w-full items-center gap-1 rounded-md px-1.5 text-[11.5px] font-medium text-[var(--muted)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring-edge)]"
                        >
                          <FileText className="h-3 w-3 shrink-0" strokeWidth={1.8} />
                          <span className="truncate">{linked.title}</span>
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      <div className="js-card overflow-hidden rounded-[16px] p-4">
        <div className="border-b border-[var(--hairline)] pb-3">
          <h2 className="font-display text-[15.5px] font-semibold text-[var(--fg)]">
            Upcoming
          </h2>
        </div>

        {upcomingEvents.length === 0 ? (
          <p className="py-6 text-center text-[13.5px] text-[var(--muted)]">
            No upcoming events.
          </p>
        ) : (
          <div className="mt-1 divide-y divide-[var(--line)]">
            {upcomingEvents.slice(0, 6).map((ev) => {
              const swatch = resolveEventSwatch(ev.color);
              const isCompleting = completingIds.has(ev.id);
              const linked = ev.linkedResourceId ? resourceMap.get(ev.linkedResourceId) : undefined;
              return (
                <div
                  key={ev.id}
                  className={`flex w-full items-center gap-2 py-2.5 transition-opacity duration-200 first:pt-2 last:pb-1 ${
                    isCompleting ? "opacity-45" : "opacity-100"
                  }`}
                >
                  <button
                    type="button"
                    aria-label={`Mark "${compactEventTitle(ev.title)}" done`}
                    onClick={() => handleCompleteUpcoming(ev.id)}
                    className="js-press flex h-7 w-7 shrink-0 items-center justify-center rounded-full focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring-edge)]"
                  >
                    <span
                      className={`flex h-[18px] w-[18px] items-center justify-center rounded-full border transition-colors duration-200 ${
                        isCompleting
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
                    className={`flex min-h-[28px] min-w-0 flex-1 items-center justify-between gap-2.5 border-l-2 pl-2.5 text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring-edge)] focus-visible:rounded-sm ${swatch.border}`}
                  >
                    <span className="min-w-0 truncate">
                      <span
                        data-done={isCompleting ? "true" : "false"}
                        className="js-strikethrough-line max-w-full truncate align-bottom text-[13px] font-medium text-[var(--fg)]"
                      >
                        {compactEventTitle(ev.title)}
                      </span>
                    </span>
                    <span className="shrink-0 text-[11.5px] font-medium tabular-nums text-[var(--muted)]">
                      {relativeDateLabel(ev, today)}
                    </span>
                  </button>

                  {linked && (
                    <button
                      type="button"
                      aria-label={`Open ${linked.title}`}
                      title={linked.title}
                      onClick={() => onOpenResource(linked.id)}
                      className="js-btn-ghost js-press flex h-7 w-7 shrink-0 items-center justify-center rounded-full focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring-edge)]"
                    >
                      <FileText className="h-3.5 w-3.5" strokeWidth={1.8} />
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}
