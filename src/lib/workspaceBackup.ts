import type { CalendarEvent, ResourceItem, ResourceKind, SpreadsheetData, WorkspaceState } from "../types";
import { neutralizeCsvFormula } from "./csvHelpers";
import { isValidIsoDate } from "./isoDate";
import { safeImageDataUrl, sanitizeSvgForDownload } from "./themedSvg";

export interface WorkspaceBackupEnvelope {
  app: "Folio";
  exportedAt: string;
  state: WorkspaceState;
}

export interface FolderPackEnvelope {
  app: "Folio";
  kind: "folder-pack";
  version: 1;
  folder: string;
  exportedAt: string;
  resources: ResourceItem[];
  events: CalendarEvent[];
}

const MAX_BACKUP_BYTES = 5_000_000;
const MAX_COLLECTION_ITEMS = 5_000;
const MAX_SHEET_COLUMNS = 100;
const MAX_SHEET_ROWS = 5_000;
const ISO_TS_RE = /^\d{4}-\d{2}-\d{2}(?:T\d{2}:\d{2}(?::\d{2}(?:\.\d{1,3})?)?(?:Z|[+-]\d{2}:\d{2}))?$/;
const VALID_KINDS = new Set<ResourceKind>(["note", "pdf", "slides", "spreadsheet", "image"]);
const VALID_CATS = new Set(["course", "exam", "deadline", "club", "community", "personal"]);
const VALID_COLORS = new Set(["blue", "green", "amber", "red", "violet", "ink"]);
const VALID_STATUSES = new Set(["confirmed", "provisional", "done"]);
const TIME_HHMM_RE = /^([01]\d|2[0-3]):[0-5]\d$/;
const utf8Encoder = new TextEncoder();

const isObj = (v: unknown): v is Record<string, unknown> => Boolean(v) && typeof v === "object" && !Array.isArray(v);
const isStr = (v: unknown): v is string => typeof v === "string";
const isStrArr = (v: unknown): v is string[] => Array.isArray(v) && v.every(isStr);
const isValidIsoTimestamp = (v: unknown): boolean =>
  isStr(v) && ISO_TS_RE.test(v) && isValidIsoDate(v.slice(0, 10)) && !Number.isNaN(Date.parse(v));
const isValidOptionalTime = (v: unknown): boolean => v === undefined || (isStr(v) && TIME_HHMM_RE.test(v));
const withinByteLimit = (raw: string): boolean => raw.length <= MAX_BACKUP_BYTES && utf8Encoder.encode(raw).length <= MAX_BACKUP_BYTES;

function hasUniqueIds(items: ReadonlyArray<unknown>): boolean {
  const seen = new Set<string>();
  for (const item of items) {
    if (!isObj(item) || !isStr(item.id) || seen.has(item.id)) return false;
    seen.add(item.id);
  }
  return true;
}

function isValidSlides(v: unknown): boolean {
  return Array.isArray(v) && v.every(
    (s) => isObj(s) && isStr(s.id) && isStr(s.title) && isStrArr(s.bullets) && (s.footer === undefined || isStr(s.footer)),
  ) && hasUniqueIds(v);
}

function isValidSheet(v: unknown): boolean {
  if (!isObj(v) || !isStrArr(v.columns) || v.columns.length > MAX_SHEET_COLUMNS) return false;
  const colLen = v.columns.length;
  return Array.isArray(v.rows) && v.rows.length <= MAX_SHEET_ROWS && v.rows.every((r) => isStrArr(r) && r.length <= colLen);
}

function isValidSuggestedEvent(v: unknown): boolean {
  if (!isObj(v) || !isStr(v.title) || !isValidIsoDate(v.date)) return false;
  if (!isStr(v.category) || !VALID_CATS.has(v.category)) return false;
  if (!isValidOptionalTime(v.startTime) || !isValidOptionalTime(v.endTime)) return false;
  if (isStr(v.startTime) && isStr(v.endTime) && v.endTime <= v.startTime) return false;
  return v.location === undefined || isStr(v.location);
}

function isValidResource(v: unknown): boolean {
  if (!isObj(v)) return false;
  if (!isStr(v.id) || !isStr(v.title) || !isStr(v.folder) || !isStr(v.excerpt) || !isStr(v.content)) return false;
  if (!isValidIsoTimestamp(v.createdAt) || !isValidIsoTimestamp(v.updatedAt) || typeof v.isFavorite !== "boolean") return false;
  if (!isStr(v.kind) || !VALID_KINDS.has(v.kind as ResourceKind) || !isStrArr(v.tags)) return false;
  if (v.imageDataUrl !== undefined && !safeImageDataUrl(v.imageDataUrl)) return false;
  if (v.sourceMailId !== undefined && !isStr(v.sourceMailId)) return false;
  if (v.sourceAttachmentId !== undefined && !isStr(v.sourceAttachmentId)) return false;
  if (v.linkedEventIds !== undefined && !isStrArr(v.linkedEventIds)) return false;
  if (v.fileSizeLabel !== undefined && !isStr(v.fileSizeLabel)) return false;
  if (v.mimeType !== undefined && !isStr(v.mimeType)) return false;
  if (v.hasLocalPdfBlob !== undefined && typeof v.hasLocalPdfBlob !== "boolean") return false;
  if (v.pdfPageCount !== undefined && (typeof v.pdfPageCount !== "number" || !Number.isInteger(v.pdfPageCount) || v.pdfPageCount < 1)) return false;
  if (v.slides !== undefined && !isValidSlides(v.slides)) return false;
  if (v.sheet !== undefined && !isValidSheet(v.sheet)) return false;
  return true;
}

function isValidEvent(v: unknown): boolean {
  if (!isObj(v) || !isStr(v.id) || !isStr(v.title) || !isValidIsoDate(v.date)) return false;
  if (v.endDate !== undefined && (!isValidIsoDate(v.endDate) || v.endDate < v.date)) return false;
  if (!isStr(v.category) || !VALID_CATS.has(v.category)) return false;
  if (!isStr(v.color) || !VALID_COLORS.has(v.color)) return false;
  if (!isStr(v.status) || !VALID_STATUSES.has(v.status)) return false;
  if (!isValidOptionalTime(v.startTime) || !isValidOptionalTime(v.endTime)) return false;
  const sameDay = v.endDate === undefined || v.endDate === v.date;
  if (sameDay && isStr(v.startTime) && isStr(v.endTime) && v.endTime <= v.startTime) return false;
  if (v.linkedResourceIds !== undefined && !isStrArr(v.linkedResourceIds)) return false;
  for (const key of ["location", "notes", "linkedResourceId", "sourceMailId"] as const) {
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
  if (!isStr(v.subject) || !isValidIsoTimestamp(v.dateIso) || !isStr(v.preview) || !isStr(v.body)) return false;
  if (typeof v.isUnread !== "boolean" || typeof v.isStarred !== "boolean" || typeof v.isArchived !== "boolean") return false;
  if (!isStrArr(v.labels)) return false;
  if (v.suggestedEvent !== undefined && !isValidSuggestedEvent(v.suggestedEvent)) return false;
  if (v.suggestedEvents !== undefined && (!Array.isArray(v.suggestedEvents) || !v.suggestedEvents.every(isValidSuggestedEvent))) return false;
  if (!Array.isArray(v.thread) || !v.thread.every(
    (t) => isObj(t) && isStr(t.id) && isStr(t.fromName) && isStr(t.fromEmail) && isValidIsoTimestamp(t.dateIso) && isStr(t.body) && (t.isSelf === undefined || typeof t.isSelf === "boolean"),
  ) || !hasUniqueIds(v.thread)) return false;
  if (!Array.isArray(v.attachments) || !v.attachments.every(
    (a) => isObj(a) && isStr(a.id) && isStr(a.filename) && isStr(a.mimeType) && isStr(a.sizeLabel) && isStr(a.resourceKind) && VALID_KINDS.has(a.resourceKind as ResourceKind) && isStr(a.previewText) && (a.slides === undefined || isValidSlides(a.slides)) && (a.sheet === undefined || isValidSheet(a.sheet)) && (a.imageDataUrl === undefined || Boolean(safeImageDataUrl(a.imageDataUrl))),
  ) || !hasUniqueIds(v.attachments)) return false;
  return true;
}

function isValidCollection(items: unknown, check: (item: unknown) => boolean): boolean {
  return Array.isArray(items) && items.length <= MAX_COLLECTION_ITEMS && items.every(check) && hasUniqueIds(items);
}

export function isValidWorkspaceState(value: unknown): value is WorkspaceState {
  if (!isObj(value) || value.version !== 1) return false;
  const prefs = value.calendarPrefs;
  if (!isObj(prefs) || (prefs.weekStartsOn !== 0 && prefs.weekStartsOn !== 1) || typeof prefs.showWeekends !== "boolean") return false;
  if (value.userProfile !== undefined && (!isObj(value.userProfile) || !isStr(value.userProfile.name) || !isStr(value.userProfile.email))) return false;
  return (
    isValidCollection(value.resources, isValidResource) &&
    isValidCollection(value.events, isValidEvent) &&
    isValidCollection(value.mailAccounts, isValidAccount) &&
    isValidCollection(value.messages, isValidMessage)
  );
}

export function serializeWorkspaceBackup(state: WorkspaceState): string {
  const envelope: WorkspaceBackupEnvelope = { app: "Folio", exportedAt: new Date().toISOString(), state };
  return JSON.stringify(envelope, null, 2);
}

export function parseWorkspaceBackup(raw: string): WorkspaceState | null {
  if (!isStr(raw) || !withinByteLimit(raw)) return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (isValidWorkspaceState(parsed)) return parsed;
    if (isObj(parsed) && parsed.app === "Folio" && "state" in parsed && isValidWorkspaceState(parsed.state)) return parsed.state;
    return null;
  } catch {
    return null;
  }
}

export function serializeFolderPack(folder: string, resources: ResourceItem[], events: CalendarEvent[]): string {
  const envelope: FolderPackEnvelope = {
    app: "Folio", kind: "folder-pack", version: 1, folder, exportedAt: new Date().toISOString(), resources, events,
  };
  return JSON.stringify(envelope, null, 2);
}

export function parseFolderPack(raw: string): { folder: string; resources: ResourceItem[]; events: CalendarEvent[] } | null {
  if (!isStr(raw) || !withinByteLimit(raw)) return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!isObj(parsed) || parsed.app !== "Folio" || parsed.kind !== "folder-pack" || parsed.version !== 1) return null;
    if (!isStr(parsed.folder) || !parsed.folder.trim()) return null;
    if (!isValidCollection(parsed.resources, isValidResource) || !isValidCollection(parsed.events, isValidEvent)) return null;
    return {
      folder: parsed.folder.trim(),
      resources: parsed.resources as ResourceItem[],
      events: parsed.events as CalendarEvent[],
    };
  } catch {
    return null;
  }
}

function escapeCsvCell(value: string): string {
  const safe = neutralizeCsvFormula(value);
  return /[",\r\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

export function serializeSheetToCsv(sheet: SpreadsheetData): string {
  const cols = sheet.columns;
  const header = cols.map((col) => escapeCsvCell(col)).join(",");
  const lines = sheet.rows.map((row) =>
    Array.from({ length: cols.length }, (_v, idx) => escapeCsvCell(row[idx] ?? "")).join(","),
  );
  return `\uFEFF${[header, ...lines].join("\r\n")}`;
}

export function slugifyFilename(input: string, fallback = "folio-export"): string {
  const slug = input
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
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

export function resolveImageExtension(dataUrl: string, mimeType?: string): string {
  const src = `${mimeType ?? ""} ${dataUrl.slice(0, 40)}`.toLowerCase();
  if (src.includes("image/jpeg") || src.includes("image/jpg")) return "jpg";
  if (src.includes("image/webp")) return "webp";
  if (src.includes("image/gif")) return "gif";
  return "png";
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
    if (/^data:image\/svg\+xml;/i.test(safeUrl)) {
      downloadBlobFile(`${base}.svg`, sanitizeSvgForDownload(safeUrl), "image/svg+xml;charset=utf-8");
      return;
    }
    if (typeof document === "undefined") return;
    const anchor = document.createElement("a");
    anchor.href = safeUrl;
    anchor.download = `${base}.${resolveImageExtension(safeUrl, resource.mimeType)}`;
    anchor.style.display = "none";
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    return;
  }
  if (resource.kind === "note") {
    downloadBlobFile(`${base}.md`, resource.content, "text/markdown;charset=utf-8");
    return;
  }
  if (resource.kind === "slides" && resource.slides?.length) {
    const text = resource.slides
      .map((s, idx) => {
        const bullets = s.bullets.map((b) => `- ${b}`).join("\n");
        const footer = s.footer?.trim() ? `\n\n_${s.footer.trim()}_` : "";
        return `# ${idx + 1}. ${s.title}\n${bullets}${footer}`;
      })
      .join("\n\n");
    downloadBlobFile(`${base}.md`, text, "text/markdown;charset=utf-8");
    return;
  }
  downloadBlobFile(`${base}.txt`, resource.content, "text/plain;charset=utf-8");
}
