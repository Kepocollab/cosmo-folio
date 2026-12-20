import type { MailAttachment, MailMessage } from "../types";
import { parseCsvText } from "./csvHelpers";
import { inspectPdfBuffer } from "./pdfBlobStore";
import { safeImageDataUrl, sanitizeSvgForDownload } from "./themedSvg";

const HEADER_LINE_RE = /^[A-Za-z][A-Za-z0-9-]*:\s*/;
const INLINE_HEADER_RE = /^(?:subject|from|to|date|cc|reply-to):\s*/i;
const ENCODED_WORD_RE = /=\?([^?]+)\?([BQ])\?([^?]*)\?=/gi;
const RASTER_MIMES = new Set(["image/png", "image/jpeg", "image/jpg", "image/webp", "image/gif"]);

function bytesToText(bytes: Uint8Array, charset = "utf-8"): string {
  const norm = charset.trim().toLowerCase();
  const label = norm === "latin1" || norm === "iso-8859-1" || norm === "windows-1252" ? "iso-8859-1" : "utf-8";
  if (typeof TextDecoder !== "undefined") {
    try { return new TextDecoder(label).decode(bytes); } catch { /* fallback */ }
  }
  return Array.from(bytes, (b) => String.fromCharCode(b)).join("");
}

function decodeQuotedPrintableBytes(input: string): Uint8Array {
  const unfolded = input.replace(/=\r?\n/g, "");
  const out: number[] = [];
  for (let i = 0; i < unfolded.length; i += 1) {
    if (unfolded[i] === "=" && i + 2 < unfolded.length && /^[0-9a-fA-F]{2}$/.test(unfolded.slice(i + 1, i + 3))) {
      out.push(parseInt(unfolded.slice(i + 1, i + 3), 16));
      i += 2;
    } else out.push(unfolded.charCodeAt(i) & 0xff);
  }
  return new Uint8Array(out);
}

function decodeBase64Bytes(input: string): Uint8Array {
  try { return Uint8Array.from(atob(input.replace(/\s+/g, "")), (ch) => ch.charCodeAt(0)); }
  catch { return new Uint8Array(); }
}

const decodeMimeWords = (value: string): string =>
  value.replace(/(\?=)\s+(=\?)/g, "$1$2").replace(ENCODED_WORD_RE, (_m, cs: string, enc: string, data: string) =>
    enc.toUpperCase() === "B" ? bytesToText(decodeBase64Bytes(data), cs) : bytesToText(decodeQuotedPrintableBytes(data.replace(/_/g, " ")), cs),
  );

function parseHeaders(headerBlock: string): Map<string, string> {
  const map = new Map<string, string>();
  for (const line of headerBlock.replace(/\r?\n[ \t]+/g, " ").split(/\r?\n/)) {
    const colon = line.indexOf(":");
    if (colon <= 0) continue;
    const key = line.slice(0, colon).trim().toLowerCase();
    if (!map.has(key)) map.set(key, decodeMimeWords(line.slice(colon + 1).trim()));
  }
  return map;
}

function extractParam(headerVal: string | undefined, param: string): string | undefined {
  if (!headerVal) return undefined;
  const match = new RegExp(`(?:^|;)\\s*${param}\\s*=\\s*(?:"([^"]*)"|([^;\\s]+))`, "i").exec(headerVal);
  return match ? decodeMimeWords((match[1] ?? match[2] ?? "").trim()) : undefined;
}

function parseAddress(raw: string | undefined, fallbackName: string, fallbackEmail: string): { name: string; email: string } {
  if (!raw) return { name: fallbackName, email: fallbackEmail };
  const angle = /^\s*"?([^"<]*?)"?\s*<([^>]+)>\s*$/.exec(raw);
  if (angle) {
    const email = angle[2].trim();
    return { name: angle[1].trim() || email.split("@")[0] || fallbackName, email };
  }
  const trimmed = raw.trim();
  return trimmed.includes("@") ? { name: trimmed.split("@")[0] || fallbackName, email: trimmed } : { name: trimmed || fallbackName, email: fallbackEmail };
}

const formatByteSize = (n: number): string => (n < 1024 ? "<1 KB" : n < 1048576 ? `${Math.max(1, Math.round(n / 1024))} KB` : `${(n / 1048576).toFixed(1)} MB`);

function decodePartBytes(body: string, transferEncoding: string): Uint8Array {
  const enc = transferEncoding.trim().toLowerCase();
  if (enc === "base64") return decodeBase64Bytes(body);
  return enc === "quoted-printable" ? decodeQuotedPrintableBytes(body) : new TextEncoder().encode(body);
}

const stripHtmlToText = (html: string): string =>
  html.replace(/<(style|script)\b[^>]*>[\s\S]*?<\/\1>/gi, "").replace(/<br\s*\/?>/gi, "\n").replace(/<\/p>/gi, "\n\n")
    .replace(/<[^>]+>/g, "").replace(/&nbsp;/gi, " ").replace(/&amp;/gi, "&").replace(/&lt;/gi, "<").replace(/&gt;/gi, ">").replace(/&quot;/gi, '"').trim();

function splitHeaderAndBody(rawPart: string): { headers: Map<string, string>; body: string } {
  const sep = /\r?\n\r?\n/.exec(rawPart);
  return sep ? { headers: parseHeaders(rawPart.slice(0, sep.index)), body: rawPart.slice(sep.index + sep[0].length) } : { headers: new Map(), body: rawPart };
}

function buildAttachment(headers: Map<string, string>, body: string, mime: string, filename: string, createId: (prefix: string) => string): MailAttachment | null {
  const enc = headers.get("content-transfer-encoding") ?? "";
  const charset = extractParam(headers.get("content-type"), "charset") ?? "utf-8";
  const bytes = decodePartBytes(body, enc);
  const lower = filename.toLowerCase();
  const sizeLabel = formatByteSize(bytes.byteLength);
  if (mime === "text/csv" || lower.endsWith(".csv")) {
    const text = bytesToText(bytes, charset);
    return { id: createId("att-import"), filename, mimeType: "text/csv", sizeLabel, resourceKind: "spreadsheet", previewText: text.slice(0, 1200), sheet: parseCsvText(text) ?? undefined };
  }
  if (mime === "image/svg+xml" || lower.endsWith(".svg")) {
    const url = safeImageDataUrl(`data:image/svg+xml;utf8,${encodeURIComponent(sanitizeSvgForDownload(bytesToText(bytes, charset)))}`);
    return url ? { id: createId("att-import"), filename, mimeType: "image/svg+xml", sizeLabel, resourceKind: "image", previewText: "SVG diagram attachment.", imageDataUrl: url } : null;
  }
  if (RASTER_MIMES.has(mime)) {
    const b64 = enc.trim().toLowerCase() === "base64" ? body.replace(/\s+/g, "") : btoa(Array.from(bytes, (b) => String.fromCharCode(b)).join(""));
    const url = safeImageDataUrl(`data:${mime === "image/jpg" ? "image/jpeg" : mime};base64,${b64}`);
    return url ? { id: createId("att-import"), filename, mimeType: mime, sizeLabel, resourceKind: "image", previewText: "Image attachment.", imageDataUrl: url } : null;
  }
  if (mime === "application/pdf" || lower.endsWith(".pdf")) {
    const copy = new Uint8Array(bytes.byteLength);
    copy.set(bytes);
    const info = inspectPdfBuffer(copy.buffer);
    const pageLabel = `${info.pageCount} page${info.pageCount === 1 ? "" : "s"}`;
    const hasExtractedText = !info.snippet.startsWith("Uploaded PDF document (");
    const note = `PDF attachment (${pageLabel}, ${sizeLabel}). (Binary PDF content is not persisted via .eml import — upload the .pdf file directly in Resources.)`;
    return {
      id: createId("att-import"),
      filename,
      mimeType: "application/pdf",
      sizeLabel,
      resourceKind: "pdf",
      previewText: hasExtractedText ? `${info.snippet}\n\n${note}` : note,
    };
  }
  if (mime.startsWith("text/") || lower.endsWith(".md") || lower.endsWith(".txt")) {
    return { id: createId("att-import"), filename, mimeType: mime || "text/plain", sizeLabel, resourceKind: "note", previewText: bytesToText(bytes, charset).replace(/\r\n/g, "\n").trim().slice(0, 2000) };
  }
  return null;
}

function collectParts(rawPart: string, plainTexts: string[], htmlTexts: string[], attachments: MailAttachment[], createId: (prefix: string) => string, depth = 0): void {
  if (depth > 4) return;
  const { headers, body } = splitHeaderAndBody(rawPart);
  const contentType = headers.get("content-type") ?? "text/plain";
  const mime = contentType.split(";")[0].trim().toLowerCase() || "text/plain";
  const disposition = headers.get("content-disposition") ?? "";
  const filename = extractParam(disposition, "filename") ?? extractParam(contentType, "name");
  if (mime.startsWith("multipart/")) {
    const boundary = extractParam(contentType, "boundary");
    if (!boundary) return;
    const escaped = boundary.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const withoutEpilogue = body.split(new RegExp(`--${escaped}--(?:\\r?\\n|$)`))[0] ?? body;
    const chunks = withoutEpilogue.split(new RegExp(`--${escaped}(?=\\r?\\n|$)`));
    for (let i = 1; i < chunks.length; i += 1) {
      const piece = chunks[i].replace(/^\r?\n/, "").replace(/\r?\n$/, "");
      if (piece.trim()) collectParts(piece, plainTexts, htmlTexts, attachments, createId, depth + 1);
    }
    return;
  }
  if (/^attachment\b/i.test(disposition.trim()) || Boolean(filename) || (mime !== "text/plain" && mime !== "text/html")) {
    const att = buildAttachment(headers, body, mime, filename || `attachment-${attachments.length + 1}.txt`, createId);
    if (att) attachments.push(att);
    return;
  }
  const decoded = bytesToText(decodePartBytes(body, headers.get("content-transfer-encoding") ?? ""), extractParam(contentType, "charset") ?? "utf-8").replace(/\r\n/g, "\n").trim();
  if (mime === "text/plain" && decoded) plainTexts.push(decoded);
  else if (mime === "text/html" && decoded) htmlTexts.push(stripHtmlToText(decoded));
}

/** Parse a pasted raw email or full RFC 5322 `.eml` payload into a `MailMessage` without store dependencies. */
export function parseEmlToMailMessage(raw: string, accountId: string, createId: (prefix: string) => string): MailMessage | null {
  if (!raw || typeof raw !== "string") return null;
  const trimmed = raw.replace(/^\uFEFF/, "").trim();
  if (!trimmed) return null;
  const lines = trimmed.split(/\r?\n/);
  const firstLine = lines[0] ?? "";
  let headers = new Map<string, string>();
  let body = trimmed;
  let useMultipartParse = false;
  if (HEADER_LINE_RE.test(firstLine) && /\r?\n\r?\n/.test(trimmed)) {
    ({ headers, body } = splitHeaderAndBody(trimmed));
    useMultipartParse = true;
  } else if (INLINE_HEADER_RE.test(firstLine)) {
    let idx = 0;
    const headerLines: string[] = [];
    while (idx < lines.length && (INLINE_HEADER_RE.test(lines[idx]) || /^[ \t]+/.test(lines[idx]))) headerLines.push(lines[idx++]);
    headers = parseHeaders(headerLines.join("\n"));
    body = lines.slice(idx).join("\n").trim();
  }
  const plainTexts: string[] = [];
  const htmlTexts: string[] = [];
  const attachments: MailAttachment[] = [];
  if (useMultipartParse) collectParts(trimmed, plainTexts, htmlTexts, attachments, createId, 0);
  else plainTexts.push(body.replace(/\r\n/g, "\n").trim());

  const resolvedBody = (plainTexts.join("\n\n").trim() || htmlTexts.join("\n\n").trim() || body.trim()).trim();
  const from = parseAddress(headers.get("from"), "External Sender", "sender@example.com");
  const to = parseAddress(headers.get("to"), "You", "student@campus.edu");
  const subject = headers.get("subject")?.trim() || (resolvedBody.split(/\r?\n/)[0] ?? "Imported email").slice(0, 72).trim() || "Imported email";
  const parsedDate = headers.get("date") ? Date.parse(headers.get("date") ?? "") : Number.NaN;
  const dateIso = Number.isNaN(parsedDate) ? new Date().toISOString() : new Date(parsedDate).toISOString();
  const finalBody = resolvedBody || subject;
  return {
    id: createId("mail-import"), accountId, fromName: from.name, fromEmail: from.email, toEmail: to.email, subject,
    dateIso, preview: finalBody.replace(/\s+/g, " ").slice(0, 140), body: finalBody,
    isUnread: true, isStarred: false, isArchived: false, labels: ["Imported"], attachments, thread: [],
  };
}

const MBOX_SEPARATOR_RE = /^From \S+ +(?:Mon|Tue|Wed|Thu|Fri|Sat|Sun)\s+[A-Z][a-z]{2}\s+\d{1,2}\s+\d{2}:\d{2}(?::\d{2})?.*\d{4}\r?$/m;
const MBOX_SPLIT_RE = /^From \S+ +(?:Mon|Tue|Wed|Thu|Fri|Sat|Sun)\s+[A-Z][a-z]{2}\s+\d{1,2}\s+\d{2}:\d{2}(?::\d{2})?.*\d{4}\r?\n/m;

/** Split an `.mbox` mailbox dump (or single `.eml`) into parsed `MailMessage[]`. */
export function parseMailboxTextToMessages(
  raw: string,
  accountId: string,
  createId: (prefix: string) => string,
): MailMessage[] {
  if (!raw || typeof raw !== "string") return [];
  const normalized = raw.replace(/^\uFEFF/, "").trim();
  if (!normalized) return [];
  if (!normalized.startsWith("From ") || !MBOX_SEPARATOR_RE.test(normalized)) {
    const single = parseEmlToMailMessage(normalized, accountId, createId);
    return single ? [single] : [];
  }
  const chunks = normalized.split(MBOX_SPLIT_RE).map((part) => part.trim()).filter(Boolean);
  const out: MailMessage[] = [];
  for (const chunk of chunks) {
    const msg = parseEmlToMailMessage(chunk, accountId, createId);
    if (msg) out.push(msg);
  }
  return out;
}
