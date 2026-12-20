import {
  ArrowRight, Calendar, File, FileSpreadsheet, FileText, Image, Mail, Presentation,
} from "lucide-react";
import type { CalendarEvent, MailMessage, MainTab, ResourceItem, ResourceKind } from "../../types";

export type PaletteEntry =
  | { id: string; kind: "tab"; group: "Jump"; title: string; meta?: string; shortcut: string; tab: MainTab; score: number }
  | { id: string; kind: "resource"; group: "Resources"; title: string; meta: string; itemId: string; resourceKind: ResourceKind; score: number }
  | { id: string; kind: "event"; group: "Calendar"; title: string; meta: string; itemId: string; score: number }
  | { id: string; kind: "mail"; group: "Mail"; title: string; meta: string; itemId: string; score: number };

export const MAX_RESULTS = 12;

export const TAB_ACTIONS: ReadonlyArray<{ tab: MainTab; title: string; shortcut: string; keywords: string }> = [
  { tab: "resources", title: "Go to Resources", shortcut: "⌘1", keywords: "resources library notes docs pdf slides sheets images files" },
  { tab: "calendar", title: "Go to Calendar", shortcut: "⌘2", keywords: "calendar schedule events exams deadlines week month agenda" },
  { tab: "mail", title: "Go to Mail", shortcut: "⌘3", keywords: "mail inbox email messages threads replies attachments archive" },
];

const KIND_LABELS: Record<ResourceKind, string> = {
  note: "Note", pdf: "PDF", slides: "Slides", spreadsheet: "Sheet", image: "Image",
};

const toTabEntry = (a: (typeof TAB_ACTIONS)[number], score: number): PaletteEntry => ({
  id: `tab:${a.tab}`, kind: "tab", group: "Jump", title: a.title, shortcut: a.shortcut, tab: a.tab, score,
});

const toResourceEntry = (r: ResourceItem, score: number): PaletteEntry => ({
  id: `res:${r.id}`, kind: "resource", group: "Resources", title: r.title,
  meta: `${r.folder} · ${KIND_LABELS[r.kind]}`, itemId: r.id, resourceKind: r.kind, score,
});

const toEventEntry = (ev: CalendarEvent, score: number): PaletteEntry => ({
  id: `evt:${ev.id}`, kind: "event", group: "Calendar", title: ev.title,
  meta: [ev.date, ev.startTime, ev.location].filter(Boolean).join(" · "), itemId: ev.id, score,
});

const toMailEntry = (m: MailMessage, score: number): PaletteEntry => ({
  id: `mail:${m.id}`, kind: "mail", group: "Mail", title: m.subject,
  meta: [m.fromName, m.isUnread ? "Unread" : "", m.isArchived ? "Archived" : ""].filter(Boolean).join(" · "),
  itemId: m.id, score,
});

export function scoreMatch(query: string, primary: string, secondary: string): number {
  const p = primary.toLowerCase();
  if (p.startsWith(query)) return 4;
  if (p.includes(query)) return 3;
  if (secondary.toLowerCase().includes(query)) return 1;
  return 0;
}

export function buildPaletteResults(
  query: string,
  resources: ReadonlyArray<ResourceItem>,
  events: ReadonlyArray<CalendarEvent>,
  messages: ReadonlyArray<MailMessage>,
): PaletteEntry[] {
  const q = query.trim().toLowerCase();

  if (!q) {
    const activeMessages = messages.filter((m) => !m.isArchived);
    return [
      ...TAB_ACTIONS.map((a) => toTabEntry(a, 5)),
      ...resources.slice(0, 3).map((r) => toResourceEntry(r, 3)),
      ...events.slice(0, 3).map((ev) => toEventEntry(ev, 3)),
      ...activeMessages.slice(0, 3).map((m) => toMailEntry(m, 3)),
    ].slice(0, MAX_RESULTS);
  }

  const matches: PaletteEntry[] = [];
  for (const a of TAB_ACTIONS) {
    const s = scoreMatch(q, a.title, a.keywords);
    if (s > 0) matches.push(toTabEntry(a, s + 1));
  }
  for (const r of resources) {
    const s = scoreMatch(q, r.title, `${r.folder} ${KIND_LABELS[r.kind]} ${r.tags.join(" ")} ${r.excerpt} ${r.content}`);
    if (s > 0) matches.push(toResourceEntry(r, s));
  }
  for (const ev of events) {
    const s = scoreMatch(q, ev.title, `${ev.date} ${ev.location ?? ""} ${ev.category} ${ev.notes ?? ""}`);
    if (s > 0) matches.push(toEventEntry(ev, s));
  }
  for (const m of messages) {
    const attachmentNames = m.attachments.map((att) => att.filename).join(" ");
    const secondary = `${m.fromName} ${m.fromEmail} ${m.preview} ${m.labels.join(" ")} ${attachmentNames}${m.isArchived ? " archived" : ""}`;
    const s = scoreMatch(q, m.subject, secondary);
    if (s > 0) matches.push(toMailEntry(m, m.isArchived ? s - 0.25 : s));
  }
  matches.sort((a, b) => b.score - a.score);
  return matches.slice(0, MAX_RESULTS);
}

export function EntryIcon({ entry }: { entry: PaletteEntry }) {
  if (entry.kind === "tab") return <ArrowRight className="h-4 w-4 shrink-0" strokeWidth={1.75} />;
  if (entry.kind === "event") return <Calendar className="h-4 w-4 shrink-0" strokeWidth={1.75} />;
  if (entry.kind === "mail") return <Mail className="h-4 w-4 shrink-0" strokeWidth={1.75} />;
  switch (entry.resourceKind) {
    case "note": return <FileText className="h-4 w-4 shrink-0" strokeWidth={1.75} />;
    case "slides": return <Presentation className="h-4 w-4 shrink-0" strokeWidth={1.75} />;
    case "spreadsheet": return <FileSpreadsheet className="h-4 w-4 shrink-0" strokeWidth={1.75} />;
    case "image": return <Image className="h-4 w-4 shrink-0" strokeWidth={1.75} />;
    case "pdf": return <File className="h-4 w-4 shrink-0" strokeWidth={1.75} />;
  }
}

export interface PaletteResultRowProps {
  entry: PaletteEntry;
  idx: number;
  id: string;
  isActive: boolean;
  rowRef: (el: HTMLButtonElement | null) => void;
  onActivate: () => void;
  onSelect: () => void;
}

export function PaletteResultRow({
  entry, idx, id, isActive, rowRef, onActivate, onSelect,
}: PaletteResultRowProps) {
  return (
    <button
      ref={rowRef}
      id={id}
      type="button"
      role="option"
      tabIndex={-1}
      aria-selected={isActive}
      data-palette-idx={idx}
      onMouseEnter={onActivate}
      onClick={onSelect}
      className="js-press relative z-10 flex w-full items-center gap-3 rounded-[10px] bg-transparent px-3 py-2 text-left text-[var(--fg)] transition-colors duration-150"
    >
      <span className={isActive ? "text-[var(--fg)]" : "text-[var(--muted)]"}>
        <EntryIcon entry={entry} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[13.5px] font-medium leading-snug text-[var(--fg)]">
          {entry.title}
        </span>
        {entry.meta && (
          <span className="block truncate text-[12px] leading-snug tabular-nums text-[var(--muted)]">
            {entry.meta}
          </span>
        )}
      </span>
      {entry.kind === "tab" ? (
        <kbd className="js-kbd shrink-0">{entry.shortcut}</kbd>
      ) : (
        <span className="shrink-0 text-[11.5px] font-medium text-[var(--muted)]">{entry.group}</span>
      )}
    </button>
  );
}
