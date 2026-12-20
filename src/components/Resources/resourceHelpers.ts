import { parseCsvText } from "../../lib/csvHelpers";
import { inspectPdfBuffer } from "../../lib/pdfBlobStore";
import { computeExcerpt, computeSpreadsheetExcerpt } from "../../lib/textExcerpt";
import { safeImageDataUrl, sanitizeSvgForDownload } from "../../lib/themedSvg";
import { getEventResourceIds } from "../../store/workspaceLinks";
import type { CalendarEvent, ResourceItem, ResourceKind, ResourceSectionId, ResourceSortMode } from "../../types";

export { computeExcerpt, parseCsvText };

export const RESOURCE_SECTIONS: ReadonlyArray<{ id: ResourceSectionId; label: string }> = [
  { id: "all", label: "All" }, { id: "notes", label: "Notes" }, { id: "docs", label: "PDF & Docs" },
  { id: "slides", label: "Slides" }, { id: "spreadsheets", label: "Spreadsheets" }, { id: "images", label: "Images" },
];
export const RESOURCE_SECTION_INDEX: Record<ResourceSectionId, number> = { all: 0, notes: 1, docs: 2, slides: 3, spreadsheets: 4, images: 5 };
export const RESOURCE_TYPE_SECTIONS: ReadonlyArray<{ id: Exclude<ResourceSectionId, "all">; title: string; kind: ResourceKind }> = [
  { id: "notes", title: "Notes", kind: "note" }, { id: "docs", title: "PDF & Docs", kind: "pdf" },
  { id: "slides", title: "Slides", kind: "slides" }, { id: "spreadsheets", title: "Spreadsheets", kind: "spreadsheet" }, { id: "images", title: "Images", kind: "image" },
];
const KIND_TO_SECTION: Record<ResourceKind, Exclude<ResourceSectionId, "all">> = { note: "notes", pdf: "docs", slides: "slides", spreadsheet: "spreadsheets", image: "images" };
const KIND_LABELS: Record<ResourceKind, string> = { note: "Note", pdf: "PDF", slides: "Slides", spreadsheet: "Spreadsheet", image: "Image" };
const KNOWN_FILE_EXT_RE = /\.(?:md|markdown|txt|csv|tsv|svg|png|jpe?g|webp|gif|pdf)$/i;
const NOTE_EXT_RE = /\.(?:md|markdown|txt)$/i;
const SHEET_EXT_RE = /\.(?:csv|tsv)$/i;
const SVG_EXT_RE = /\.svg$/i;
const RASTER_EXT_RE = /\.(?:png|jpe?g|webp|gif)$/i;
const PDF_EXT_RE = /\.pdf$/i;
const SUPPORTED_RASTER_MIME = /^image\/(?:png|jpeg|jpg|webp|gif)$/;
const UNSUPPORTED_BINARY_ERRORS: ReadonlyArray<{ re: RegExp; msg: string }> = [
  { re: /\.(?:docx?|rtf)$/i, msg: "Word files (.docx/.doc) aren't supported. Export to Markdown, TXT, or PDF." },
  { re: /\.(?:pptx?|key)$/i, msg: "Presentation files (.pptx/.key) aren't supported. Export to PDF first." },
  { re: /\.(?:xlsx?|ods|numbers)$/i, msg: "Excel files (.xlsx/.xls) aren't supported. Export to CSV or TSV first." },
  { re: /\.(?:zip|rar|7z|tar|gz)$/i, msg: "Archive files (.zip) aren't supported. Extract individual files first." },
];
export const RESOURCE_IMPORT_ACCEPT = ".md,.markdown,.txt,.csv,.tsv,.svg,.png,.jpg,.jpeg,.webp,.gif,.pdf";
export const MAX_RESOURCE_IMPORT_BYTES = 2 * 1024 * 1024;
export const MAX_RASTER_IMPORT_BYTES = 1_000_000;
export const MAX_PDF_IMPORT_BYTES = 10 * 1024 * 1024;

export type ResourceDraft = Omit<ResourceItem, "id" | "createdAt" | "updatedAt">;
export type ImportValidation = { ok: true; kind: ResourceKind } | { ok: false; error: string };
export type ImportFileResult = { ok: true; draft: ResourceDraft; pdfBlob?: Blob; resized?: boolean } | { ok: false; error: string };

export const classifySection = (item: ResourceItem): Exclude<ResourceSectionId, "all"> => KIND_TO_SECTION[item.kind];
export const formatResourceKindLabel = (kind: ResourceKind): string => KIND_LABELS[kind];

export function collectFolders(resources: ResourceItem[]): string[] {
  const seen = new Set<string>();
  for (const item of resources) { const t = item.folder.trim(); if (t) seen.add(t); }
  return Array.from(seen).sort((a, b) => a.localeCompare(b, "en", { sensitivity: "base" }));
}

export function computeLinkIndices(resources: ResourceItem[], events: CalendarEvent[]) {
  const counts = new Map<string, Set<string>>();
  const mailLinkedIds = new Set<string>();
  const add = (resId: string, evId: string) => {
    let s = counts.get(resId);
    if (!s) { s = new Set<string>(); counts.set(resId, s); }
    s.add(evId);
  };
  for (const r of resources) {
    if (r.sourceMailId) mailLinkedIds.add(r.id);
    for (const evId of r.linkedEventIds ?? []) add(r.id, evId);
  }
  for (const ev of events) {
    for (const resId of getEventResourceIds(ev)) add(resId, ev.id);
  }
  const linkedEventCounts = new Map<string, number>();
  counts.forEach((s, k) => linkedEventCounts.set(k, s.size));
  return { linkedEventCounts, mailLinkedIds };
}

function matchesResourceFilters(item: ResourceItem, folderFilter: string, q: string, favoritesOnly: boolean): boolean {
  if (favoritesOnly && !item.isFavorite) return false;
  if (folderFilter && folderFilter !== "all" && item.folder !== folderFilter) return false;
  if (!q) return true;
  return `${item.title}\0${item.folder}\0${item.excerpt}\0${item.content}\0${item.tags.join(" ")}\0${KIND_LABELS[item.kind]}`.toLowerCase().includes(q);
}

export function computeSectionCounts(resources: ResourceItem[], folderFilter: string, searchQuery: string, favoritesOnly: boolean): Record<ResourceSectionId, number> {
  const counts: Record<ResourceSectionId, number> = { all: 0, notes: 0, docs: 0, slides: 0, spreadsheets: 0, images: 0 };
  const q = searchQuery.trim().toLowerCase();
  for (const item of resources) {
    if (!matchesResourceFilters(item, folderFilter, q, favoritesOnly)) continue;
    counts.all += 1;
    counts[classifySection(item)] += 1;
  }
  return counts;
}

const parseTimestamp = (iso: string): number => (Number.isNaN(Date.parse(iso)) ? 0 : Date.parse(iso));

export function filterAndSortResources(resources: ResourceItem[], section: ResourceSectionId, folderFilter: string, searchQuery: string, sortMode: ResourceSortMode, favoritesOnly: boolean): ResourceItem[] {
  const q = searchQuery.trim().toLowerCase();
  return resources
    .filter((item) => matchesResourceFilters(item, folderFilter, q, favoritesOnly) && (section === "all" || classifySection(item) === section))
    .sort((a, b) => {
      if (sortMode === "name") return a.title.localeCompare(b.title, "en", { sensitivity: "base" });
      if (sortMode === "kind") {
        const diff = RESOURCE_SECTION_INDEX[classifySection(a)] - RESOURCE_SECTION_INDEX[classifySection(b)];
        return diff !== 0 ? diff : a.title.localeCompare(b.title, "en", { sensitivity: "base" });
      }
      const timeDiff = parseTimestamp(b.updatedAt) - parseTimestamp(a.updatedAt);
      return timeDiff !== 0 ? timeDiff : a.title.localeCompare(b.title, "en", { sensitivity: "base" });
    });
}

export function isPdfMastheadLine(line: string): boolean {
  const t = line.trim();
  return t.length >= 6 && t.length <= 80 && /[A-Z]/.test(t) && t === t.toUpperCase() && !/^[#>*_`|-]/.test(t);
}

export function stripInlineMarkdown(text: string): string {
  return text.replace(/!\[([^\]]*)\]\([^)]+\)/g, "$1").replace(/\[([^\]]+)\]\([^)]+\)/g, "$1").replace(/\[\[([^\]\n]+)\]\]/g, "$1")
    .replace(/~~([^~\n]+)~~/g, "$1").replace(/\*\*([^*]+)\*\*/g, "$1").replace(/__([^_]+)__/g, "$1").replace(/\*([^*]+)\*/g, "$1")
    .replace(/`([^`]+)`/g, "$1").replace(/\s{2,}/g, " ").trim();
}

export const cleanFileTitle = (name: string): string => name.trim().replace(KNOWN_FILE_EXT_RE, "").replace(/[-_]+/g, " ").replace(/\s+/g, " ").trim() || "Untitled Resource";
export function formatByteSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 B";
  if (bytes < 1024) return `${Math.round(bytes)} B`;
  return bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
export const formatResourceShortDate = (iso: string): string => (Number.isNaN(Date.parse(iso)) ? "—" : new Date(Date.parse(iso)).toLocaleDateString("en-US", { month: "short", day: "numeric" }));

export function validateImportFile(file: File): ImportValidation {
  const name = file.name.trim();
  const mime = file.type.trim().toLowerCase();
  if (file.size === 0) return { ok: false, error: `"${name || "File"}" is empty (0 bytes).` };
  for (const entry of UNSUPPORTED_BINARY_ERRORS) if (entry.re.test(name)) return { ok: false, error: entry.msg };
  if (PDF_EXT_RE.test(name) || mime === "application/pdf") return { ok: true, kind: "pdf" };
  if (SHEET_EXT_RE.test(name) || mime.includes("csv") || mime.includes("tab-separated")) return { ok: true, kind: "spreadsheet" };
  if (SVG_EXT_RE.test(name) || mime.includes("svg")) return { ok: true, kind: "image" };
  if (RASTER_EXT_RE.test(name) || SUPPORTED_RASTER_MIME.test(mime)) return { ok: true, kind: "image" };
  if (NOTE_EXT_RE.test(name) || mime.startsWith("text/")) return { ok: true, kind: "note" };
  return { ok: false, error: `"${name || "File"}" isn't a supported format.` };
}

const estimateDataUrlBytes = (url: string): number => (url.indexOf(",") < 0 ? url.length : Math.floor(((url.length - url.indexOf(",") - 1) * 3) / 4));
const readFileAsDataUrl = (file: File): Promise<string> => new Promise((resolve, reject) => {
  const reader = new FileReader();
  reader.onload = () => resolve(typeof reader.result === "string" ? reader.result : "");
  reader.onerror = () => reject(new Error("Image read failed"));
  reader.readAsDataURL(file);
});

export async function downscaleRasterImage(file: File, maxBytes = MAX_RASTER_IMPORT_BYTES): Promise<string | null> {
  if (file.size <= maxBytes) return safeImageDataUrl(await readFileAsDataUrl(file)) ?? null;
  if (typeof document === "undefined" || typeof Image === "undefined" || typeof URL === "undefined") return null;
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image(); el.onload = () => resolve(el); el.onerror = () => reject(new Error("Decode failed")); el.src = objectUrl;
    });
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    for (const maxDim of [1920, 1440, 1024, 768]) {
      const scale = Math.min(1, maxDim / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
      canvas.width = Math.max(1, Math.round((img.naturalWidth || 1) * scale));
      canvas.height = Math.max(1, Math.round((img.naturalHeight || 1) * scale));
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      for (const q of [0.85, 0.72, 0.58]) {
        const out = canvas.toDataURL("image/jpeg", q);
        if (estimateDataUrlBytes(out) <= maxBytes) return safeImageDataUrl(out) ?? null;
      }
    }
    return null;
  } catch { return null; } finally { URL.revokeObjectURL(objectUrl); }
}

export function parseDroppedFileText(name: string, mimeType: string, text: string, folder = "Imported"): ResourceDraft | null {
  const title = cleanFileTitle(name);
  const lowerName = name.trim().toLowerCase();
  const lowerMime = mimeType.trim().toLowerCase();
  const targetFolder = folder.trim() || "Imported";
  const fileSizeLabel = formatByteSize(typeof TextEncoder !== "undefined" ? new TextEncoder().encode(text).length : text.length);

  if (SHEET_EXT_RE.test(lowerName) || lowerMime.includes("csv") || lowerMime.includes("tab-separated")) {
    const isTsv = lowerName.endsWith(".tsv") || lowerMime.includes("tab-separated");
    const sheet = parseCsvText(text) ?? { columns: ["Column 1"], rows: [] };
    return { title, kind: "spreadsheet", folder: targetFolder, tags: ["imported", isTsv ? "tsv" : "csv"], isFavorite: false, excerpt: computeSpreadsheetExcerpt(sheet, title), content: text.trim(), sheet, fileSizeLabel, mimeType: mimeType || (isTsv ? "text/tab-separated-values" : "text/csv") };
  }
  if (SVG_EXT_RE.test(lowerName) || lowerMime.includes("svg")) {
    const trimmed = text.trim();
    if (/^data:/i.test(trimmed) && !safeImageDataUrl(trimmed)) return null;
    const svgText = sanitizeSvgForDownload(trimmed);
    const imageDataUrl = svgText ? safeImageDataUrl(`data:image/svg+xml;utf8,${encodeURIComponent(svgText)}`) : undefined;
    if (!imageDataUrl) return null;
    return { title, kind: "image", folder: targetFolder, tags: ["imported", "svg"], isFavorite: false, excerpt: "Imported SVG diagram.", content: svgText, imageDataUrl, fileSizeLabel, mimeType: mimeType || "image/svg+xml" };
  }
  const content = text.replace(/\r\n?/g, "\n").trim();
  const isMd = /\.(?:md|markdown)$/i.test(lowerName) || lowerMime.includes("markdown");
  return { title, kind: "note", folder: targetFolder, tags: isMd ? ["imported", "markdown"] : ["imported"], isFavorite: false, excerpt: computeExcerpt(content, title), content: content || `# ${title}`, fileSizeLabel, mimeType: mimeType || (isMd ? "text/markdown" : "text/plain") };
}

export async function importFileAsResource(file: File, targetFolder: string): Promise<ImportFileResult> {
  const check = validateImportFile(file);
  if (!check.ok) return check;
  const folder = targetFolder.trim() || "Imported";
  if (check.kind === "pdf") {
    if (file.size > MAX_PDF_IMPORT_BYTES) return { ok: false, error: `"${file.name}" exceeds 10 MB PDF limit.` };
    const { pageCount, snippet } = inspectPdfBuffer(await file.arrayBuffer());
    return { ok: true, pdfBlob: file, draft: { title: cleanFileTitle(file.name), kind: "pdf", folder, tags: ["imported", "pdf"], isFavorite: false, excerpt: snippet, content: snippet, fileSizeLabel: formatByteSize(file.size), mimeType: file.type || "application/pdf", hasLocalPdfBlob: true, pdfPageCount: pageCount } };
  }
  if (check.kind === "image" && !SVG_EXT_RE.test(file.name) && !file.type.toLowerCase().includes("svg")) {
    const resized = file.size > MAX_RASTER_IMPORT_BYTES;
    const imageDataUrl = await downscaleRasterImage(file, MAX_RASTER_IMPORT_BYTES);
    if (!imageDataUrl) return { ok: false, error: `"${file.name}" could not be processed or exceeds 1 MB.` };
    return { ok: true, resized, draft: { title: cleanFileTitle(file.name), kind: "image", folder, tags: ["imported", "image"], isFavorite: false, excerpt: resized ? "Imported image (resized)." : "Imported image file.", content: file.name, imageDataUrl, fileSizeLabel: formatByteSize(resized ? estimateDataUrlBytes(imageDataUrl) : file.size), mimeType: /^data:(image\/[a-z0-9+.-]+);/i.exec(imageDataUrl)?.[1] ?? (file.type || "image/png") } };
  }
  if (file.size > MAX_RESOURCE_IMPORT_BYTES) return { ok: false, error: `"${file.name}" exceeds 2 MB.` };
  const draft = parseDroppedFileText(file.name, file.type, await file.text(), folder);
  return draft ? { ok: true, draft } : { ok: false, error: `"${file.name}" is empty or contains an invalid SVG.` };
}

export const readDroppedFileAsResource = async (file: File, targetFolder: string): Promise<ResourceDraft | null> => {
  const result = await importFileAsResource(file, targetFolder);
  return result.ok ? result.draft : null;
};
