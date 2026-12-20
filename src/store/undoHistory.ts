import type { WorkspaceState } from "../types";

export function captureWorkspaceSnapshot(state: WorkspaceState): WorkspaceState {
  return structuredClone(state);
}

export function mapById<T extends { id: string }>(items: T[], id: string, fn: (x: T) => T): T[] {
  let changed = false;
  const next = items.map((entry) => {
    if (entry.id !== id) return entry;
    const updated = fn(entry);
    if (updated !== entry) changed = true;
    return updated;
  });
  return changed ? next : items;
}

export function insertAt<T extends { id: string }>(items: T[], item: T, index?: number): T[] {
  if (items.some((entry) => entry.id === item.id)) return items;
  const next = [...items];
  if (typeof index === "number" && index >= 0 && index <= next.length) next.splice(index, 0, item);
  else next.unshift(item);
  return next;
}

export function removeById<T extends { id: string }>(items: T[], id: string): { found: T | null; next: T[] } {
  const found = items.find((entry) => entry.id === id) ?? null;
  return { found, next: found ? items.filter((entry) => entry.id !== id) : items };
}
