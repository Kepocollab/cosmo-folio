import { useId, useLayoutEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { Trash2, X } from "lucide-react";
import type {
  CalendarCategory,
  CalendarColor,
  CalendarEvent,
  CalendarEventStatus,
} from "../../types/calendar";
import type { ResourceItem } from "../../types/resources";
import { AnimatedBanner } from "../shared/AnimatedBanner";
import { AppSelect, type AppSelectOption } from "../shared/AppSelect";
import { CollapsibleRegion } from "../shared/CollapsibleRegion";
import { DatePickerPopover } from "../shared/DatePickerPopover";
import { ModalShell } from "../shared/ModalShell";
import { CATEGORY_LABELS, COLOR_OPTIONS } from "./calendarUtils";

export interface EventEditorModalProps {
  open: boolean;
  mode?: "create" | "edit";
  initialEvent: CalendarEvent | null;
  defaultDate: string;
  defaultStartTime?: string;
  defaultEndTime?: string;
  resources: ResourceItem[];
  weekStartsOn?: 0 | 1;
  onSave: (ev: CalendarEvent) => void;
  onDelete?: (ev: CalendarEvent) => void;
  onClose: () => void;
}

const BASE_TIMES: ReadonlyArray<string> = Array.from({ length: 36 }, (_, idx) => {
  const totalMins = 6 * 60 + idx * 30;
  const hh = String(Math.floor(totalMins / 60)).padStart(2, "0");
  const mm = String(totalMins % 60).padStart(2, "0");
  return `${hh}:${mm}`;
});

const STATUS_OPTIONS: ReadonlyArray<AppSelectOption<CalendarEventStatus>> = [
  { value: "confirmed", label: "Confirmed" },
  { value: "provisional", label: "Provisional" },
  { value: "done", label: "Done" },
];

const CATEGORY_OPTIONS: ReadonlyArray<AppSelectOption<CalendarCategory>> = (
  Object.keys(CATEGORY_LABELS) as CalendarCategory[]
).map((key) => ({ value: key, label: CATEGORY_LABELS[key] }));

function buildTimeOptions(extra: Array<string | undefined>): ReadonlyArray<AppSelectOption<string>> {
  const set = new Set<string>(BASE_TIMES);
  for (const t of extra) {
    if (t && /^\d{2}:\d{2}$/.test(t)) set.add(t);
  }
  return Array.from(set)
    .sort((a, b) => a.localeCompare(b))
    .map((t) => ({ value: t, label: t }));
}

function makeEventId(): string {
  return typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
    ? `ev-${crypto.randomUUID().slice(0, 8)}`
    : `ev-${Date.now()}`;
}

export function EventEditorModal({
  open, mode, initialEvent, defaultDate, defaultStartTime, defaultEndTime,
  resources, weekStartsOn = 1, onSave, onDelete, onClose,
}: EventEditorModalProps) {
  const formId = useId();
  const titleRef = useRef<HTMLInputElement | null>(null);
  const initKeyRef = useRef<string | null>(null);
  const isExisting = mode ? mode === "edit" : Boolean(initialEvent?.id);

  const [title, setTitle] = useState("");
  const [date, setDate] = useState(defaultDate);
  const [endDate, setEndDate] = useState("");
  const [allDay, setAllDay] = useState(true);
  const [startTime, setStartTime] = useState("09:00");
  const [endTime, setEndTime] = useState("10:00");
  const [category, setCategory] = useState<CalendarCategory>("deadline");
  const [color, setColor] = useState<CalendarColor>("blue");
  const [status, setStatus] = useState<CalendarEventStatus>("confirmed");
  const [location, setLocation] = useState("");
  const [linkedResourceId, setLinkedResourceId] = useState("");
  const [notes, setNotes] = useState("");
  const [formError, setFormError] = useState<string | null>(null);

  useLayoutEffect(() => {
    if (!open) { initKeyRef.current = null; return; }
    const key = `${mode ?? ""}:${initialEvent?.id ?? "new"}:${defaultDate}:${defaultStartTime ?? ""}:${defaultEndTime ?? ""}`;
    if (initKeyRef.current === key) return;
    initKeyRef.current = key;
    const initStart = initialEvent?.startTime ?? defaultStartTime ?? "";
    const initEnd = initialEvent?.endTime ?? defaultEndTime ?? "";
    setTitle(initialEvent?.title ?? "");
    setDate(initialEvent?.date ?? defaultDate);
    setEndDate(initialEvent?.endDate ?? "");
    setAllDay(!(initStart || initEnd));
    setStartTime(initStart || "09:00");
    setEndTime(initEnd || "10:00");
    setCategory(initialEvent?.category ?? "deadline");
    setColor(initialEvent?.color ?? "blue");
    setStatus(initialEvent?.status ?? "confirmed");
    setLocation(initialEvent?.location ?? "");
    setLinkedResourceId(initialEvent?.linkedResourceId ?? "");
    setNotes(initialEvent?.notes ?? "");
    setFormError(null);
  }, [open, mode, initialEvent, defaultDate, defaultStartTime, defaultEndTime]);

  const timeOptions = useMemo(
    () => buildTimeOptions([initialEvent?.startTime, initialEvent?.endTime, defaultStartTime, defaultEndTime]),
    [initialEvent?.startTime, initialEvent?.endTime, defaultStartTime, defaultEndTime],
  );
  const resourceOptions = useMemo<ReadonlyArray<AppSelectOption<string>>>(
    () => [{ value: "", label: "None" }, ...resources.map((r) => ({ value: r.id, label: r.title }))],
    [resources],
  );

  const handleSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const trimmed = title.trim();
    if (!trimmed) { setFormError("Enter a title."); return; }
    if (!date) { setFormError("Choose a start date."); return; }
    if (endDate && endDate < date) { setFormError("End date must be on or after the start date."); return; }
    if (!allDay && (!endDate || endDate === date) && endTime <= startTime) {
      setFormError("End time must be after start time.");
      return;
    }
    setFormError(null);
    onSave({
      id: initialEvent?.id || makeEventId(),
      title: trimmed,
      date,
      endDate: endDate || undefined,
      startTime: allDay ? undefined : startTime,
      endTime: allDay ? undefined : endTime,
      location: location.trim() || undefined,
      category, color, status,
      notes: notes.trim() || undefined,
      linkedResourceId: linkedResourceId || undefined,
      sourceMailId: initialEvent?.sourceMailId,
    });
    onClose();
  };

  const labelCls = "mb-1 block text-[12px] font-medium text-[var(--muted)]";
  const ringCls = "focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring-edge)]";

  const footer = (
    <div className="flex w-full items-center justify-between gap-2">
      {isExisting && initialEvent && onDelete ? (
        <button
          type="button"
          onClick={() => { onDelete(initialEvent); onClose(); }}
          className={`js-press inline-flex min-h-[34px] items-center gap-1.5 rounded-full px-3 text-[13px] font-medium text-[var(--danger)] transition-colors hover:bg-[var(--danger-tint)] ${ringCls}`}
        >
          <Trash2 className="h-3.5 w-3.5" strokeWidth={1.8} />
          <span>Delete</span>
        </button>
      ) : (
        <span />
      )}
      <div className="flex items-center gap-2">
        <button type="button" onClick={onClose} className={`js-btn-subtle js-press min-h-[34px] rounded-full px-4 text-[13px] font-medium ${ringCls}`}>
          Cancel
        </button>
        <button type="submit" form={formId} disabled={!title.trim()} className={`js-btn-ink js-press min-h-[34px] rounded-full px-4 text-[13px] font-medium disabled:opacity-45 ${ringCls}`}>
          {isExisting ? "Save" : "Create"}
        </button>
      </div>
    </div>
  );

  return (
    <ModalShell open={open} title={isExisting ? "Edit event" : "New event"} onClose={onClose} footer={footer} initialFocusRef={titleRef} maxWidthClassName="max-w-[500px]">
      <form id={formId} onSubmit={handleSubmit} className="space-y-3.5">
        <div>
          <label htmlFor="folio-ev-title" className={labelCls}>Title</label>
          <input
            id="folio-ev-title" ref={titleRef} type="text" required value={title}
            onChange={(e) => setTitle(e.target.value)} placeholder="Lab submission, exam review…"
            className="js-field min-h-[36px] w-full rounded-xl px-3.5 py-2 text-[14px] text-[var(--fg)] placeholder:text-[var(--muted)] focus:outline-none"
          />
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <span className={labelCls}>Start date</span>
            <DatePickerPopover value={date} onChange={setDate} weekStartsOn={weekStartsOn} ariaLabel="Start date" />
          </div>
          <div>
            <span className={labelCls}>End date</span>
            <div className="flex items-center gap-1.5">
              <DatePickerPopover
                value={endDate} onChange={setEndDate} weekStartsOn={weekStartsOn}
                placeholder="Optional" ariaLabel="End date" align="right" className="min-w-0 flex-1"
              />
              {endDate && (
                <button type="button" aria-label="Clear end date" onClick={() => setEndDate("")} className={`js-btn-ghost js-press flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${ringCls}`}>
                  <X className="h-3.5 w-3.5" strokeWidth={1.8} />
                </button>
              )}
            </div>
          </div>
        </div>

        <div>
          <div className="flex items-center justify-between rounded-xl border border-[var(--line)] bg-[var(--surface-alt)]/50 px-3 py-1.5">
            <span className="text-[13px] font-medium text-[var(--fg)]">All day</span>
            <button
              type="button"
              role="switch"
              aria-checked={allDay}
              aria-label="All day"
              onClick={() => setAllDay((v) => !v)}
              className={`inline-flex h-7 shrink-0 items-center rounded-full px-0.5 ${ringCls}`}
            >
              <span
                className={`inline-flex h-5 w-9 items-center rounded-full p-0.5 transition-colors duration-[220ms] ease-[var(--ease-out)] motion-reduce:transition-none ${
                  allDay
                    ? "bg-[var(--accent)]"
                    : "bg-[var(--toggle-track-off)] ring-1 ring-inset ring-[var(--line-strong)]/40"
                }`}
              >
                <span
                  className={`h-4 w-4 rounded-full shadow-sm transition-transform duration-[220ms] ease-[var(--ease-out)] motion-reduce:transition-none ${
                    allDay
                      ? "translate-x-4 bg-[var(--toggle-thumb-on)]"
                      : "translate-x-0 bg-[var(--toggle-thumb-off)]"
                  }`}
                />
              </span>
            </button>
          </div>

          <CollapsibleRegion open={!allDay}>
            <div className="grid grid-cols-2 gap-3 pt-3.5">
              <div>
                <span className={labelCls}>Start time</span>
                <AppSelect value={startTime} onChange={setStartTime} options={timeOptions} searchable={false} ariaLabel="Start time" triggerClassName="tabular-nums" />
              </div>
              <div>
                <span className={labelCls}>End time</span>
                <AppSelect value={endTime} onChange={setEndTime} options={timeOptions} searchable={false} align="right" ariaLabel="End time" triggerClassName="tabular-nums" />
              </div>
            </div>
          </CollapsibleRegion>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div>
            <span className={labelCls}>Category</span>
            <AppSelect<CalendarCategory> value={category} onChange={setCategory} options={CATEGORY_OPTIONS} searchable={false} ariaLabel="Category" />
          </div>
          <div>
            <span className={labelCls}>Color</span>
            <AppSelect<CalendarColor> value={color} onChange={setColor} options={COLOR_OPTIONS} searchable={false} ariaLabel="Color" />
          </div>
          <div>
            <span className={labelCls}>Status</span>
            <AppSelect<CalendarEventStatus> value={status} onChange={setStatus} options={STATUS_OPTIONS} searchable={false} align="right" ariaLabel="Status" />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label htmlFor="folio-ev-location" className={labelCls}>Location</label>
            <input
              id="folio-ev-location" type="text" value={location}
              onChange={(e) => setLocation(e.target.value)} placeholder="Room 204, library…"
              className="js-field min-h-[36px] w-full rounded-xl px-3 py-2 text-[13.5px] text-[var(--fg)] placeholder:text-[var(--muted)] focus:outline-none"
            />
          </div>
          <div>
            <span className={labelCls}>Linked resource</span>
            <AppSelect value={linkedResourceId} onChange={setLinkedResourceId} options={resourceOptions} align="right" ariaLabel="Linked resource" />
          </div>
        </div>

        <div>
          <label htmlFor="folio-ev-notes" className={labelCls}>Notes</label>
          <textarea
            id="folio-ev-notes" rows={2} value={notes}
            onChange={(e) => setNotes(e.target.value)} placeholder="Details, checklist, links…"
            className="js-field w-full resize-none rounded-xl px-3 py-2 text-[13.5px] text-[var(--fg)] placeholder:text-[var(--muted)] focus:outline-none"
          />
        </div>

        <AnimatedBanner show={Boolean(formError)} bannerKey="ev-form-err" role="alert" className="rounded-xl border border-[var(--danger)] bg-[var(--danger-tint)] px-3 py-2 text-[12.5px] text-[var(--danger)]">
          {formError ?? ""}
        </AnimatedBanner>
      </form>
    </ModalShell>
  );
}
