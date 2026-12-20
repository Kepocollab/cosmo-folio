import { useEffect, useState } from "react";
import { Download, ExternalLink, FileType, Image as ImageIcon } from "lucide-react";
import { getPdfBlob } from "../../lib/pdfBlobStore";
import { themeAwareSvgUrl, useIsDarkTheme } from "../../lib/themedSvg";
import { slugifyFilename } from "../../lib/workspaceBackup";
import type { ResourceItem } from "../../types";

export function useLocalPdfObjectUrl(resource: ResourceItem | null) {
  const [pdfUrl, setPdfUrl] = useState<string | null>(null);
  const [pdfMissing, setPdfMissing] = useState(false);

  useEffect(() => {
    setPdfUrl(null);
    setPdfMissing(false);
    if (!resource || resource.kind !== "pdf" || !resource.hasLocalPdfBlob) return;
    let alive = true;
    let createdUrl: string | null = null;
    void getPdfBlob(resource.id).then((blob) => {
      if (!alive) return;
      if (!blob) { setPdfMissing(true); return; }
      createdUrl = URL.createObjectURL(blob);
      setPdfUrl(createdUrl);
    });
    return () => {
      alive = false;
      if (createdUrl) URL.revokeObjectURL(createdUrl);
    };
  }, [resource?.id, resource?.kind, resource?.hasLocalPdfBlob]);

  return { pdfUrl, pdfMissing };
}

export function ResourcePdfBanner({
  resource, docLabel, pdfUrl, pdfMissing,
}: { resource: ResourceItem; docLabel?: string; pdfUrl: string | null; pdfMissing: boolean }) {
  return (
    <div className="mx-auto mb-5 flex w-full max-w-[68ch] flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--line)] bg-[var(--surface)] px-4 py-3 shadow-[var(--shadow-card)]">
      <div className="flex min-w-0 items-center gap-2.5 text-[13px] font-medium text-[var(--fg)]">
        <FileType className="h-4 w-4 shrink-0 text-[var(--accent)]" strokeWidth={1.8} />
        <span className="truncate">{docLabel}{resource.fileSizeLabel ? ` · ${resource.fileSizeLabel}` : ""}</span>
      </div>
      {pdfUrl ? (
        <div className="flex items-center gap-2">
          <a href={pdfUrl} target="_blank" rel="noopener noreferrer" className="js-btn-primary js-press inline-flex h-8 items-center gap-1.5 rounded-full px-3.5 text-[12.5px] font-semibold focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring-edge)]">
            <ExternalLink className="h-3.5 w-3.5" strokeWidth={2} />
            <span>Open PDF</span>
          </a>
          <a href={pdfUrl} download={`${slugifyFilename(resource.title, "document")}.pdf`} className="js-btn-subtle js-press inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-[12.5px] font-medium focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring-edge)]">
            <Download className="h-3.5 w-3.5" strokeWidth={1.85} />
            <span>Download .pdf</span>
          </a>
        </div>
      ) : pdfMissing ? (
        <span className="text-[12px] text-[var(--muted)]">Binary unavailable on this device — showing extracted text.</span>
      ) : (
        <span className="text-[12px] text-[var(--muted)]">Loading PDF…</span>
      )}
    </div>
  );
}

export function ResourceImageViewer({ resource }: { resource: ResourceItem }) {
  const isDark = useIsDarkTheme();
  const [failedImageUrl, setFailedImageUrl] = useState<string | null>(null);

  useEffect(() => { setFailedImageUrl(null); }, [resource.id]);

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col items-center gap-4">
      <div className="js-media-frame w-full overflow-hidden rounded-2xl bg-[var(--surface)] p-2.5">
        {resource.imageDataUrl && failedImageUrl !== resource.imageDataUrl ? (
          <img
            src={themeAwareSvgUrl(resource.imageDataUrl, isDark)}
            alt={resource.title}
            onError={() => setFailedImageUrl(resource.imageDataUrl ?? null)}
            className="mx-auto max-h-[calc(100vh-12rem)] w-auto max-w-full rounded-[6px] object-contain"
          />
        ) : (
          <div className="flex h-64 flex-col items-center justify-center gap-2 rounded-[6px] bg-[var(--surface-alt)] text-[14px] text-[var(--muted)]">
            <ImageIcon className="h-6 w-6 text-[var(--muted)]/80" strokeWidth={1.65} />
            <span>{resource.imageDataUrl ? "Could not load image preview." : "No image preview available."}</span>
          </div>
        )}
      </div>
      {resource.content && <p className="max-w-[68ch] text-center text-[14px] leading-[1.6] text-[var(--muted)]">{resource.content}</p>}
    </div>
  );
}
