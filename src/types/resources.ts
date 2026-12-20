export type ResourceKind = "note" | "pdf" | "slides" | "spreadsheet" | "image";

export type ResourceSectionId =
  | "all"
  | "notes"
  | "docs"
  | "slides"
  | "spreadsheets"
  | "images";

export type ResourceSortMode = "recent" | "name" | "kind";

export interface SlideDeckItem {
  id: string;
  title: string;
  bullets: string[];
  footer?: string;
}

export interface SpreadsheetData {
  columns: string[];
  rows: string[][];
}

export interface ResourceItem {
  id: string;
  title: string;
  kind: ResourceKind;
  folder: string;
  tags: string[];
  isFavorite: boolean;
  updatedAt: string;
  createdAt: string;
  excerpt: string;
  content: string;
  slides?: SlideDeckItem[];
  sheet?: SpreadsheetData;
  imageDataUrl?: string;
  sourceMailId?: string;
  sourceAttachmentId?: string;
  linkedEventIds?: string[];
  fileSizeLabel?: string;
  mimeType?: string;
  hasLocalPdfBlob?: boolean;
  pdfPageCount?: number;
}
