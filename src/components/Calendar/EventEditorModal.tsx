import { useCallback, useId, useLayoutEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { Trash2, X } from "lucide-react";
import { CATEGORY_COLOR_MAP } from "../../lib/categoryColors";
import { EASE_OUT } from "../../lib/motion";
import { getEventResourceIds, withEventResourceIds } from "../../store/workspaceLinks";
import type { CalendarCategory, CalendarColor, CalendarEvent, CalendarEventStatus } from "../../types/calendar";
import type { ResourceItem } from "../../types/resources";
import { AnimatedBanner } from "../shared/AnimatedBanner";
import { AppSelect } from "../shared/AppSelect";
import { CollapsibleRegion } from "../shared/CollapsibleRegion";
import { DatePickerPopover } from "../shared/DatePickerPopover";
import { ModalShell } from "../shared/ModalShell";
import { EventColorSwatches } from "./EventColorSwatches";
import { EventResourcePicker } from "./EventResourcePicker";
import {
  CATEGORY_OPTIONS, STATUS_OPTIONS, buildTimeOptions, bumpEndTimeByOneHour,
  makeEventId, useEscapeCancel, validateEventForm,
} from "./eventEditorHelpers";

export interface EventEditorModalProps {
  open: boolean;
  mode?: "create" | "edit";
  initialEvent: CalendarEvent | null;
  defaultDate: string;
  defaultStartTime?: string;
  defaultEndTime?: string;
  resources: ResourceItem[];
  weekStartsOn?: 0 | 1;
  onSave: (ev: CalendarEvent) => boolean | void;
  onDelete?: (ev: CalendarEvent) => boolean | void;
  onClose: () => void;
}

const LABEL_CLS = "mb-1 block text-[12px] font-medium text-[var(--muted)]";
const RING_CLS = "focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring-edge)]";

export function EventEditorModal({
  open, mode, initialEvent, defaultDate, defaultStartTime, defaultEndTime,
  resources, weekStartsOn = 1, onSave, onDelete, onClose,
}: EventEditorModalProps) {
  const formId = useId();
  const reduced = useReducedMotion();
  const titleRef = useRef<HTMLInputElement | null>(null);
  const initKeyRef = useRef<string | null>(null);
  const colorTouchedRef = useRef(false);
  const isExisting = mode ? mode === "edit" : Boolean(initialEvent?.id);

  const [title, setTitle] = useState("");
  const [date, setDate] = useState(defaultDate);
  const [endDate, setEndDate] = useState("");
  const [allDay, setAllDay] = useState(true);
  const [startTime, setStartTime] = useState("09:00");
  const [endTime, setEndTime] = useState("10:00");
  const [category, setCategory] = useState<CalendarCategory>("deadline");
  const [color, setColor] = useState<CalendarColor>(CATEGORY_COLOR_MAP.deadline);
  const [status, setStatus] = useState<CalendarEventStatus>("confirmed");
  const [location, setLocation] = useState("");
  const [linkedResourceIds, setLinkedResourceIds] = useState<string[]>([]);
  const [notes, setNotes] = useState("");
  const [formError, setFormError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const cancelDelete = useCallback(() => setConfirmDelete(false), []);
  useEscapeCancel(open && confirmDelete, cancelDelete);

  useLayoutEffect(() => {
    if (!open) { initKeyRef.current = null; setConfirmDelete(false); return; }
    const key = `${mode ?? ""}:${initialEvent?.id ?? "new"}:${initialEvent?.title ?? ""}:${defaultDate}:${defaultStartTime ?? ""}:${defaultEndTime ?? ""}`;
    if (initKeyRef.current === key) return;
    initKeyRef.current = key;
    const initCategory: CalendarCategory = initialEvent?.category ?? "deadline";
    const initStart = initialEvent?.startTime ?? defaultStartTime ?? "";
    const initEnd = initialEvent?.endTime ?? defaultEndTime ?? "";
    colorTouchedRef.current = Boolean(initialEvent?.color);
    setTitle(initialEvent?.title ?? "");
    setDate(initialEvent?.date ?? defaultDate);
    setEndDate(initialEvent?.endDate ?? "");
    setAllDay(!(initStart || initEnd));
    setStartTime(initStart || "09:00");
    setEndTime(initEnd || "10:00");
    setCategory(initCategory);
    setColor(initialEvent?.color ?? CATEGORY_COLOR_MAP[initCategory]);
    setStatus(initialEvent?.status ?? "confirmed");
    setLocation(initialEvent?.location ?? "");
    setLinkedResourceIds(initialEvent ? getEventResourceIds(initialEvent) : []);
    setNotes(initialEvent?.notes ?? "");
    setFormError(null);
    setConfirmDelete(false);
  }, [open, mode, initialEvent, defaultDate, defaultStartTime, defaultEndTime]);

  const timeOptions = useMemo(
    () => buildTimeOptions([initialEvent?.startTime, initialEvent?.endTime, defaultStartTime, defaultEndTime, startTime, endTime]),
    [initialEvent?.startTime, initialEvent?.endTime, defaultStartTime, defaultEndTime, startTime, endTime],
  );

  const clearError = () => { if (formError) setFormError(null); };
  const handleCategoryChange = (next: CalendarCategory) => {
    setCategory(next);
    if (!colorTouchedRef.current) setColor(CATEGORY_COLOR_MAP[next]);
    clearError();
  };
  const handleStartTimeChange = (nextStart: string) => {
    setStartTime(nextStart);
    if (endTime <= nextStart) setEndTime(bumpEndTimeByOneHour(nextStart));
    clearError();
  };

  const handleSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const err = validateEventForm({ title, date, endDate, allDay, startTime, endTime });
    if (err) { setFormError(err); return; }
    setFormError(null);
    const saved = withEventResourceIds(
      {
        id: initialEvent?.id || makeEventId(),
        title: title.trim(),
        date,
        endDate: endDate || undefined,
        startTime: allDay ? undefined : startTime,
        endTime: allDay ? undefined : endTime,
        location: location.trim() || undefined,
        category, color, status,
        notes: notes.trim() || undefined,
        sourceMailId: initialEvent?.sourceMailId,
      },
      linkedResourceIds,
    );
    if (onSave(saved) !== false) onClose();
  };

  const swapTransition = reduced ? { duration: 0.1 } : { duration: 0.15, ease: EASE_OUT };
  const swapInitial = reduced ? { opacity: 0 } : { opacity: 0, y: 3 };
  const swapExit = reduced ? { opacity: 0 } : { opacity: 0, y: -3 };

  const footer = (
    <div className="flex w-full flex-wrap items-center justify-between gap-2">
      {isExisting && initialEvent && onDelete ? (
        <div className="grid items-center">
          <AnimatePresence initial={false}>
            {!confirmDelete ? (
              <motion.div
                key="editor-delete-idle" initial={swapInitial} animate={{ opacity: 1, y: 0 }} exit={swapExit}
                transition={swapTransition} className="[grid-area:1/1] flex items-center"
              >
                <button
                  type="button" onClick={() => setConfirmDelete(true)}
                  className={`js-press inline-flex min-h-[34px] items-center gap-1.5 rounded-full px-3 text-[13px] font-medium text-[var(--danger)] transition-colors hover:bg-[var(--danger-tint)] ${RING_CLS}`}
                >
                  <Trash2 className="h-3.5 w-3.5" strokeWidth={1.8} />
                  <span>Delete</span>
                </button>
              </motion.div>
            ) : (
              <motion.div
                key="editor-delete-confirm" initial={swapInitial} animate={{ opacity: 1, y: 0 }} exit={swapExit}
                transition={swapTransition} className="[grid-area:1/1] flex items-center gap-1.5"
              >
                <button
                  type="button" onClick={() => { setConfirmDelete(false); if (onDelete(initialEvent) !== false) onClose(); }}
                  className={`js-press inline-flex min-h-[34px] items-center rounded-full bg-[var(--danger-btn)] px-3 text-[13px] font-medium text-[var(--danger-fg)] transition-colors hover:bg-[var(--danger-btn-hover)] ${RING_CLS}`}
                >
                  Confirm delete
                </button>
                <button
                  type="button" onClick={cancelDelete}
                  className={`js-btn-ghost js-press inline-flex min-h-[34px] items-center rounded-full px-2.5 text-[13px] font-medium text-[var(--muted)] ${RING_CLS}`}
                >
                  Cancel
                </button>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      ) : <span />}
      <div className="flex items-center gap-2">
        <button type="button" onClick={onClose} className={`js-btn-subtle js-press min-h-[34px] rounded-full px-4 text-[13px] font-medium ${RING_CLS}`}>
          Cancel
        </button>
        <button type="submit" form={formId} disabled={!title.trim()} className={`js-btn-ink js-press min-h-[34px] rounded-full px-4 text-[13px] font-medium disabled:opacity-45 ${RING_CLS}`}>
          {isExisting ? "Save" : "Create"}
        </button>
      </div>
    </div>
  );

  return (
    <ModalShell open={open} title={isExisting ? "Edit event" : "New event"} onClose={onClose} footer={footer} initialFocusRef={titleRef} maxWidthClassName="max-w-[500px]">
      <form id={formId} onSubmit={handleSubmit} noValidate className="space-y-3.5">
        <AnimatedBanner show={Boolean(formError)} bannerKey="ev-form-err" role="alert" className="rounded-xl border border-[var(--danger)] bg-[var(--danger-tint)] px-3 py-2 text-[12.5px] font-medium text-[var(--danger)]">
          {formError ?? ""}
        </AnimatedBanner>

        <div>
          <label htmlFor="folio-ev-title" className={LABEL_CLS}>Title</label>
          <input
            id="folio-ev-title" ref={titleRef} type="text" aria-required="true" value={title}
            onChange={(e) => { setTitle(e.target.value); clearError(); }} placeholder="Lab submission, exam review…"
            className="js-field min-h-[36px] w-full rounded-xl px-3.5 py-2 text-[14px] text-[var(--fg)] placeholder:text-[var(--muted)] focus:outline-none"
          />
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <span className={LABEL_CLS}>Start date</span>
            <DatePickerPopover value={date} onChange={(next) => { setDate(next); clearError(); }} weekStartsOn={weekStartsOn} ariaLabel="Start date" />
          </div>
          <div>
            <span className={LABEL_CLS}>End date</span>
            <div className="flex items-center gap-1.5">
              <DatePickerPopover
                value={endDate} onChange={(next) => { setEndDate(next); clearError(); }} weekStartsOn={weekStartsOn}
                placeholder="Optional" ariaLabel="End date" align="right" className="min-w-0 flex-1"
              />
              {endDate && (
                <button type="button" aria-label="Clear end date" onClick={() => { setEndDate(""); clearError(); }} className={`js-btn-ghost js-press flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${RING_CLS}`}>
                  <X className="h-3.5 w-3.5" strokeWidth={1.8} />
                </button>
              )}
            </div>
          </div>
        </div>

        <div>
          <button
            type="button" role="switch" aria-checked={allDay}
            onClick={() => { setAllDay((v) => !v); clearError(); }}
            className={`js-row-interactive -mx-2 flex min-h-[38px] w-[calc(100%+1rem)] items-center justify-between rounded-[10px] px-2 py-1.5 text-left text-[13.5px] font-medium text-[var(--fg)] ${RING_CLS}`}
          >
            <span>All day</span>
            <span className={`inline-flex h-5 w-9 shrink-0 items-center rounded-full p-0.5 transition-colors duration-[220ms] ease-[var(--ease-out)] motion-reduce:transition-none ${allDay ? "bg-[var(--accent)]" : "bg-[var(--toggle-track-off)] ring-1 ring-inset ring-[var(--line-strong)]/40"}`}>
              <span className={`h-4 w-4 rounded-full shadow-sm transition-transform duration-[220ms] ease-[var(--ease-out)] motion-reduce:transition-none ${allDay ? "translate-x-4 bg-[var(--toggle-thumb-on)]" : "translate-x-0 bg-[var(--toggle-thumb-off)]"}`} />
            </span>
          </button>

          <CollapsibleRegion open={!allDay}>
            <div className="grid grid-cols-2 gap-3 pt-3">
              <div>
                <span className={LABEL_CLS}>Start time</span>
                <AppSelect value={startTime} onChange={handleStartTimeChange} options={timeOptions} searchable={false} ariaLabel="Start time" triggerClassName="tabular-nums" />
              </div>
              <div>
                <span className={LABEL_CLS}>End time</span>
                <AppSelect value={endTime} onChange={(next) => { setEndTime(next); clearError(); }} options={timeOptions} searchable={false} align="right" ariaLabel="End time" triggerClassName="tabular-nums" />
              </div>
            </div>
          </CollapsibleRegion>
        </div>

        <EventColorSwatches value={color} onChange={(next) => { colorTouchedRef.current = true; setColor(next); clearError(); }} />

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <span className={LABEL_CLS}>Category</span>
            <AppSelect<CalendarCategory> value={category} onChange={handleCategoryChange} options={CATEGORY_OPTIONS} searchable={false} ariaLabel="Category" />
          </div>
          <div>
            <span className={LABEL_CLS}>Status</span>
            <AppSelect<CalendarEventStatus> value={status} onChange={setStatus} options={STATUS_OPTIONS} searchable={false} align="right" ariaLabel="Status" />
          </div>
        </div>

        <div>
          <label htmlFor="folio-ev-location" className={LABEL_CLS}>Location</label>
          <input
            id="folio-ev-location" type="text" value={location}
            onChange={(e) => { setLocation(e.target.value); clearError(); }} placeholder="Room 204, library…"
            className="js-field min-h-[36px] w-full rounded-xl px-3 py-2 text-[13.5px] text-[var(--fg)] placeholder:text-[var(--muted)] focus:outline-none"
          />
        </div>

        <EventResourcePicker resources={resources} selectedIds={linkedResourceIds} onChange={setLinkedResourceIds} />

        <div>
          <label htmlFor="folio-ev-notes" className={LABEL_CLS}>Notes</label>
          <textarea
            id="folio-ev-notes" rows={2} value={notes}
            onChange={(e) => { setNotes(e.target.value); clearError(); }} placeholder="Details, checklist, links…"
            className="js-field w-full resize-none rounded-xl px-3 py-2 text-[13.5px] text-[var(--fg)] placeholder:text-[var(--muted)] focus:outline-none"
          />
        </div>
      </form>
    </ModalShell>
  );
}
