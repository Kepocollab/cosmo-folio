import {
  downloadBlobFile,
  resolveImageExtension,
  serializeSheetToCsv,
} from "../../lib/workspaceBackup";
import { safeImageDataUrl, sanitizeSvgForDownload } from "../../lib/themedSvg";
import type { MailAttachment, ResourceItem } from "../../types";

const KIND_EXT: Record<ResourceItem["kind"], string> = {
  note: ".md",
  pdf: ".txt",
  slides: ".md",
  spreadsheet: ".csv",
  image: ".png",
};

const KIND_MIME: Record<ResourceItem["kind"], string> = {
  note: "text/markdown",
  pdf: "application/pdf",
  slides: "text/markdown",
  spreadsheet: "text/csv",
  image: "image/png",
};

/** Return true when a PDF attachment originated as a metadata-only `.eml` import placeholder. */
export function isEmlPdfPlaceholder(att: MailAttachment): boolean {
  return (
    att.resourceKind === "pdf" &&
    /Binary PDF content is not persisted via \.eml import/i.test(att.previewText)
  );
}

/** Trigger a safe local download for any mail attachment without raw HTML or unsafe URLs. */
export function downloadMailAttachment(att: MailAttachment): void {
  if (att.resourceKind === "spreadsheet" && att.sheet) {
    const csvName = /\.csv$/i.test(att.filename) ? att.filename : `${att.filename}.csv`;
    downloadBlobFile(csvName, serializeSheetToCsv(att.sheet), "text/csv;charset=utf-8");
    return;
  }
  if (att.resourceKind === "image" && att.imageDataUrl) {
    const safeUrl = safeImageDataUrl(att.imageDataUrl);
    if (!safeUrl) return;
    if (/^data:image\/svg\+xml;/i.test(safeUrl)) {
      const svgName = /\.svg$/i.test(att.filename) ? att.filename : `${att.filename}.svg`;
      downloadBlobFile(svgName, sanitizeSvgForDownload(safeUrl), "image/svg+xml;charset=utf-8");
      return;
    }
    if (typeof document === "undefined") return;
    const ext = resolveImageExtension(safeUrl, att.mimeType);
    const name = /\.[a-z0-9]{2,5}$/i.test(att.filename) ? att.filename : `${att.filename}.${ext}`;
    const anchor = document.createElement("a");
    anchor.href = safeUrl;
    anchor.download = name;
    anchor.style.display = "none";
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    return;
  }
  if (att.resourceKind === "slides" && att.slides?.length) {
    const text = att.slides
      .map((s, idx) => {
        const bullets = s.bullets.map((b) => `- ${b}`).join("\n");
        const footer = s.footer?.trim() ? `\n\n_${s.footer.trim()}_` : "";
        return `# ${idx + 1}. ${s.title}\n${bullets}${footer}`;
      })
      .join("\n\n");
    downloadBlobFile(`${att.filename}.md`, text, "text/markdown;charset=utf-8");
    return;
  }
  const mime = att.mimeType.startsWith("text/") ? `${att.mimeType};charset=utf-8` : "text/plain;charset=utf-8";
  const name = att.resourceKind === "pdf" && /\.pdf$/i.test(att.filename)
    ? `${att.filename}.txt`
    : att.filename;
  downloadBlobFile(name, att.previewText, mime);
}

/** Convert a workspace ResourceItem into an attachable MailAttachment snapshot. */
export function resourceToMailAttachment(resource: ResourceItem): MailAttachment {
  const safeBase = resource.title.trim().replace(/\s+/g, "-") || "resource";
  const hasExt = /\.[a-z0-9]{2,6}$/i.test(safeBase);
  const filename = hasExt ? safeBase : `${safeBase}${KIND_EXT[resource.kind]}`;
  const sizeLabel =
    resource.fileSizeLabel ??
    `${Math.max(1, Math.round((resource.content.length || resource.excerpt.length || 512) / 1024))} KB`;
  return {
    id: `att-res-${resource.id}`,
    filename,
    mimeType: resource.mimeType ?? KIND_MIME[resource.kind],
    sizeLabel,
    resourceKind: resource.kind,
    previewText: resource.content || resource.excerpt || resource.title,
    sheet: resource.sheet ? structuredClone(resource.sheet) : undefined,
    slides: resource.slides ? structuredClone(resource.slides) : undefined,
    imageDataUrl: safeImageDataUrl(resource.imageDataUrl),
  };
}
