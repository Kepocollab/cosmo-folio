import { safeImageDataUrl } from "../../lib/themedSvg";
import type {
  ResourceItem,
  ResourceKind,
  ResourceSectionId,
  ResourceSortMode,
  SpreadsheetData,
} from "../../types";

export const RESOURCE_SECTIONS: ReadonlyArray<{ id: ResourceSectionId; label: string }> = [
  { id: "all", label: "All" },
  { id: "notes", label: "Notes" },
  { id: "docs", label: "PDF & Docs" },
  { id: "slides", label: "Slides" },
  { id: "spreadsheets", label: "Spreadsheets" },
  { id: "images", label: "Images" },
];

export const RESOURCE_SECTION_INDEX: Record<ResourceSectionId, number> = {
  all: 0, notes: 1, docs: 2, slides: 3, spreadsheets: 4, images: 5,
};

export const RESOURCE_TYPE_SECTIONS: ReadonlyArray<{
  id: Exclude<ResourceSectionId, "all">;
  title: string;
  kind: ResourceKind;
}> = [
  { id: "notes", title: "Notes", kind: "note" },
  { id: "docs", title: "PDF & Docs", kind: "pdf" },
  { id: "slides", title: "Slides", kind: "slides" },
  { id: "spreadsheets", title: "Spreadsheets", kind: "spreadsheet" },
  { id: "images", title: "Images", kind: "image" },
];

const KIND_TO_SECTION: Record<ResourceKind, Exclude<ResourceSectionId, "all">> = {
  note: "notes", pdf: "docs", slides: "slides", spreadsheet: "spreadsheets", image: "images",
};

const KIND_LABELS: Record<ResourceKind, string> = {
  note: "Note", pdf: "PDF", slides: "Slides", spreadsheet: "Spreadsheet", image: "Image",
};

const TEXT_IMPORT_EXT = /\.(?:md|markdown|txt|csv|svg)$/i;
const IMAGE_IMPORT_EXT = /\.(?:png|jpe?g|webp|gif)$/i;
const SUPPORTED_RASTER_MIME = /^image\/(?:png|jpeg|jpg|webp|gif)$/;
export const MAX_RESOURCE_IMPORT_BYTES = 2 * 1024 * 1024;
export const MAX_RASTER_IMPORT_BYTES = 1_000_000;

export function classifySection(item: ResourceItem): Exclude<ResourceSectionId, "all"> {
  return KIND_TO_SECTION[item.kind];
}

export function formatResourceKindLabel(kind: ResourceKind): string {
  return KIND_LABELS[kind];
}

export function collectFolders(resources: ResourceItem[]): string[] {
  const seen = new Set<string>();
  for (const item of resources) {
    const trimmed = item.folder.trim();
    if (trimmed) seen.add(trimmed);
  }
  return Array.from(seen).sort((a, b) => a.localeCompare(b, "en", { sensitivity: "base" }));
}

function matchesResourceFilters(
  item: ResourceItem,
  folderFilter: string,
  normalizedQuery: string,
  favoritesOnly: boolean
): boolean {
  if (favoritesOnly && !item.isFavorite) return false;
  if (folderFilter && folderFilter !== "all" && item.folder !== folderFilter) return false;
  if (!normalizedQuery) return true;
  const haystack = `${item.title}\0${item.folder}\0${item.excerpt}\0${item.content}\0${item.tags.join(" ")}\0${KIND_LABELS[item.kind]}`.toLowerCase();
  return haystack.includes(normalizedQuery);
}

export function computeSectionCounts(
  resources: ResourceItem[],
  folderFilter: string,
  searchQuery: string,
  favoritesOnly: boolean
): Record<ResourceSectionId, number> {
  const counts: Record<ResourceSectionId, number> = {
    all: 0, notes: 0, docs: 0, slides: 0, spreadsheets: 0, images: 0,
  };
  const q = searchQuery.trim().toLowerCase();
  for (const item of resources) {
    if (!matchesResourceFilters(item, folderFilter, q, favoritesOnly)) continue;
    counts.all += 1;
    counts[classifySection(item)] += 1;
  }
  return counts;
}

const parseTimestamp = (iso: string): number => {
  const ms = Date.parse(iso);
  return Number.isNaN(ms) ? 0 : ms;
};

export function filterAndSortResources(
  resources: ResourceItem[],
  section: ResourceSectionId,
  folderFilter: string,
  searchQuery: string,
  sortMode: ResourceSortMode,
  favoritesOnly: boolean
): ResourceItem[] {
  const q = searchQuery.trim().toLowerCase();
  const matched = resources.filter(
    (item) =>
      matchesResourceFilters(item, folderFilter, q, favoritesOnly) &&
      (section === "all" || classifySection(item) === section)
  );
  return matched.sort((a, b) => {
    if (sortMode === "name") return a.title.localeCompare(b.title, "en", { sensitivity: "base" });
    if (sortMode === "kind") {
      const rankDiff = RESOURCE_SECTION_INDEX[classifySection(a)] - RESOURCE_SECTION_INDEX[classifySection(b)];
      return rankDiff !== 0 ? rankDiff : a.title.localeCompare(b.title, "en", { sensitivity: "base" });
    }
    const timeDiff = parseTimestamp(b.updatedAt) - parseTimestamp(a.updatedAt);
    return timeDiff !== 0 ? timeDiff : a.title.localeCompare(b.title, "en", { sensitivity: "base" });
  });
}

export function isPdfMastheadLine(line: string): boolean {
  const trimmed = line.trim();
  return (
    trimmed.length >= 6 &&
    trimmed.length <= 80 &&
    /[A-Z]/.test(trimmed) &&
    trimmed === trimmed.toUpperCase() &&
    !/^[#>*_`|-]/.test(trimmed)
  );
}

export function stripInlineMarkdown(text: string): string {
  return text
    .replace(/!\[([^\]]*)\]\([^)]+\)/g, "$1")
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/\*\*([^*]+)\*\*/g, "$1")
    .replace(/__([^_]+)__/g, "$1")
    .replace(/\*([^*]+)\*/g, "$1")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/\s{2,}/g, " ")
    .trim();
}

export function cleanFileTitle(name: string): string {
  const cleaned = name.trim().replace(/\.[a-z0-9]{1,8}$/i, "").replace(/[-_]+/g, " ").replace(/\s+/g, " ").trim();
  return cleaned || "Untitled Resource";
}

export function formatByteSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "1 KB";
  if (bytes < 1024) return `${Math.round(bytes)} B`;
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function formatResourceShortDate(iso: string): string {
  const ms = Date.parse(iso);
  return Number.isNaN(ms) ? "—" : new Date(ms).toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

export function parseCsvText(raw: string): SpreadsheetData {
  const src = raw.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n");
  const records: string[][] = [];
  let row: string[] = [];
  let cur = "";
  let inQuotes = false;
  const pushRow = () => {
    row.push(cur.trim());
    if (row.some((cell) => cell !== "")) records.push(row);
    row = [];
    cur = "";
  };
  for (let i = 0; i < src.length; i += 1) {
    const ch = src[i];
    if (inQuotes) {
      if (ch === '"' && src[i + 1] === '"') { cur += '"'; i += 1; }
      else if (ch === '"') inQuotes = false;
      else cur += ch;
    } else if (ch === '"') {
      if (cur.trim() === "") cur = "";
      inQuotes = true;
    } else if (ch === ",") { row.push(cur.trim()); cur = ""; }
    else if (ch === "\n") pushRow();
    else cur += ch;
  }
  if (cur.length > 0 || row.length > 0) pushRow();
  if (records.length === 0) return { columns: ["Column 1"], rows: [] };
  const maxCols = Math.max(1, ...records.map((r) => r.length));
  const columns = Array.from({ length: maxCols }, (_, i) => records[0][i] || `Column ${i + 1}`);
  const rows = records.slice(1).map((r) => Array.from({ length: maxCols }, (_, i) => r[i] ?? ""));
  return { columns, rows };
}

const trimExcerpt = (text: string): string => (text.length > 140 ? `${text.slice(0, 137).trimEnd()}…` : text);

export function computeExcerpt(content: string, fallback = ""): string {
  let heading = "";
  for (const rawLine of content.replace(/\r\n?/g, "\n").split("\n")) {
    const t = rawLine.trim();
    if (!t || /^[-*_]{3,}$/.test(t) || t.startsWith("```")) continue;
    if (t.startsWith("#")) {
      if (!heading) heading = stripInlineMarkdown(t.replace(/^#+\s*/, "")).replace(/[`#*]+/g, "").trim();
      continue;
    }
    const clean = stripInlineMarkdown(t.replace(/^(?:[-*+]|\d+\.|>)\s+/, "")).replace(/[`*]+/g, "").trim();
    if (clean) return trimExcerpt(clean);
  }
  return heading ? trimExcerpt(heading) : fallback;
}

export function parseDroppedFileText(
  name: string,
  mimeType: string,
  text: string,
  folder = "Imported"
): Omit<ResourceItem, "id" | "createdAt" | "updatedAt"> | null {
  const title = cleanFileTitle(name);
  const lowerName = name.trim().toLowerCase();
  const lowerMime = mimeType.trim().toLowerCase();
  const targetFolder = folder.trim() || "Imported";
  const byteSize = typeof TextEncoder !== "undefined" ? new TextEncoder().encode(text).length : text.length;
  const fileSizeLabel = formatByteSize(byteSize);

  if (lowerName.endsWith(".csv") || lowerMime.includes("csv")) {
    const sheet = parseCsvText(text);
    const colPreview = sheet.columns.slice(0, 3).join(", ");
    const rowLabel = sheet.rows.length === 1 ? "1 row" : `${sheet.rows.length} rows`;
    return {
      title, kind: "spreadsheet", folder: targetFolder, tags: ["imported", "csv"], isFavorite: false,
      excerpt: colPreview ? `${rowLabel} · ${colPreview}` : rowLabel,
      content: text.trim(), sheet, fileSizeLabel, mimeType: mimeType || "text/csv",
    };
  }

  if (lowerName.endsWith(".svg") || lowerMime.includes("svg")) {
    const svgText = text.trim();
    if (!svgText) return null;
    const candidateUrl = /^data:/i.test(svgText) ? svgText : `data:image/svg+xml;utf8,${encodeURIComponent(svgText)}`;
    const imageDataUrl = safeImageDataUrl(candidateUrl);
    if (!imageDataUrl) return null;
    return {
      title, kind: "image", folder: targetFolder, tags: ["imported", "svg"], isFavorite: false,
      excerpt: "Imported SVG diagram.", content: svgText, imageDataUrl, fileSizeLabel,
      mimeType: mimeType || "image/svg+xml",
    };
  }

  const content = text.replace(/\r\n?/g, "\n").trim();
  const isMd = lowerName.endsWith(".md") || lowerName.endsWith(".markdown") || lowerMime.includes("markdown");
  return {
    title, kind: "note", folder: targetFolder, tags: isMd ? ["imported", "markdown"] : ["imported"],
    isFavorite: false, excerpt: computeExcerpt(content, title), content: content || `# ${title}`,
    fileSizeLabel, mimeType: mimeType || (isMd ? "text/markdown" : "text/plain"),
  };
}

export async function readDroppedFileAsResource(
  file: File,
  targetFolder: string
): Promise<Omit<ResourceItem, "id" | "createdAt" | "updatedAt"> | null> {
  const mime = file.type.toLowerCase();
  if (TEXT_IMPORT_EXT.test(file.name) || mime.startsWith("text/") || mime.includes("svg") || mime.includes("csv")) {
    if (file.size > MAX_RESOURCE_IMPORT_BYTES) return null;
    return parseDroppedFileText(file.name, file.type, await file.text(), targetFolder);
  }
  if (IMAGE_IMPORT_EXT.test(file.name) || SUPPORTED_RASTER_MIME.test(mime)) {
    if (file.size > MAX_RASTER_IMPORT_BYTES) return null;
    const rawUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(typeof reader.result === "string" ? reader.result : "");
      reader.onerror = () => reject(new Error("Image read failed"));
      reader.readAsDataURL(file);
    });
    const imageDataUrl = safeImageDataUrl(rawUrl);
    if (!imageDataUrl) return null;
    return {
      title: cleanFileTitle(file.name), kind: "image", folder: targetFolder, tags: ["imported", "image"],
      isFavorite: false, excerpt: "Imported image file.", content: file.name, imageDataUrl,
      fileSizeLabel: formatByteSize(file.size), mimeType: file.type || "image/png",
    };
  }
  return null;
}
