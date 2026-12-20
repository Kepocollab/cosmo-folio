import { useEffect, type RefObject } from "react";
import type { ResourceItem } from "../../types";
import { hasFloatingOverlay } from "../shared/ModalShell";

export interface UseResourcesKeyboardShortcutsOptions {
  enabled: boolean;
  items: ResourceItem[];
  focusedId: string | null;
  hoveredId: string | null;
  searchInputRef: RefObject<HTMLInputElement | null>;
  onFocusChange: (id: string | null) => void;
  onOpenResource: (id: string) => void;
  onOpenNewModal: () => void;
  onToggleFavorite: (id: string) => void;
  onChangeViewMode: (mode: "grid" | "list") => void;
}

const isEditable = (target: EventTarget | null): boolean =>
  target instanceof HTMLElement &&
  (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.tagName === "SELECT" || target.isContentEditable);

const scrollCardIntoView = (id: string): void => {
  const esc = typeof CSS !== "undefined" && typeof CSS.escape === "function" ? CSS.escape(id) : id;
  document.querySelector<HTMLElement>(`[data-resource-id="${esc}"]`)?.scrollIntoView({ block: "nearest", inline: "nearest" });
};

export function useResourcesKeyboardShortcuts({
  enabled, items, focusedId, hoveredId, searchInputRef,
  onFocusChange, onOpenResource, onOpenNewModal, onToggleFavorite, onChangeViewMode,
}: UseResourcesKeyboardShortcutsOptions): void {
  useEffect(() => {
    if (!enabled) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey || hasFloatingOverlay() || isEditable(e.target)) return;
      if (e.key === "/") {
        e.preventDefault();
        searchInputRef.current?.focus();
        searchInputRef.current?.select();
        return;
      }
      const key = e.key.toLowerCase();
      if (key === "n") { e.preventDefault(); onOpenNewModal(); return; }
      if (key === "g") { e.preventDefault(); onChangeViewMode("grid"); return; }
      if (key === "l") { e.preventDefault(); onChangeViewMode("list"); return; }
      if (key === "f") {
        const targetId = hoveredId ?? focusedId;
        if (targetId && items.some((it) => it.id === targetId)) { e.preventDefault(); onToggleFavorite(targetId); }
        return;
      }
      if (e.key === "Enter" && focusedId) {
        const active = document.activeElement;
        if (active instanceof HTMLButtonElement || active instanceof HTMLAnchorElement) return;
        if (items.some((it) => it.id === focusedId)) { e.preventDefault(); onOpenResource(focusedId); }
        return;
      }
      if (key === "j" || e.key === "ArrowDown" || key === "k" || e.key === "ArrowUp") {
        if (items.length === 0) return;
        e.preventDefault();
        const delta = key === "j" || e.key === "ArrowDown" ? 1 : -1;
        const idx = focusedId ? items.findIndex((it) => it.id === focusedId) : -1;
        const nextIdx = idx < 0 ? (delta > 0 ? 0 : items.length - 1) : (idx + delta + items.length) % items.length;
        const nextId = items[nextIdx].id;
        onFocusChange(nextId);
        scrollCardIntoView(nextId);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [enabled, items, focusedId, hoveredId, searchInputRef, onFocusChange, onOpenResource, onOpenNewModal, onToggleFavorite, onChangeViewMode]);
}
