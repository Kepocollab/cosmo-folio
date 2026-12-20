export type DockPlacement = "floating" | "docked";
export type DockSizeMode = "pill" | "compact" | "full";

export const DEFAULT_DOCK_WIDTH = 368;
export const MIN_DOCK_WIDTH = 300;
export const MAX_DOCK_WIDTH = 560;
export const MIN_WORKSPACE_WIDTH = 560;

export const DOCK_PLACEMENT_KEY = "cosmo-folio.ai-dock-placement";
export const DOCK_WIDTH_KEY = "cosmo-folio.ai-dock-width";
export const DOCK_COLLAPSED_KEY = "cosmo-folio.ai-dock-collapsed";
export const DOCK_INCLUDE_MAIL_KEY = "cosmo-folio.ai-include-mail";

export function computeMaxDockWidth(containerWidth: number): number {
  if (!Number.isFinite(containerWidth) || containerWidth <= 0) return MAX_DOCK_WIDTH;
  return Math.min(MAX_DOCK_WIDTH, Math.max(MIN_DOCK_WIDTH, Math.floor(containerWidth - MIN_WORKSPACE_WIDTH)));
}

export function clampDockWidth(raw: number, containerWidth?: number): number {
  const fallbackW = typeof window !== "undefined" ? window.innerWidth : 1440;
  const maxW = computeMaxDockWidth(containerWidth ?? fallbackW);
  if (!Number.isFinite(raw)) return Math.min(DEFAULT_DOCK_WIDTH, maxW);
  return Math.round(Math.max(MIN_DOCK_WIDTH, Math.min(maxW, raw)));
}

export function clampPreferredDockWidth(raw: number): number {
  if (!Number.isFinite(raw)) return DEFAULT_DOCK_WIDTH;
  return Math.round(Math.max(MIN_DOCK_WIDTH, Math.min(MAX_DOCK_WIDTH, raw)));
}

export function readStoredDockPlacement(): DockPlacement {
  if (typeof window === "undefined") return "floating";
  try {
    const raw = window.localStorage.getItem(DOCK_PLACEMENT_KEY);
    return raw === "docked" ? "docked" : "floating";
  } catch {
    return "floating";
  }
}

export function persistDockPlacement(placement: DockPlacement): void {
  if (typeof window === "undefined") return;
  try { window.localStorage.setItem(DOCK_PLACEMENT_KEY, placement); } catch { /* ignore */ }
}

export function readStoredDockWidth(): number {
  if (typeof window === "undefined") return DEFAULT_DOCK_WIDTH;
  try {
    const raw = window.localStorage.getItem(DOCK_WIDTH_KEY);
    if (!raw) return DEFAULT_DOCK_WIDTH;
    const parsed = Number.parseFloat(raw);
    return Number.isFinite(parsed) ? clampPreferredDockWidth(parsed) : DEFAULT_DOCK_WIDTH;
  } catch {
    return DEFAULT_DOCK_WIDTH;
  }
}

export function persistDockWidth(width: number): void {
  if (typeof window === "undefined") return;
  try { window.localStorage.setItem(DOCK_WIDTH_KEY, String(clampPreferredDockWidth(width))); } catch { /* ignore */ }
}

export function readStoredDockCollapsed(): boolean {
  if (typeof window === "undefined") return false;
  try { return window.localStorage.getItem(DOCK_COLLAPSED_KEY) === "true"; } catch { return false; }
}

export function persistDockCollapsed(collapsed: boolean): void {
  if (typeof window === "undefined") return;
  try { window.localStorage.setItem(DOCK_COLLAPSED_KEY, collapsed ? "true" : "false"); } catch { /* ignore */ }
}

export function readStoredIncludeMail(): boolean {
  if (typeof window === "undefined") return true;
  try {
    const raw = window.localStorage.getItem(DOCK_INCLUDE_MAIL_KEY);
    return raw === null ? true : raw !== "0";
  } catch {
    return true;
  }
}

export function persistIncludeMail(include: boolean): void {
  if (typeof window === "undefined") return;
  try { window.localStorage.setItem(DOCK_INCLUDE_MAIL_KEY, include ? "1" : "0"); } catch { /* ignore */ }
}
