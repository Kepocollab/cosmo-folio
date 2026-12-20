import { useEffect, useState } from "react";

const SAFE_IMAGE_DATA_RE = /^data:image\/(?:png|jpeg|jpg|webp|gif|svg\+xml);(?:utf8,|base64,)/i;
const BUILTIN_SVG_PREFIX = "data:image/svg+xml;utf8,";
const BUILTIN_SVG_MARKER = 'font-family="system-ui,-apple-system,sans-serif"';
const LIGHT_TO_DARK_HEX: Readonly<Record<string, string>> = {
  "#f5f5f7": "#000000", "#ffffff": "#161617", "#d2d2d7": "#2c2c2e", "#e5e5ea": "#2c2c2e",
  "#ececf0": "#242428", "#1d1d1f": "#f5f5f7", "#5e5e63": "#98989f", "#0066cc": "#2997ff",
  "#ebf3fc": "#13263b", "#42678c": "#8cc2ff", "#0b6e4b": "#30d158", "#eef6f2": "#0f291e",
  "#3b6d59": "#7ce2a4", "#b0b0b8": "#55555c",
};
const HEX_TOKEN_RE = /#(?:f5f5f7|ffffff|d2d2d7|e5e5ea|ececf0|1d1d1f|5e5e63|0066cc|ebf3fc|42678c|0b6e4b|eef6f2|3b6d59|b0b0b8)\b/gi;
const ENTITY_MAP: Readonly<Record<string, string>> = { lt: "<", gt: ">", quot: '"', apos: "'", amp: "&" };
const ALLOWED_TAGS: Readonly<Record<string, string>> = Object.fromEntries(
  "svg g path rect circle ellipse line polyline polygon text tspan defs linearGradient radialGradient stop clipPath title desc"
    .split(" ").map((tag) => [tag.toLowerCase(), tag]),
);
const ALLOWED_ATTRS: Readonly<Record<string, string>> = Object.fromEntries(
  "viewBox xmlns width height x y x1 y1 x2 y2 cx cy r rx ry d points fill fill-opacity fill-rule stroke stroke-width stroke-linecap stroke-linejoin stroke-dasharray stroke-opacity opacity transform font-family font-size font-weight text-anchor dominant-baseline offset stop-color stop-opacity id clip-path gradientUnits preserveAspectRatio"
    .split(" ").map((attr) => [attr.toLowerCase(), attr]),
);
const TEXT_TAGS = new Set(["text", "tspan", "title", "desc"]);
const BLOCKED_SUBTREE_TAGS = new Set([
  "script", "foreignobject", "style", "animate", "set", "use",
  "animatetransform", "animatemotion", "iframe", "object", "embed", "noscript", "template",
]);
const UNSAFE_PROTOCOL_RE = /(?:javascript|vbscript)\s*:|data\s*:\s*text\/html|expression\s*\(/i;
const SAFE_ID_RE = /^[A-Za-z_][\w-]{0,63}$/;
const SAFE_LOCAL_URL_RE = /^['"]?#[A-Za-z_][\w-]{0,63}['"]?$/;
const SAFE_CLIP_PATH_RE = /^(?:none|url\(\s*['"]?#[A-Za-z_][\w-]{0,63}['"]?\s*\))$/i;

export function safeImageDataUrl(raw: unknown): string | undefined {
  if (typeof raw !== "string") return undefined;
  const trimmed = raw.trim();
  return SAFE_IMAGE_DATA_RE.test(trimmed) ? trimmed : undefined;
}

export function themeAwareSvgUrl(url: string | undefined, isDark: boolean): string | undefined {
  const safe = safeImageDataUrl(url);
  if (!safe || !isDark || !safe.startsWith(BUILTIN_SVG_PREFIX)) return safe;
  try {
    const decoded = decodeURIComponent(safe.slice(BUILTIN_SVG_PREFIX.length));
    if (!decoded.includes(BUILTIN_SVG_MARKER)) return safe;
    const themed = decoded.replace(HEX_TOKEN_RE, (m) => LIGHT_TO_DARK_HEX[m.toLowerCase()] ?? m);
    return `${BUILTIN_SVG_PREFIX}${encodeURIComponent(themed)}`;
  } catch { return safe; }
}

function decodeSvgSource(input: string): string {
  const trimmed = input.trim();
  const utf8Match = /^data:image\/svg\+xml;utf8,/i.exec(trimmed);
  if (utf8Match) {
    const payload = trimmed.slice(utf8Match[0].length);
    try { return decodeURIComponent(payload); } catch { return payload; }
  }
  const b64Match = /^data:image\/svg\+xml;base64,/i.exec(trimmed);
  if (b64Match) {
    try {
      const bin = atob(trimmed.slice(b64Match[0].length).replace(/\s+/g, ""));
      const bytes = Uint8Array.from(bin, (ch) => ch.charCodeAt(0));
      return typeof TextDecoder !== "undefined" ? new TextDecoder().decode(bytes) : bin;
    } catch { return ""; }
  }
  return trimmed;
}

function decodeEntities(input: string): string {
  let out = input;
  for (let i = 0; i < 3; i += 1) {
    const next = out
      .replace(/&#x([0-9a-f]+);?/gi, (_m, h: string) => { const cp = parseInt(h, 16); return cp >= 0 && cp <= 0x10ffff ? String.fromCodePoint(cp) : ""; })
      .replace(/&#(\d+);?/g, (_m, d: string) => { const cp = parseInt(d, 10); return cp >= 0 && cp <= 0x10ffff ? String.fromCodePoint(cp) : ""; })
      .replace(/&(lt|gt|quot|apos|amp);/gi, (_m, n: string) => ENTITY_MAP[n.toLowerCase()] ?? "&");
    if (next === out) break;
    out = next;
  }
  return out;
}

const escapeXml = (input: string, forAttr: boolean): string => {
  const base = input.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  return forAttr ? base.replace(/"/g, "&quot;") : base;
};

function hasOnlySafeLocalUrls(value: string): boolean {
  const lower = value.toLowerCase();
  let idx = 0;
  while ((idx = lower.indexOf("url", idx)) !== -1) {
    let cur = idx + 3;
    while (cur < lower.length && /\s/.test(lower[cur])) cur += 1;
    if (lower[cur] === "(") {
      const close = lower.indexOf(")", cur + 1);
      if (close === -1 || !SAFE_LOCAL_URL_RE.test(value.slice(cur + 1, close).trim())) return false;
      idx = close + 1;
    } else idx = cur;
  }
  return true;
}

function sanitizeAttrValue(name: string, rawValue: string): string | null {
  const decoded = decodeEntities(rawValue);
  const compact = decoded.replace(/[\u0000-\u001f\u007f]+/g, "").trim();
  if (UNSAFE_PROTOCOL_RE.test(compact) || !hasOnlySafeLocalUrls(compact)) return null;
  if (name === "xmlns") return compact === "http://www.w3.org/2000/svg" ? compact : null;
  if (name === "id") return SAFE_ID_RE.test(compact) ? compact : null;
  if (name === "clip-path") return SAFE_CLIP_PATH_RE.test(compact) ? compact : null;
  if (name === "transform" && (/[;{}]/.test(compact) || /url\s*\(/i.test(compact))) return null;
  return decoded.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, "");
}

function serializeAttrPairs(pairs: ReadonlyArray<[string, string]>): string {
  const parts: string[] = [];
  const seen = new Set<string>();
  for (const [rawName, rawValue] of pairs) {
    const lower = rawName.toLowerCase();
    if (lower.startsWith("on") || lower === "href" || lower === "xlink:href") continue;
    const canonical = ALLOWED_ATTRS[lower];
    if (!canonical || seen.has(canonical)) continue;
    const safeVal = sanitizeAttrValue(canonical, rawValue);
    if (safeVal === null) continue;
    seen.add(canonical);
    parts.push(`${canonical}="${escapeXml(safeVal, true)}"`);
  }
  return parts.length > 0 ? ` ${parts.join(" ")}` : "";
}

function serializeDomNode(node: Node): string {
  if (node.nodeType !== 1) return "";
  const el = node as Element;
  const lower = el.tagName.toLowerCase();
  if (BLOCKED_SUBTREE_TAGS.has(lower)) return "";
  const canonical = ALLOWED_TAGS[lower];
  let inner = "";
  for (const child of Array.from(el.childNodes)) {
    if (child.nodeType === 1) inner += serializeDomNode(child);
    else if (child.nodeType === 3 && canonical && TEXT_TAGS.has(lower)) inner += escapeXml(child.textContent ?? "", false);
  }
  if (!canonical) return inner;
  const attrs = serializeAttrPairs(Array.from(el.attributes, (a) => [a.name, a.value]));
  return inner.length > 0 ? `<${canonical}${attrs}>${inner}</${canonical}>` : `<${canonical}${attrs}/>`;
}

function parseRawAttrs(rawAttrs: string): Array<[string, string]> {
  const pairs: Array<[string, string]> = [];
  const re = /([a-zA-Z_:][\w:.-]*)\s*(?:=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(rawAttrs)) !== null) pairs.push([m[1], m[2] ?? m[3] ?? m[4] ?? ""]);
  return pairs;
}

function sanitizeSvgFallback(rawSvg: string): string {
  const out: string[] = [];
  const openAllowed: string[] = [];
  const blockedStack: string[] = [];
  let pos = 0;
  const emitText = (txt: string) => {
    const top = openAllowed[openAllowed.length - 1];
    if (blockedStack.length === 0 && top && TEXT_TAGS.has(top.toLowerCase())) out.push(escapeXml(decodeEntities(txt), false));
  };
  while (pos < rawSvg.length) {
    const lt = rawSvg.indexOf("<", pos);
    if (lt === -1) { emitText(rawSvg.slice(pos)); break; }
    if (lt > pos) emitText(rawSvg.slice(pos, lt));
    const skip = rawSvg.startsWith("<!--", lt) ? ["-->", 4] : rawSvg.startsWith("<![CDATA[", lt) ? ["]]>", 9] : rawSvg.startsWith("<?", lt) || rawSvg.startsWith("<!", lt) ? [">", 2] : null;
    if (skip) {
      const end = rawSvg.indexOf(skip[0] as string, lt + (skip[1] as number));
      pos = end === -1 ? rawSvg.length : end + (skip[0] as string).length;
      continue;
    }
    let gt = lt + 1;
    let quote: string | null = null;
    while (gt < rawSvg.length) {
      const ch = rawSvg[gt];
      if (quote) { if (ch === quote) quote = null; }
      else if (ch === '"' || ch === "'") quote = ch;
      else if (ch === ">") break;
      gt += 1;
    }
    if (gt >= rawSvg.length) break;
    const token = rawSvg.slice(lt + 1, gt).trim();
    pos = gt + 1;
    const closeMatch = /^\/\s*([a-zA-Z][\w:-]*)/.exec(token);
    if (closeMatch) {
      const lower = closeMatch[1].toLowerCase();
      if (blockedStack.length > 0) { if (blockedStack[blockedStack.length - 1] === lower) blockedStack.pop(); continue; }
      const canonical = ALLOWED_TAGS[lower];
      if (canonical && openAllowed[openAllowed.length - 1] === canonical) { openAllowed.pop(); out.push(`</${canonical}>`); }
      continue;
    }
    const openMatch = /^([a-zA-Z][\w:-]*)([\s\S]*?)(\/?)$/.exec(token);
    if (!openMatch) continue;
    const lower = openMatch[1].toLowerCase();
    const selfClosing = openMatch[3] === "/";
    if (BLOCKED_SUBTREE_TAGS.has(lower) || blockedStack.length > 0) {
      if (BLOCKED_SUBTREE_TAGS.has(lower) && !selfClosing) blockedStack.push(lower);
      continue;
    }
    const canonical = ALLOWED_TAGS[lower];
    if (!canonical) continue;
    const attrs = serializeAttrPairs(parseRawAttrs(openMatch[2]));
    if (selfClosing) out.push(`<${canonical}${attrs}/>`);
    else { openAllowed.push(canonical); out.push(`<${canonical}${attrs}>`); }
  }
  while (openAllowed.length > 0) out.push(`</${openAllowed.pop()}>`);
  return out.join("").replace(/<([a-zA-Z]+)((?:\s+[^>]*)?)><\/\1>/g, "<$1$2/>");
}

export function sanitizeSvgForDownload(svgInput: string): string {
  const raw = decodeSvgSource(svgInput);
  if (!raw) return "";
  if (typeof DOMParser !== "undefined") {
    const doc = new DOMParser().parseFromString(raw, "image/svg+xml");
    if (doc.getElementsByTagName("parsererror").length > 0) return "";
    const root = doc.documentElement;
    return root && root.tagName.toLowerCase() === "svg" ? serializeDomNode(root) : "";
  }
  return sanitizeSvgFallback(raw);
}

export function useIsDarkTheme(): boolean {
  const [isDark, setIsDark] = useState(() =>
    typeof document !== "undefined" && document.documentElement.getAttribute("data-theme") === "dark",
  );
  useEffect(() => {
    if (typeof document === "undefined" || typeof MutationObserver === "undefined") return;
    const root = document.documentElement;
    const sync = () => setIsDark(root.getAttribute("data-theme") === "dark");
    sync();
    const observer = new MutationObserver(sync);
    observer.observe(root, { attributes: true, attributeFilter: ["data-theme"] });
    return () => observer.disconnect();
  }, []);
  return isDark;
}
