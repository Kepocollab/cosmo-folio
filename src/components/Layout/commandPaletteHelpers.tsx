import {
  ArrowRight,
  Calendar,
  CalendarCheck,
  CalendarPlus,
  CloudDownload,
  Download,
  FilePlus2,
  FileSpreadsheet,
  FileText,
  FileType,
  Image,
  Inbox,
  Mail,
  Moon,
  PanelLeft,
  PanelRight,
  Presentation,
  SquarePen,
  Sun,
} from "lucide-react";
import type { ThemeMode } from "../../types";
import type { PaletteActionId, PaletteEntry } from "./commandPaletteActions";

export {
  buildPaletteResults,
  MAX_RESULTS,
  TAB_ACTIONS,
  type PaletteActionId,
  type PaletteEntry,
} from "./commandPaletteActions";

function ActionIcon({ actionId, theme }: { actionId: PaletteActionId; theme: ThemeMode }) {
  switch (actionId) {
    case "fetch-mail-ai": return <CloudDownload className="h-4 w-4 shrink-0" strokeWidth={1.8} />;
    case "toggle-ai-dock": return <PanelRight className="h-4 w-4 shrink-0" strokeWidth={1.75} />;
    case "toggle-sidebar": return <PanelLeft className="h-4 w-4 shrink-0" strokeWidth={1.75} />;
    case "new-note": return <FilePlus2 className="h-4 w-4 shrink-0" strokeWidth={1.75} />;
    case "new-event": return <CalendarPlus className="h-4 w-4 shrink-0" strokeWidth={1.75} />;
    case "compose-mail": return <SquarePen className="h-4 w-4 shrink-0" strokeWidth={1.75} />;
    case "import-mail": return <Inbox className="h-4 w-4 shrink-0" strokeWidth={1.75} />;
    case "toggle-theme":
      return theme === "dark"
        ? <Sun className="h-4 w-4 shrink-0" strokeWidth={1.75} />
        : <Moon className="h-4 w-4 shrink-0" strokeWidth={1.75} />;
    case "go-today": return <CalendarCheck className="h-4 w-4 shrink-0" strokeWidth={1.75} />;
    case "export-ics":
    case "export-backup": return <Download className="h-4 w-4 shrink-0" strokeWidth={1.75} />;
  }
}

export function EntryIcon({ entry, theme = "light" }: { entry: PaletteEntry; theme?: ThemeMode }) {
  if (entry.kind === "quick-event") return <CalendarPlus className="h-4 w-4 shrink-0" strokeWidth={1.85} />;
  if (entry.kind === "action") return <ActionIcon actionId={entry.actionId} theme={theme} />;
  if (entry.kind === "tab") return <ArrowRight className="h-4 w-4 shrink-0" strokeWidth={1.75} />;
  if (entry.kind === "event") return <Calendar className="h-4 w-4 shrink-0" strokeWidth={1.75} />;
  if (entry.kind === "mail") return <Mail className="h-4 w-4 shrink-0" strokeWidth={1.75} />;
  switch (entry.resourceKind) {
    case "note": return <FileText className="h-4 w-4 shrink-0" strokeWidth={1.75} />;
    case "slides": return <Presentation className="h-4 w-4 shrink-0" strokeWidth={1.75} />;
    case "spreadsheet": return <FileSpreadsheet className="h-4 w-4 shrink-0" strokeWidth={1.75} />;
    case "image": return <Image className="h-4 w-4 shrink-0" strokeWidth={1.75} />;
    case "pdf": return <FileType className="h-4 w-4 shrink-0" strokeWidth={1.75} />;
  }
}

export interface PaletteResultRowProps {
  entry: PaletteEntry;
  idx: number;
  id: string;
  theme: ThemeMode;
  isActive: boolean;
  rowRef: (el: HTMLButtonElement | null) => void;
  onActivate: () => void;
  onSelect: () => void;
}

export function PaletteResultRow({
  entry, idx, id, theme, isActive, rowRef, onActivate, onSelect,
}: PaletteResultRowProps) {
  const iconTone =
    entry.kind === "quick-event"
      ? "text-[var(--accent)]"
      : isActive
        ? "text-[var(--fg)]"
        : "text-[var(--muted)]";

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
      <span className={iconTone}>
        <EntryIcon entry={entry} theme={theme} />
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
      ) : entry.kind === "quick-event" ? (
        <kbd className="js-kbd shrink-0 text-[var(--accent)]">↵ Add</kbd>
      ) : entry.kind === "action" && entry.shortcut ? (
        <kbd className="js-kbd shrink-0">{entry.shortcut}</kbd>
      ) : (
        <span className="shrink-0 text-[11.5px] font-medium text-[var(--muted)]">{entry.group}</span>
      )}
    </button>
  );
}
