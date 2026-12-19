import type { ResourceItem, SpreadsheetData, WorkspaceState } from "../types";

export interface WorkspaceBackupEnvelope {
  app: "Folio";
  exportedAt: string;
  state: WorkspaceState;
}

export function isValidWorkspaceState(value: unknown): value is WorkspaceState {
  if (!value || typeof value !== "object") return false;
  const c = value as Partial<WorkspaceState>;
  return (
    c.version === 1 &&
    Array.isArray(c.resources) &&
    Array.isArray(c.events) &&
    Array.isArray(c.mailAccounts) &&
    Array.isArray(c.messages) &&
    typeof c.calendarPrefs === "object" &&
    c.calendarPrefs !== null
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
    const svgPrefix = "data:image/svg+xml;utf8,";
    if (resource.imageDataUrl.startsWith(svgPrefix)) {
      const svgText = decodeURIComponent(resource.imageDataUrl.slice(svgPrefix.length));
      downloadBlobFile(`${base}.svg`, svgText, "image/svg+xml;charset=utf-8");
      return;
    }
    const anchor = document.createElement("a");
    anchor.href = resource.imageDataUrl;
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
