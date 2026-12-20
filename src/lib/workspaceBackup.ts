import type { ResourceItem, ResourceKind, SpreadsheetData, WorkspaceState } from "../types";
import { safeImageDataUrl } from "./themedSvg";

export interface WorkspaceBackupEnvelope {
  app: "Folio";
  exportedAt: string;
  state: WorkspaceState;
}

const VALID_KINDS = new Set<ResourceKind>(["note", "pdf", "slides", "spreadsheet", "image"]);
const VALID_CATS = new Set(["course", "exam", "deadline", "club", "community", "personal"]);
const VALID_COLORS = new Set(["blue", "green", "amber", "red", "violet", "ink"]);
const VALID_STATUSES = new Set(["confirmed", "provisional", "done"]);
const isObj = (v: unknown): v is Record<string, unknown> => Boolean(v) && typeof v === "object" && !Array.isArray(v);
const isStr = (v: unknown): v is string => typeof v === "string";

function isValidResource(v: unknown): boolean {
  if (!isObj(v)) return false;
  if (!isStr(v.id) || !isStr(v.title) || !isStr(v.folder) || !isStr(v.excerpt) || !isStr(v.content)) return false;
  if (!isStr(v.createdAt) || !isStr(v.updatedAt) || typeof v.isFavorite !== "boolean") return false;
  if (!isStr(v.kind) || !VALID_KINDS.has(v.kind as ResourceKind)) return false;
  if (!Array.isArray(v.tags) || !v.tags.every(isStr)) return false;
  if (v.imageDataUrl !== undefined && !safeImageDataUrl(v.imageDataUrl)) return false;
  if (v.sourceMailId !== undefined && !isStr(v.sourceMailId)) return false;
  if (v.sourceAttachmentId !== undefined && !isStr(v.sourceAttachmentId)) return false;
  if (v.linkedEventIds !== undefined && (!Array.isArray(v.linkedEventIds) || !v.linkedEventIds.every(isStr))) return false;
  if (v.fileSizeLabel !== undefined && !isStr(v.fileSizeLabel)) return false;
  if (v.mimeType !== undefined && !isStr(v.mimeType)) return false;
  if (v.slides !== undefined && (!Array.isArray(v.slides) || !v.slides.every((s) => isObj(s) && isStr(s.id) && isStr(s.title) && Array.isArray(s.bullets)))) return false;
  if (v.sheet !== undefined && (!isObj(v.sheet) || !Array.isArray(v.sheet.columns) || !Array.isArray(v.sheet.rows))) return false;
  return true;
}

function isValidEvent(v: unknown): boolean {
  if (!isObj(v) || !isStr(v.id) || !isStr(v.title) || !isStr(v.date)) return false;
  if (!isStr(v.category) || !VALID_CATS.has(v.category)) return false;
  if (!isStr(v.color) || !VALID_COLORS.has(v.color)) return false;
  if (!isStr(v.status) || !VALID_STATUSES.has(v.status)) return false;
  for (const key of ["endDate", "startTime", "endTime", "location", "notes", "linkedResourceId", "sourceMailId"] as const) {
    if (v[key] !== undefined && !isStr(v[key])) return false;
  }
  return true;
}

function isValidAccount(v: unknown): boolean {
  return isObj(v) && isStr(v.id) && isStr(v.label) && isStr(v.email) && isStr(v.provider);
}

function isValidMessage(v: unknown): boolean {
  if (!isObj(v)) return false;
  if (!isStr(v.id) || !isStr(v.accountId) || !isStr(v.fromName) || !isStr(v.fromEmail) || !isStr(v.toEmail)) return false;
  if (!isStr(v.subject) || !isStr(v.dateIso) || !isStr(v.preview) || !isStr(v.body)) return false;
  if (typeof v.isUnread !== "boolean" || typeof v.isStarred !== "boolean" || typeof v.isArchived !== "boolean") return false;
  if (!Array.isArray(v.labels) || !v.labels.every(isStr)) return false;
  if (!Array.isArray(v.thread) || !v.thread.every((t) => isObj(t) && isStr(t.id) && isStr(t.body) && isStr(t.dateIso))) return false;
  if (!Array.isArray(v.attachments) || !v.attachments.every((a) => isObj(a) && isStr(a.id) && isStr(a.filename) && (a.imageDataUrl === undefined || Boolean(safeImageDataUrl(a.imageDataUrl))))) return false;
  return true;
}

export function isValidWorkspaceState(value: unknown): value is WorkspaceState {
  if (!isObj(value) || value.version !== 1) return false;
  const prefs = value.calendarPrefs;
  if (!isObj(prefs) || (prefs.weekStartsOn !== 0 && prefs.weekStartsOn !== 1) || typeof prefs.showWeekends !== "boolean") return false;
  return (
    Array.isArray(value.resources) && value.resources.every(isValidResource) &&
    Array.isArray(value.events) && value.events.every(isValidEvent) &&
    Array.isArray(value.mailAccounts) && value.mailAccounts.every(isValidAccount) &&
    Array.isArray(value.messages) && value.messages.every(isValidMessage)
  );
}

export function serializeWorkspaceBackup(state: WorkspaceState): string {
  const envelope: WorkspaceBackupEnvelope = {
    app: "Folio",
    exportedAt: new Date().toISOString(),
    state,
  };
  return JSON.stringify(envelope, null, 2);
}

export function parseWorkspaceBackup(raw: string): WorkspaceState | null {
  try {
    const parsed: unknown = JSON.parse(raw);
    if (isValidWorkspaceState(parsed)) return parsed;
    if (parsed && typeof parsed === "object" && "state" in parsed) {
      const candidate = (parsed as { state?: unknown }).state;
      if (isValidWorkspaceState(candidate)) return candidate;
    }
    return null;
  } catch {
    return null;
  }
}

function escapeCsvCell(value: string): string {
  if (/[",\r\n]/.test(value)) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

export function serializeSheetToCsv(sheet: SpreadsheetData): string {
  const cols = sheet.columns;
  const header = cols.map((col) => escapeCsvCell(col)).join(",");
  const lines = sheet.rows.map((row) =>
    Array.from({ length: cols.length }, (_v, idx) => escapeCsvCell(row[idx] ?? "")).join(","),
  );
  return [header, ...lines].join("\r\n");
}

export function slugifyFilename(input: string, fallback = "folio-export"): string {
  const slug = input
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
  return slug || fallback;
}

export function downloadBlobFile(filename: string, content: string, mimeType: string): void {
  if (typeof document === "undefined" || typeof URL === "undefined") return;
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.style.display = "none";
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function downloadResourceFile(resource: ResourceItem): void {
  const base = slugifyFilename(resource.title, "resource");
  if (resource.kind === "spreadsheet" && resource.sheet) {
    downloadBlobFile(`${base}.csv`, serializeSheetToCsv(resource.sheet), "text/csv;charset=utf-8");
    return;
  }
  if (resource.kind === "image" && resource.imageDataUrl) {
    const safeUrl = safeImageDataUrl(resource.imageDataUrl);
    if (!safeUrl) return;
    const svgPrefix = "data:image/svg+xml;utf8,";
    if (safeUrl.startsWith(svgPrefix)) {
      try {
        const svgText = decodeURIComponent(safeUrl.slice(svgPrefix.length));
        downloadBlobFile(`${base}.svg`, svgText, "image/svg+xml;charset=utf-8");
      } catch {
        downloadBlobFile(`${base}.svg`, safeUrl.slice(svgPrefix.length), "image/svg+xml;charset=utf-8");
      }
      return;
    }
    const anchor = document.createElement("a");
    anchor.href = safeUrl;
    anchor.download = `${base}.png`;
    anchor.click();
    return;
  }
  if (resource.kind === "note") {
    downloadBlobFile(`${base}.md`, resource.content, "text/markdown;charset=utf-8");
    return;
  }
  if (resource.kind === "slides" && resource.slides?.length) {
    const text = resource.slides
      .map((s, idx) => `# ${idx + 1}. ${s.title}\n${s.bullets.map((b) => `- ${b}`).join("\n")}`)
      .join("\n\n");
    downloadBlobFile(`${base}.md`, text, "text/markdown;charset=utf-8");
    return;
  }
  downloadBlobFile(`${base}.txt`, resource.content, "text/plain;charset=utf-8");
}
