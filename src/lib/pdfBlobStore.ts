const DB_NAME = "folio-pdf-blobs";
const DB_VERSION = 1;
const STORE_NAME = "pdfs";
const MAX_SNIPPET_SCAN_BYTES = 2_000_000;
const PDF_PAGE_RE = /\/Type\s*\/Page\b(?!s)/g;
const PDF_LITERAL_RE = /\(([^()\\]{4,160})\)/g;
const PRINTABLE_TEXT_RE = /[A-Za-z]{3,}/;

function openPdfDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === "undefined") return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) db.createObjectStore(STORE_NAME);
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
      req.onblocked = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function savePdfBlob(id: string, blob: Blob): Promise<boolean> {
  const db = await openPdfDb();
  if (!db) return false;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, "readwrite");
      tx.objectStore(STORE_NAME).put(blob, id);
      tx.oncomplete = () => { db.close(); resolve(true); };
      tx.onerror = () => { db.close(); resolve(false); };
      tx.onabort = () => { db.close(); resolve(false); };
    } catch {
      db.close();
      resolve(false);
    }
  });
}

export async function getPdfBlob(id: string): Promise<Blob | null> {
  const db = await openPdfDb();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, "readonly");
      const req = tx.objectStore(STORE_NAME).get(id);
      req.onsuccess = () => {
        const value: unknown = req.result;
        resolve(typeof Blob !== "undefined" && value instanceof Blob ? value : null);
      };
      req.onerror = () => resolve(null);
      tx.oncomplete = () => db.close();
      tx.onerror = () => db.close();
      tx.onabort = () => db.close();
    } catch {
      db.close();
      resolve(null);
    }
  });
}

export async function deletePdfBlob(id: string): Promise<void> {
  const db = await openPdfDb();
  if (!db) return;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, "readwrite");
      tx.objectStore(STORE_NAME).delete(id);
      tx.oncomplete = () => { db.close(); resolve(); };
      tx.onerror = () => { db.close(); resolve(); };
      tx.onabort = () => { db.close(); resolve(); };
    } catch {
      db.close();
      resolve();
    }
  });
}

function decodeLatin1(bytes: Uint8Array): string {
  if (typeof TextDecoder !== "undefined") {
    try { return new TextDecoder("latin1").decode(bytes); } catch { /* fallback below */ }
  }
  let out = "";
  const chunk = 8192;
  for (let i = 0; i < bytes.length; i += chunk) {
    out += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return out;
}

/** Count pages and pull a short readable ASCII snippet from an uploaded PDF buffer. */
export function inspectPdfBuffer(buffer: ArrayBuffer): { pageCount: number; snippet: string } {
  const bytes = new Uint8Array(buffer);
  const fullText = decodeLatin1(bytes);
  const matches = fullText.match(PDF_PAGE_RE);
  const pageCount = Math.max(1, matches ? matches.length : 1);

  const scanText = bytes.length > MAX_SNIPPET_SCAN_BYTES ? fullText.slice(0, MAX_SNIPPET_SCAN_BYTES) : fullText;
  const parts: string[] = [];
  let match: RegExpExecArray | null;
  PDF_LITERAL_RE.lastIndex = 0;
  while ((match = PDF_LITERAL_RE.exec(scanText)) !== null && parts.join(" ").length < 220) {
    const candidate = match[1].replace(/[^\x20-\x7E]+/g, " ").replace(/\s+/g, " ").trim();
    if (candidate.length >= 4 && PRINTABLE_TEXT_RE.test(candidate)) {
      parts.push(candidate);
    }
  }
  const joined = parts.join(" ").slice(0, 200).trim();
  const snippet = joined || `Uploaded PDF document (${pageCount} page${pageCount === 1 ? "" : "s"}).`;
  return { pageCount, snippet };
}
