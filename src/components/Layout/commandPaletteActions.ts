import { CATEGORY_COLOR_MAP } from "../../lib/categoryColors";
import { formatShortDate, shiftIsoDate, todayIso } from "../../lib/isoDate";
import { parseQuickEventInput } from "../../store/mailSentenceParser";
import type {
  CalendarEvent, MailMessage, MailSuggestedEvent, MainTab, ResourceItem, ResourceKind, ThemeMode,
} from "../../types";

export type PaletteActionId =
  | "fetch-mail-ai" | "toggle-ai-dock" | "toggle-sidebar"
  | "new-note" | "new-event" | "compose-mail" | "import-mail"
  | "toggle-theme" | "go-today" | "export-ics" | "export-backup";

export type PaletteEntry =
  | { id: string; kind: "quick-event"; group: "Quick add"; title: string; meta: string; event: CalendarEvent; score: number }
  | { id: string; kind: "action"; group: "Actions"; actionId: PaletteActionId; title: string; meta?: string; shortcut?: string; score: number }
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

interface ActionDescriptor {
  actionId: PaletteActionId;
  title: string;
  meta?: string;
  shortcut?: string;
  keywords: string;
}

function getContextualActions(theme: ThemeMode): ActionDescriptor[] {
  return [
    { actionId: "fetch-mail-ai", title: "Fetch all mail & PDFs (AI Digest)", meta: "Scan inboxes, file PDFs & extract deadlines", shortcut: "⌘⇧M", keywords: "ai fetch sync mail pdf pdfs extract digest inbox courses attachments" },
    { actionId: "toggle-ai-dock", title: "Toggle Folio AI floating bar / dock", meta: "Show or retract AI assistant", shortcut: "⌘J", keywords: "ai assistant dock floating bar chat panel prompt" },
    { actionId: "toggle-sidebar", title: "Toggle workspace sidebar", meta: "Folders, favorites & inboxes drawer", shortcut: "⌘⇧B", keywords: "sidebar drawer folders navigation pin workspace" },
    { actionId: "new-note", title: "New note", meta: "Create a resource", keywords: "new create add note resource doc markdown draft write" },
    { actionId: "new-event", title: "New event", meta: "Schedule on calendar", keywords: "new create add event calendar meeting exam deadline schedule" },
    { actionId: "compose-mail", title: "Compose mail", meta: "Write a new message", keywords: "new compose write send mail email message draft" },
    { actionId: "import-mail", title: "Import email (.eml / paste)", meta: "Add external thread to inbox", keywords: "import mail email eml paste thread message" },
    { actionId: "toggle-theme", title: theme === "dark" ? "Toggle Light/Dark (switch to Light)" : "Toggle Light/Dark (switch to Dark)", meta: `Current theme: ${theme === "dark" ? "Dark" : "Light"}`, keywords: "toggle switch light dark theme appearance mode color" },
    { actionId: "go-today", title: "Go to Today", meta: "Jump calendar to today", keywords: "go jump today now date calendar current week month" },
    { actionId: "export-ics", title: "Export .ics", meta: "Download calendar events", keywords: "export download ics ical calendar events backup" },
    { actionId: "export-backup", title: "Export JSON backup", meta: "Save full workspace snapshot", keywords: "export download json backup workspace archive save snapshot" },
  ];
}

const toActionEntry = (a: ActionDescriptor, score: number): PaletteEntry => ({
  id: `act:${a.actionId}`, kind: "action", group: "Actions", actionId: a.actionId,
  title: a.title, meta: a.meta, shortcut: a.shortcut, score,
});

const toTabEntry = (a: (typeof TAB_ACTIONS)[number], score: number): PaletteEntry => ({
  id: `tab:${a.tab}`, kind: "tab", group: "Jump", title: a.title, shortcut: a.shortcut, tab: a.tab, score,
});

const toResourceEntry = (r: ResourceItem, score: number): PaletteEntry => ({
  id: `res:${r.id}`, kind: "resource", group: "Resources", title: r.title,
  meta: `${r.folder} · ${KIND_LABELS[r.kind]}`, itemId: r.id, resourceKind: r.kind, score,
});

const toEventEntry = (ev: CalendarEvent, score: number): PaletteEntry => ({
  id: `evt:${ev.id}`, kind: "event", group: "Calendar", title: ev.title,
  meta: [formatShortDate(ev.date), ev.startTime, ev.location].filter(Boolean).join(" · "), itemId: ev.id, score,
});

const toMailEntry = (m: MailMessage, score: number): PaletteEntry => ({
  id: `mail:${m.id}`, kind: "mail", group: "Mail", title: m.subject,
  meta: [m.fromName, m.isUnread ? "Unread" : "", m.isArchived ? "Archived" : ""].filter(Boolean).join(" · "),
  itemId: m.id, score,
});

function toQuickEventEntry(parsed: MailSuggestedEvent, score: number): PaletteEntry {
  const shortDate = formatShortDate(parsed.date);
  const timePart = parsed.startTime ? ` ${parsed.startTime}` : "";
  const endDate =
    parsed.startTime && parsed.endTime && parsed.endTime < parsed.startTime
      ? (shiftIsoDate(parsed.date, 1) ?? undefined)
      : undefined;
  const event: CalendarEvent = {
    id: `evt-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    title: parsed.title, date: parsed.date, endDate, startTime: parsed.startTime, endTime: parsed.endTime,
    location: parsed.location, category: parsed.category, color: CATEGORY_COLOR_MAP[parsed.category], status: "confirmed",
  };
  return {
    id: `quick:${parsed.date}:${parsed.startTime ?? ""}:${parsed.title}`,
    kind: "quick-event", group: "Quick add",
    title: `Create event: ${parsed.title} · ${shortDate}${timePart}`,
    meta: [parsed.location, parsed.category].filter(Boolean).join(" · ") || "Add to Calendar",
    event, score,
  };
}

export function scoreTokenMatch(tokens: ReadonlyArray<string>, primary: string, secondary: string): number {
  if (tokens.length === 0) return 0;
  const p = primary.toLowerCase();
  const s = secondary.toLowerCase();
  let total = 0;
  for (const tok of tokens) {
    if (p.startsWith(tok)) total += 4;
    else if (p.includes(tok)) total += 3;
    else if (s.includes(tok)) total += 1;
    else return 0;
  }
  return total / tokens.length;
}

export function buildPaletteResults(
  query: string,
  resources: ReadonlyArray<ResourceItem>,
  events: ReadonlyArray<CalendarEvent>,
  messages: ReadonlyArray<MailMessage>,
  theme: ThemeMode = "light",
): PaletteEntry[] {
  const trimmed = query.trim();
  const tokens = trimmed.toLowerCase().split(/\s+/).filter(Boolean);
  const actions = getContextualActions(theme);

  if (tokens.length === 0) {
    const activeMessages = messages.filter((m) => !m.isArchived);
    return [
      ...TAB_ACTIONS.map((a) => toTabEntry(a, 5)),
      ...resources.slice(0, 2).map((r) => toResourceEntry(r, 3)),
      ...events.slice(0, 2).map((ev) => toEventEntry(ev, 3)),
      ...activeMessages.slice(0, 2).map((m) => toMailEntry(m, 3)),
      ...actions.map((a) => toActionEntry(a, 2)),
    ];
  }

  const matches: PaletteEntry[] = [];
  for (const a of actions) {
    const s = scoreTokenMatch(tokens, a.title, `${a.meta ?? ""} ${a.keywords}`);
    if (s > 0) matches.push(toActionEntry(a, s + 1.5));
  }
  for (const a of TAB_ACTIONS) {
    const s = scoreTokenMatch(tokens, a.title, a.keywords);
    if (s > 0) matches.push(toTabEntry(a, s + 1));
  }
  for (const r of resources) {
    const s = scoreTokenMatch(tokens, r.title, `${r.folder} ${KIND_LABELS[r.kind]} ${r.tags.join(" ")} ${r.excerpt} ${r.content}`);
    if (s > 0) matches.push(toResourceEntry(r, s));
  }
  for (const ev of events) {
    const s = scoreTokenMatch(tokens, ev.title, `${ev.date} ${formatShortDate(ev.date)} ${ev.startTime ?? ""} ${ev.location ?? ""} ${ev.category} ${ev.notes ?? ""}`);
    if (s > 0) matches.push(toEventEntry(ev, s));
  }
  for (const m of messages) {
    const attachmentNames = m.attachments.map((att) => att.filename).join(" ");
    const threadText = m.thread.map((rep) => `${rep.fromName} ${rep.body}`).join(" ");
    const secondary = `${m.fromName} ${m.fromEmail} ${m.toEmail} ${m.preview} ${m.body} ${threadText} ${m.labels.join(" ")} ${attachmentNames}${m.isArchived ? " archived" : ""}`;
    const s = scoreTokenMatch(tokens, m.subject, secondary);
    if (s > 0) matches.push(toMailEntry(m, m.isArchived ? s - 0.25 : s));
  }
  if (!/^go\s+(?:to\s+)?(?:today|resources|calendar|mail)\b/i.test(trimmed)) {
    const parsed = parseQuickEventInput(trimmed, todayIso());
    if (parsed) {
      const isCreateCommand = /^(?:add|new|create|schedule|book|meet)\s+/i.test(trimmed);
      const hasExplicitDate = /\b(?:today|tonight|tomorrow|next\s+week|this\s+weekend|monday|tuesday|wednesday|thursday|friday|saturday|sunday|mon|tue|tues|wed|thu|thur|thurs|fri|sat|sun|jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec|\d{4}-\d{2}-\d{2}|\d{1,2}\/\d{1,2}|in\s+\d+\s+days?)\b/i.test(trimmed);
      const isDanglingMatch = !isCreateCommand && !parsed.startTime && matches.length > 0 && parsed.title.trim().split(/\s+/).filter(Boolean).length <= 1;
      if (!isDanglingMatch) {
        const hasStrongMatch = matches.some(
          (m) => (m.kind === "event" || m.kind === "resource" || m.kind === "mail") && m.score >= 2,
        );
        const prioritizeQuickAdd =
          matches.length === 0 ||
          isCreateCommand ||
          (Boolean(parsed.startTime) && hasExplicitDate && !hasStrongMatch);
        matches.push(toQuickEventEntry(parsed, prioritizeQuickAdd ? 100 : 0.1));
      }
    }
  }
  matches.sort((a, b) => b.score - a.score);
  return matches.slice(0, MAX_RESULTS);
}
