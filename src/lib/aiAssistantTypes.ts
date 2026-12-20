import type { MailMessage, MailSuggestedEvent, WorkspaceState } from "../types";

export const AI_THREADS_STORAGE_KEY = "cosmo-folio.ai-threads.v1";
export const AI_ENGINE_MODE_KEY = "cosmo-folio.ai-engine-mode";
export const AI_GEMINI_KEY_STORAGE = "cosmo-folio.gemini-api-key";

export type AiEngineMode = "local" | "gemini";

export interface AiCitation {
  kind: "mail" | "resource" | "event";
  id: string;
  label: string;
  meta?: string;
}

export interface AiActionOffer {
  kind: "fetch-mail" | "open-digest" | "schedule-all" | "compose-reply";
  label: string;
  composeDraft?: { toEmail: string; subject: string; body: string };
}

export interface AiChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  createdAt: string;
  citations?: AiCitation[];
  actions?: AiActionOffer[];
  steps?: string[];
  engineLabel?: string;
}

export interface AiChatThread {
  id: string;
  title: string;
  updatedAt: string;
  messages: AiChatMessage[];
}

export interface AiFetchSummary {
  scannedMailCount: number;
  newlyFetchedMailCount: number;
  pdfCount: number;
  newlyFiledResourceCount: number;
  unscheduledEventCount: number;
}

export interface AiTurnCallbacks {
  onFetchAllMail?: () => Promise<AiFetchSummary | null>;
  onScheduleAllDigest?: () => number;
}

export interface AiTurnInput {
  prompt: string;
  state: WorkspaceState;
  includeMail: boolean;
  activeResourceId: string | null;
  activeMailId: string | null;
  pinnedResourceIds: ReadonlyArray<string>;
  engineMode: AiEngineMode;
  geminiApiKey?: string;
  callbacks?: AiTurnCallbacks;
}

export interface AiTurnOutput {
  content: string;
  citations: AiCitation[];
  actions: AiActionOffer[];
  steps: string[];
  engineLabel: string;
}

export interface BulkScheduleEntry {
  mail: MailMessage;
  suggested: MailSuggestedEvent;
}

export function readStoredAiThreads(): AiChatThread[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(AI_THREADS_STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as AiChatThread[]).slice(0, 20) : [];
  } catch {
    return [];
  }
}

export function persistAiThreads(threads: AiChatThread[]): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(AI_THREADS_STORAGE_KEY, JSON.stringify(threads.slice(0, 20)));
  } catch {
    /* ignore storage quota */
  }
}
