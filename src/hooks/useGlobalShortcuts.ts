import { useEffect } from "react";
import { hasFloatingOverlay } from "../components/shared/ModalShell";
import type { MainTab } from "../types";

export interface UseGlobalShortcutsOptions {
  searchOpen: boolean;
  onToggleSearch: () => void;
  onCloseSearch: () => void;
  onNavigateTab: (tab: MainTab) => void;
  tabOrder: readonly MainTab[];
}

export function useGlobalShortcuts({
  searchOpen,
  onToggleSearch,
  onCloseSearch,
  onNavigateTab,
  tabOrder,
}: UseGlobalShortcutsOptions): void {
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (!(event.metaKey || event.ctrlKey) || event.altKey || event.shiftKey) return;
      const key = event.key.toLowerCase();

      if (key === "k") {
        if (!searchOpen && hasFloatingOverlay()) return;
        event.preventDefault();
        onToggleSearch();
        return;
      }

      const digit =
        /^Digit([1-3])$/.exec(event.code)?.[1] ??
        (key === "1" || key === "2" || key === "3" ? key : null);
      if (digit) {
        if (!searchOpen && hasFloatingOverlay()) return;
        const target = tabOrder[Number(digit) - 1];
        if (target) {
          event.preventDefault();
          if (searchOpen) onCloseSearch();
          onNavigateTab(target);
        }
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [searchOpen, onToggleSearch, onCloseSearch, onNavigateTab, tabOrder]);
}
