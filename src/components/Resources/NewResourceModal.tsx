import { useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent } from "react";
import { AnimatePresence, motion, useReducedMotion, type Variants } from "motion/react";
import { Upload, X } from "lucide-react";
import { PILL_VARIANTS } from "../../lib/motion";
import type { ResourceItem } from "../../types";
import { AnimatedBanner } from "../shared/AnimatedBanner";
import { AppSelect, type AppSelectOption } from "../shared/AppSelect";
import { ModalShell } from "../shared/ModalShell";
import { SlidingSegmentedControl, type SegmentedOption } from "../shared/SlidingSegmentedControl";
import { cleanFileTitle, formatByteSize, MAX_RESOURCE_IMPORT_BYTES, parseDroppedFileText } from "./resourceHelpers";

export interface NewResourceModalProps {
  open: boolean;
  folders: string[];
  onClose: () => void;
  onCreate: (input: Omit<ResourceItem, "id" | "createdAt" | "updatedAt">) => ResourceItem;
}

type CreatableKind = "note" | "slides" | "spreadsheet";

interface ImportedPayload {
  name: string;
  sizeLabel: string;
  data: Omit<ResourceItem, "id" | "createdAt" | "updatedAt">;
}

const REDUCED_PILL: Variants = {
  initial: { opacity: 0 },
  animate: { opacity: 1, transition: { duration: 0.11 } },
  exit: { opacity: 0, transition: { duration: 0.1 } },
};
const TYPE_OPTIONS: ReadonlyArray<SegmentedOption<CreatableKind>> = [
  { id: "note", label: "Note" },
  { id: "slides", label: "Slides" },
  { id: "spreadsheet", label: "Spreadsheet" },
];

export function NewResourceModal({ open, folders, onClose, onCreate }: NewResourceModalProps) {
  const titleInputRef = useRef<HTMLInputElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const wasOpenRef = useRef(false);
  const reduced = useReducedMotion();

  const folderOptions = useMemo<ReadonlyArray<AppSelectOption<string>>>(() => {
    const unique = Array.from(new Set(folders.map((f) => f.trim()).filter(Boolean)));
    return (unique.length > 0 ? unique : ["General"]).map((f) => ({ value: f, label: f }));
  }, [folders]);

  const [kind, setKind] = useState<CreatableKind>("note");
  const [title, setTitle] = useState("");
  const [folder, setFolder] = useState(folderOptions[0].value);
  const [imported, setImported] = useState<ImportedPayload | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);

  useEffect(() => {
    if (open && !wasOpenRef.current) {
      setKind("note");
      setTitle("");
      setFolder(folderOptions[0].value);
      setImported(null);
      setFileError(null);
    }
    wasOpenRef.current = open;
  }, [open, folderOptions]);

  const handleKindChange = (next: CreatableKind) => {
    setKind(next);
    if (imported?.data.kind === "image") setImported(null);
  };

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setFileError(null);
    if (file.size > MAX_RESOURCE_IMPORT_BYTES) { setFileError("File exceeds 2 MB."); return; }

    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === "string" ? reader.result : "";
      if (!result) { setFileError("Could not read file."); return; }
      const parsed = parseDroppedFileText(file.name, file.type, result, folder);
      if (!parsed) { setFileError("Unsupported or invalid SVG file."); return; }
      if (parsed.kind === "spreadsheet") setKind("spreadsheet");
      else if (parsed.kind === "note") setKind("note");
      setImported({ name: file.name, sizeLabel: formatByteSize(file.size), data: parsed });
      setTitle((prev) => (prev.trim().length > 0 ? prev : cleanFileTitle(file.name)));
    };
    reader.onerror = () => setFileError("Could not read file.");
    reader.readAsText(file);
  };

  const trimmedTitle = title.trim();
  const canSubmit = trimmedTitle.length > 0 || imported !== null;

  const handleSubmit = (e?: FormEvent) => {
    e?.preventDefault();
    if (!canSubmit) { titleInputRef.current?.focus(); return; }
    const finalTitle = trimmedTitle || (imported ? cleanFileTitle(imported.name) : "Untitled");
    const base = { title: finalTitle, folder, tags: [] as string[], isFavorite: false };

    if (imported?.data.kind === "image" && imported.data.imageDataUrl) {
      onCreate({ ...imported.data, ...base, fileSizeLabel: imported.sizeLabel });
    } else if (kind === "spreadsheet") {
      if (imported?.data.kind === "spreadsheet" && imported.data.sheet) {
        onCreate({ ...imported.data, ...base, fileSizeLabel: imported.sizeLabel });
      } else {
        const sheet = { columns: ["Item", "Quantity", "Notes"], rows: [["", "", ""], ["", "", ""]] };
        onCreate({ ...base, kind: "spreadsheet", excerpt: `${sheet.rows.length} rows · ${sheet.columns.length} columns`, content: `${finalTitle} spreadsheet.`, sheet, mimeType: "text/csv" });
      }
    } else if (kind === "slides") {
      const idBase = Date.now().toString(36);
      onCreate({
        ...base,
        kind: "slides",
        excerpt: "2-slide starter deck.",
        content: `${finalTitle} presentation deck.`,
        slides: [
          { id: `${idBase}-1`, title: finalTitle, bullets: ["Key point one", "Key point two"], footer: folder },
          { id: `${idBase}-2`, title: "Next Steps", bullets: ["Summary takeaway"], footer: "2 / 2" },
        ],
        mimeType: "application/vnd.folio.slides",
      });
    } else if (imported?.data.kind === "note") {
      onCreate({ ...imported.data, ...base, fileSizeLabel: imported.sizeLabel });
    } else {
      onCreate({ ...base, kind: "note", excerpt: "Blank note.", content: `# ${finalTitle}\n\n`, mimeType: "text/markdown" });
    }
    onClose();
  };

  return (
    <ModalShell
      open={open}
      title="New resource"
      onClose={onClose}
      maxWidthClassName="max-w-md"
      initialFocusRef={titleInputRef}
      footer={
        <>
          <button type="button" onClick={onClose} className="js-btn-ghost js-press h-9 cursor-pointer rounded-full px-4 text-[13.5px] font-medium focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring-edge)]">
            Cancel
          </button>
          <button type="button" onClick={() => handleSubmit()} disabled={!canSubmit} className="js-btn-primary js-press h-9 cursor-pointer rounded-full px-4 text-[13.5px] font-semibold disabled:cursor-not-allowed focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring-edge)]">
            Create
          </button>
        </>
      }
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="flex flex-col gap-1.5">
          <span className="text-[12.5px] font-medium text-[var(--muted)]">Type</span>
          <SlidingSegmentedControl options={TYPE_OPTIONS} value={kind} onChange={handleKindChange} ariaLabel="Resource type" className="h-7 w-fit" buttonClassName="h-full px-3 py-0.5 text-[12.5px]" />
        </div>

        <label className="flex flex-col gap-1.5">
          <span className="text-[12.5px] font-medium text-[var(--muted)]">Title</span>
          <input
            ref={titleInputRef}
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Untitled resource"
            className="js-field h-10 w-full rounded-xl px-3.5 text-[14px] text-[var(--fg)] placeholder:text-[var(--muted)]"
          />
        </label>

        <div className="flex flex-col gap-1.5">
          <span className="text-[12.5px] font-medium text-[var(--muted)]">Folder</span>
          <AppSelect value={folder} options={folderOptions} onChange={setFolder} ariaLabel="Folder" size="md" />
        </div>

        <div className="pt-1">
          <input ref={fileInputRef} type="file" accept=".md,.txt,.csv,.svg" className="hidden" onChange={handleFileChange} />
          <div className="grid items-center">
            <AnimatePresence initial={false}>
              {imported ? (
                <motion.div
                  key="imported-file-pill"
                  variants={reduced ? REDUCED_PILL : PILL_VARIANTS}
                  initial="initial"
                  animate="animate"
                  exit="exit"
                  className="[grid-area:1/1] flex min-h-9 items-center justify-between gap-2 rounded-xl bg-[var(--surface-alt)] px-3 py-1.5 text-[13px]"
                >
                  <span className="min-w-0 truncate font-medium text-[var(--fg)]">{imported.name}</span>
                  <div className="flex shrink-0 items-center gap-2">
                    <span className="tabular-nums text-[12px] text-[var(--muted)]">{imported.sizeLabel}</span>
                    <button type="button" onClick={() => setImported(null)} aria-label="Remove imported file" className="js-btn-ghost js-press flex h-6 w-6 cursor-pointer items-center justify-center rounded-md focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring-edge)]">
                      <X className="h-3.5 w-3.5" strokeWidth={2} />
                    </button>
                  </div>
                </motion.div>
              ) : (
                <motion.div
                  key="import-file-trigger"
                  variants={reduced ? REDUCED_PILL : PILL_VARIANTS}
                  initial="initial"
                  animate="animate"
                  exit="exit"
                  className="[grid-area:1/1]"
                >
                  <button type="button" onClick={() => fileInputRef.current?.click()} className="js-btn-subtle js-press inline-flex h-9 cursor-pointer items-center gap-2 rounded-xl px-3 text-[13px] font-medium focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring-edge)]">
                    <Upload className="h-3.5 w-3.5" strokeWidth={1.9} />
                    <span>Import file (.md, .txt, .csv, .svg)</span>
                  </button>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
          <AnimatedBanner show={Boolean(fileError)} bannerKey="new-res-err" role="alert" className="mt-1.5 text-[12px] text-[var(--danger)]">
            {fileError ?? ""}
          </AnimatedBanner>
        </div>
      </form>
    </ModalShell>
  );
}
