import { useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { Upload, X } from "lucide-react";
import { PILL_VARIANTS, REDUCED_FADE } from "../../lib/motion";
import type { ResourceItem } from "../../types";
import { AnimatedBanner } from "../shared/AnimatedBanner";
import { AppSelect, type AppSelectOption } from "../shared/AppSelect";
import { ModalShell } from "../shared/ModalShell";
import { SlidingSegmentedControl, type SegmentedOption } from "../shared/SlidingSegmentedControl";
import {
  cleanFileTitle, formatByteSize, formatResourceKindLabel, importFileAsResource,
  RESOURCE_IMPORT_ACCEPT, validateImportFile, type ResourceDraft,
} from "./resourceHelpers";

export interface NewResourceModalProps {
  open: boolean;
  folders: string[];
  defaultFolder?: string;
  onClose: () => void;
  onCreate: (input: ResourceDraft, options?: { pdfBlob?: Blob; openInEdit?: boolean }) => ResourceItem | null;
}

type CreatableKind = "note" | "slides" | "spreadsheet";
type ModalKind = CreatableKind | "pdf" | "image";
const NEW_FOLDER_SENTINEL = "__new_folder__";

interface ImportedPayload {
  name: string;
  sizeLabel: string;
  resized?: boolean;
  pdfBlob?: Blob;
  data: ResourceDraft;
}

const TYPE_OPTIONS: ReadonlyArray<SegmentedOption<CreatableKind>> = [
  { id: "note", label: "Note" },
  { id: "slides", label: "Slides" },
  { id: "spreadsheet", label: "Spreadsheet" },
];

export function NewResourceModal({ open, folders, defaultFolder, onClose, onCreate }: NewResourceModalProps) {
  const titleInputRef = useRef<HTMLInputElement | null>(null);
  const customFolderRef = useRef<HTMLInputElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const wasOpenRef = useRef(false);
  const importSeqRef = useRef(0);
  const reduced = useReducedMotion();

  const existingFolders = useMemo(() => {
    const unique = Array.from(new Set(folders.map((f) => f.trim()).filter(Boolean)));
    return unique.length > 0 ? unique : ["General"];
  }, [folders]);

  const folderOptions = useMemo<ReadonlyArray<AppSelectOption<string>>>(
    () => [...existingFolders.map((f) => ({ value: f, label: f })), { value: NEW_FOLDER_SENTINEL, label: "+ New folder…" }],
    [existingFolders],
  );

  const [kind, setKind] = useState<ModalKind>("note");
  const [title, setTitle] = useState("");
  const [folder, setFolder] = useState(existingFolders[0]);
  const [customFolder, setCustomFolder] = useState("");
  const [imported, setImported] = useState<ImportedPayload | null>(null);
  const [fileBusy, setFileBusy] = useState(false);
  const [fileError, setFileError] = useState<string | null>(null);

  useEffect(() => {
    if (open && !wasOpenRef.current) {
      const initialFolder = defaultFolder && defaultFolder !== "all" && existingFolders.includes(defaultFolder)
        ? defaultFolder : existingFolders[0];
      setKind("note");
      setTitle("");
      setFolder(initialFolder);
      setCustomFolder("");
      setImported(null);
      setFileBusy(false);
      setFileError(null);
    }
    wasOpenRef.current = open;
  }, [open, defaultFolder, existingFolders]);

  const isCustomFolder = folder === NEW_FOLDER_SENTINEL;
  const resolvedFolder = (isCustomFolder ? customFolder.trim() : folder.trim()) || existingFolders[0];

  const handleKindChange = (next: ModalKind) => {
    setKind(next);
    setImported(null);
    setFileError(null);
  };

  const handleFolderSelect = (val: string) => {
    setFolder(val);
    if (val === NEW_FOLDER_SENTINEL) window.requestAnimationFrame(() => customFolderRef.current?.focus());
  };

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setFileError(null);

    const check = validateImportFile(file);
    if (!check.ok) { setFileError(check.error); return; }

    const seq = ++importSeqRef.current;
    setFileBusy(true);
    void importFileAsResource(file, resolvedFolder)
      .then((res) => {
        if (seq !== importSeqRef.current) return;
        setFileBusy(false);
        if (!res.ok) { setFileError(res.error); return; }
        if (res.draft.kind === "spreadsheet") setKind("spreadsheet");
        else if (res.draft.kind === "slides") setKind("slides");
        else if (res.draft.kind === "pdf") setKind("pdf");
        else if (res.draft.kind === "image") setKind("image");
        else setKind("note");
        setImported({
          name: file.name,
          sizeLabel: res.draft.fileSizeLabel ?? formatByteSize(file.size),
          resized: res.resized,
          pdfBlob: res.pdfBlob,
          data: res.draft,
        });
        setTitle((prev) => (prev.trim().length > 0 ? prev : cleanFileTitle(file.name)));
      })
      .catch(() => {
        if (seq !== importSeqRef.current) return;
        setFileBusy(false);
        setFileError("Could not read file.");
      });
  };

  const trimmedTitle = title.trim();
  const canSubmit = (trimmedTitle.length > 0 || imported !== null) && !fileBusy;

  const handleSubmit = (e?: FormEvent) => {
    e?.preventDefault();
    if (!canSubmit) { titleInputRef.current?.focus(); return; }
    const finalTitle = trimmedTitle || (imported ? cleanFileTitle(imported.name) : "Untitled");
    const base = { title: finalTitle, folder: resolvedFolder, tags: [] as string[], isFavorite: false };

    if (imported) {
      if (onCreate({ ...imported.data, ...base, tags: imported.data.tags, fileSizeLabel: imported.sizeLabel }, { pdfBlob: imported.pdfBlob })) onClose();
      return;
    }

    let created: ResourceItem | null = null;
    if (kind === "spreadsheet") {
      const sheet = { columns: ["Item", "Quantity", "Notes"], rows: [["", "", ""], ["", "", ""]] };
      created = onCreate({ ...base, kind: "spreadsheet", excerpt: `${sheet.rows.length} rows · ${sheet.columns.length} columns`, content: `${finalTitle} spreadsheet.`, sheet, mimeType: "text/csv" });
    } else if (kind === "slides") {
      const idBase = Date.now().toString(36);
      created = onCreate({
        ...base, kind: "slides", excerpt: "2-slide starter deck.", content: `${finalTitle} presentation deck.`,
        slides: [
          { id: `${idBase}-1`, title: finalTitle, bullets: ["Key point one", "Key point two"], footer: resolvedFolder },
          { id: `${idBase}-2`, title: "Next Steps", bullets: ["Summary takeaway"], footer: "2 / 2" },
        ],
        mimeType: "application/vnd.folio.slides",
      });
    } else {
      created = onCreate(
        { ...base, kind: "note", excerpt: "Blank note.", content: `# ${finalTitle}\n\n`, mimeType: "text/markdown" },
        { openInEdit: true },
      );
    }
    if (created) onClose();
  };

  const typeOptions = useMemo<ReadonlyArray<SegmentedOption<ModalKind>>>(
    () => (kind === "pdf" || kind === "image"
      ? [...TYPE_OPTIONS, { id: kind, label: kind === "pdf" ? "PDF" : "Image" }]
      : TYPE_OPTIONS),
    [kind],
  );
  const importedBadge = imported
    ? `${formatResourceKindLabel(imported.data.kind)}${imported.data.pdfPageCount ? ` · ${imported.data.pdfPageCount}p` : ""}${imported.resized ? " · resized" : ""}`
    : null;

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
          <div className="flex items-center justify-between gap-2">
            <span className="text-[12.5px] font-medium text-[var(--muted)]">Type</span>
            {importedBadge && <span className="text-[11.5px] font-medium text-[var(--accent)]">Imported: {importedBadge}</span>}
          </div>
          <SlidingSegmentedControl options={typeOptions} value={kind} onChange={handleKindChange} ariaLabel="Resource type" className="h-7 w-fit" buttonClassName="h-full px-3 py-0.5 text-[12.5px]" />
        </div>

        <label className="flex flex-col gap-1.5">
          <span className="text-[12.5px] font-medium text-[var(--muted)]">Title</span>
          <input ref={titleInputRef} type="text" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Untitled resource" className="js-field h-10 w-full rounded-xl px-3.5 text-[14px] text-[var(--fg)] placeholder:text-[var(--muted)]" />
        </label>

        <div className="flex flex-col gap-1.5">
          <span className="text-[12.5px] font-medium text-[var(--muted)]">Folder</span>
          <AppSelect value={folder} options={folderOptions} onChange={handleFolderSelect} ariaLabel="Folder" size="md" />
          {isCustomFolder && (
            <input ref={customFolderRef} type="text" value={customFolder} onChange={(e) => setCustomFolder(e.target.value)} placeholder="Enter folder name…" aria-label="New folder name" className="js-field h-9 w-full rounded-xl px-3.5 text-[13.5px] text-[var(--fg)] placeholder:text-[var(--muted)]" />
          )}
        </div>

        <div className="pt-1">
          <input ref={fileInputRef} type="file" accept={RESOURCE_IMPORT_ACCEPT} className="hidden" onChange={handleFileChange} />
          <div className="grid items-center">
            <AnimatePresence initial={false}>
              {imported ? (
                <motion.div key="imported-file-pill" variants={reduced ? REDUCED_FADE : PILL_VARIANTS} initial="initial" animate="animate" exit="exit" className="[grid-area:1/1] flex min-h-9 items-center justify-between gap-2 rounded-xl bg-[var(--surface-alt)] px-3 py-1.5 text-[13px]">
                  <span className="min-w-0 truncate font-medium text-[var(--fg)]">{imported.name}</span>
                  <div className="flex shrink-0 items-center gap-2">
                    <span className="tabular-nums text-[12px] text-[var(--muted)]">{imported.sizeLabel}</span>
                    <button type="button" onClick={() => { setImported(null); if (kind === "pdf" || kind === "image") setKind("note"); }} aria-label="Remove imported file" className="js-btn-ghost js-press flex h-6 w-6 cursor-pointer items-center justify-center rounded-md focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring-edge)]">
                      <X className="h-3.5 w-3.5" strokeWidth={2} />
                    </button>
                  </div>
                </motion.div>
              ) : (
                <motion.div key="import-file-trigger" variants={reduced ? REDUCED_FADE : PILL_VARIANTS} initial="initial" animate="animate" exit="exit" className="[grid-area:1/1]">
                  <button type="button" disabled={fileBusy} onClick={() => fileInputRef.current?.click()} className="js-btn-subtle js-press inline-flex h-9 cursor-pointer items-center gap-2 rounded-xl px-3 text-[13px] font-medium disabled:opacity-60 focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring-edge)]">
                    <Upload className="h-3.5 w-3.5" strokeWidth={1.9} />
                    <span>{fileBusy ? "Processing file…" : "Import file (.md, .txt, .csv, .svg, .pdf, image)"}</span>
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
