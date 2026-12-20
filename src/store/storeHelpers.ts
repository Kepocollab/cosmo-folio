import { SEED_CALENDAR_PREFS, SEED_EVENTS } from "../data/seedCalendar";
import { SEED_MAIL_ACCOUNTS, SEED_MESSAGES } from "../data/seedMail";
import { SEED_RESOURCES } from "../data/seedResources";
import { isValidWorkspaceState } from "../lib/workspaceBackup";
import type { SlideDeckItem, UserProfile, WorkspaceState } from "../types";

export const WORKSPACE_STORAGE_KEY = "cosmo-folio.workspace.v1";
export const WORKSPACE_VERSION = 1;
const DEFAULT_USER_NAME = "Alex Chen";
const DEFAULT_USER_EMAIL = "alex.chen@oakridge.edu";

let idSeq = 1;

export const nextId = (prefix: string): string =>
  `${prefix}-${Date.now().toString(36)}-${(idSeq += 1)}`;

export const getSafeStorage = (): Storage | null => {
  try {
    return typeof window !== "undefined" && window.localStorage ? window.localStorage : null;
  } catch {
    return null;
  }
};

export const dispatchStorageError = (detail: string): void => {
  if (
    typeof window !== "undefined" &&
    typeof window.dispatchEvent === "function" &&
    typeof CustomEvent === "function"
  ) {
    window.dispatchEvent(new CustomEvent("folio:storage-error", { detail }));
  }
};

export const cloneSeedState = (): WorkspaceState => ({
  version: WORKSPACE_VERSION,
  resources: structuredClone(SEED_RESOURCES),
  events: structuredClone(SEED_EVENTS),
  mailAccounts: structuredClone(SEED_MAIL_ACCOUNTS),
  messages: structuredClone(SEED_MESSAGES),
  calendarPrefs: structuredClone(SEED_CALENDAR_PREFS),
});

export function loadWorkspaceState(): WorkspaceState {
  try {
    const raw = getSafeStorage()?.getItem(WORKSPACE_STORAGE_KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : null;
    if (isValidWorkspaceState(parsed)) return parsed;
  } catch { /* fall back cleanly to seed state */ }
  return cloneSeedState();
}

export const resolveSender = (s: WorkspaceState, accountId: string): UserProfile => {
  const account = s.mailAccounts.find((a) => a.id === accountId) ?? s.mailAccounts[0];
  return {
    name: s.userProfile?.name.trim() || DEFAULT_USER_NAME,
    email: s.userProfile?.email.trim() || account?.email || DEFAULT_USER_EMAIL,
  };
};

export const sameIdList = (a?: ReadonlyArray<string>, b?: ReadonlyArray<string>): boolean => {
  const left = a ?? [];
  const right = b ?? [];
  return left.length === right.length && left.every((id, idx) => id === right[idx]);
};

export function computeSlidesExcerpt(
  slides: ReadonlyArray<SlideDeckItem> | undefined,
  fallback = "",
): string {
  const first = slides?.[0];
  if (!first) return fallback;
  const title = first.title.trim();
  const bulletSummary = first.bullets.map((b) => b.trim()).filter(Boolean).slice(0, 2).join(" · ");
  const combined = title && bulletSummary ? `${title} — ${bulletSummary}` : title || bulletSummary || fallback;
  return combined.length > 140 ? `${combined.slice(0, 137).trimEnd()}…` : combined;
}
