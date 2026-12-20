import { memo, useMemo } from "react";
import { Folder, FolderOpen, Moon, Plus, Search, Sun } from "lucide-react";
import type { MainTab, ThemeMode, UserProfile } from "../../types";
import { FolioAiGlyph } from "../shared/FolioAiGlyph";
import { FolioMark } from "../shared/FolioMark";
import { SlidingSegmentedControl } from "../shared/SlidingSegmentedControl";
import { SettingsPopover } from "./SettingsPopover";

export interface AppTopBarProps {
  activeTab: MainTab;
  unreadMailCount: number;
  theme: ThemeMode;
  userProfile?: UserProfile;
  sidebarOpen?: boolean;
  aiDockActive?: boolean;
  onToggleSidebar?: () => void;
  onToggleAiDock?: () => void;
  onNavigateTab: (tab: MainTab) => void;
  onOpenSearch: () => void;
  onToggleTheme: () => void;
  onThemeChange: (theme: ThemeMode) => void;
  onExportWorkspace: () => void;
  onImportWorkspace: (file: File) => void;
  onStartBlankWorkspace: () => boolean | void;
  onResetDemoData: () => boolean | void;
  onPrimaryNew: () => void;
}

const NEW_ACTION_LABEL: Record<MainTab, string> = {
  resources: "New resource",
  calendar: "New event",
  mail: "Compose mail",
};

export const AppTopBar = memo(function AppTopBar({
  activeTab,
  unreadMailCount,
  theme,
  userProfile,
  sidebarOpen = false,
  aiDockActive = false,
  onToggleSidebar,
  onToggleAiDock,
  onNavigateTab,
  onOpenSearch,
  onToggleTheme,
  onThemeChange,
  onExportWorkspace,
  onImportWorkspace,
  onStartBlankWorkspace,
  onResetDemoData,
  onPrimaryNew,
}: AppTopBarProps) {
  const tabOptions = useMemo<ReadonlyArray<{ id: MainTab; label: string; count?: number }>>(
    () => [
      { id: "resources", label: "Resources" },
      { id: "calendar", label: "Calendar" },
      {
        id: "mail",
        label: "Mail",
        count: unreadMailCount > 0 ? unreadMailCount : undefined,
      },
    ],
    [unreadMailCount]
  );

  const primaryLabel = NEW_ACTION_LABEL[activeTab];
  const themeLabel = theme === "dark" ? "Switch to light mode" : "Switch to dark mode";

  return (
    <header className="no-print relative z-20 flex h-13 shrink-0 items-center justify-between gap-1 border-b border-[var(--line)] bg-[var(--surface)] px-2 sm:gap-2 sm:px-4 md:grid md:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)]">
      {/* Left: Sidebar toggle + Brand mark & wordmark */}
      <div className="flex min-w-0 shrink-0 items-center gap-0.5 sm:gap-1">
        {onToggleSidebar && (
          <button
            type="button"
            onClick={onToggleSidebar}
            aria-pressed={sidebarOpen}
            title="Workspace sidebar (⌘⇧B)"
            aria-label="Toggle sidebar"
            className={`js-press inline-flex h-8 w-7 sm:w-8 shrink-0 items-center justify-center rounded-lg border border-transparent transition-colors ${
              sidebarOpen
                ? "bg-[var(--surface-hover)] text-[var(--fg)]"
                : "text-[var(--fg)] hover:bg-[var(--surface-hover)]/80"
            }`}
          >
            {sidebarOpen ? (
              <FolderOpen className="h-4 w-4 shrink-0" strokeWidth={1.75} />
            ) : (
              <Folder className="h-4 w-4 shrink-0" strokeWidth={1.75} />
            )}
          </button>
        )}

        <button
          type="button"
          onClick={() => onNavigateTab("resources")}
          aria-label="Folio home"
          className="js-press hidden min-[480px]:inline-flex h-8 min-w-[28px] items-center justify-center gap-2 rounded-lg px-1 min-[540px]:ps-1.5 min-[540px]:pe-2 text-[var(--fg)] hover:bg-[var(--surface-hover)]/80"
        >
          <FolioMark className="h-5 w-5 shrink-0" />
          <span className="hidden min-[540px]:inline font-display text-[15px] font-semibold tracking-[-0.02em] text-[var(--fg)]">
            Folio
          </span>
        </button>
      </div>

      {/* Center: Strictly 3 workspace tabs */}
      <nav aria-label="Workspace views" className="min-w-0 shrink-0 md:justify-self-center">
        <SlidingSegmentedControl
          options={tabOptions}
          value={activeTab}
          onChange={onNavigateTab}
          ariaLabel="Workspace views"
          className="h-8"
          buttonClassName="h-full px-2 min-[460px]:px-2.5 sm:px-3.5 py-0 text-[12px] sm:text-[13px]"
        />
      </nav>

      {/* Right: AI Dock, Search, Theme, Settings & Primary CTA */}
      <div className="flex shrink-0 items-center justify-end gap-0.5 sm:gap-1 md:justify-self-end">
        {onToggleAiDock && (
          <button
            type="button"
            onClick={onToggleAiDock}
            aria-pressed={aiDockActive}
            title="Folio AI assistant (⌘J)"
            aria-label="Toggle AI assistant"
            className={`js-press inline-flex h-8 w-7 sm:w-8 shrink-0 items-center justify-center rounded-lg border border-transparent transition-colors ${
              aiDockActive
                ? "bg-[var(--surface-hover)] text-[var(--fg)]"
                : "text-[var(--muted)] hover:bg-[var(--surface-hover)] hover:text-[var(--fg)]"
            }`}
          >
            <FolioAiGlyph className="h-4 w-4 shrink-0" />
          </button>
        )}

        <button
          type="button"
          onClick={onOpenSearch}
          title="Search (⌘K)"
          aria-label="Search (⌘K)"
          className="js-btn-ghost inline-flex h-8 w-7 sm:w-8 shrink-0 items-center justify-center rounded-lg"
        >
          <Search className="h-4 w-4" strokeWidth={1.75} />
        </button>

        <button
          type="button"
          onClick={onToggleTheme}
          title={themeLabel}
          aria-label={themeLabel}
          className="js-btn-ghost hidden h-8 w-8 shrink-0 items-center justify-center rounded-lg sm:inline-flex"
        >
          <span className="relative h-4 w-4" aria-hidden="true">
            <Sun
              strokeWidth={1.75}
              className={`absolute inset-0 h-4 w-4 transition-[transform,opacity] duration-200 ease-[var(--ease-out)] motion-reduce:transition-opacity ${
                theme === "dark"
                  ? "rotate-0 scale-100 opacity-100"
                  : "-rotate-45 scale-75 opacity-0 motion-reduce:rotate-0 motion-reduce:scale-100"
              }`}
            />
            <Moon
              strokeWidth={1.75}
              className={`absolute inset-0 h-4 w-4 transition-[transform,opacity] duration-200 ease-[var(--ease-out)] motion-reduce:transition-opacity ${
                theme === "dark"
                  ? "rotate-45 scale-75 opacity-0 motion-reduce:rotate-0 motion-reduce:scale-100"
                  : "rotate-0 scale-100 opacity-100"
              }`}
            />
          </span>
        </button>

        <SettingsPopover
          theme={theme}
          userProfile={userProfile}
          onThemeChange={onThemeChange}
          onExportWorkspace={onExportWorkspace}
          onImportWorkspace={onImportWorkspace}
          onStartBlankWorkspace={onStartBlankWorkspace}
          onResetDemoData={onResetDemoData}
        />

        <button
          type="button"
          onClick={onPrimaryNew}
          title={primaryLabel}
          aria-label={primaryLabel}
          className="js-btn-primary ml-0.5 inline-flex h-8 w-8 shrink-0 items-center justify-center gap-1.5 rounded-lg text-[13px] font-medium whitespace-nowrap lg:w-auto lg:ps-2.5 lg:pe-3.5"
        >
          <Plus className="h-4 w-4 shrink-0" strokeWidth={2} />
          <span className="hidden lg:inline">New</span>
        </button>
      </div>
    </header>
  );
});
