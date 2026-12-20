import { useEffect, useState } from "react";

const SAFE_IMAGE_DATA_RE = /^data:image\/(?:png|jpeg|jpg|webp|gif|svg\+xml);(?:utf8,|base64,)/i;
const BUILTIN_SVG_PREFIX = "data:image/svg+xml;utf8,";
const BUILTIN_SVG_MARKER = 'font-family="system-ui,-apple-system,sans-serif"';

const LIGHT_TO_DARK_HEX: Record<string, string> = {
  "#f5f5f7": "#000000",
  "#ffffff": "#161617",
  "#d2d2d7": "#2c2c2e",
  "#e5e5ea": "#2c2c2e",
  "#ececf0": "#242428",
  "#1d1d1f": "#f5f5f7",
  "#5e5e63": "#98989f",
  "#0066cc": "#2997ff",
  "#ebf3fc": "#13263b",
  "#42678c": "#8cc2ff",
  "#0b6e4b": "#30d158",
  "#eef6f2": "#0f291e",
  "#3b6d59": "#7ce2a4",
  "#b0b0b8": "#55555c",
};

const HEX_TOKEN_RE = /#(?:f5f5f7|ffffff|d2d2d7|e5e5ea|ececf0|1d1d1f|5e5e63|0066cc|ebf3fc|42678c|0b6e4b|eef6f2|3b6d59|b0b0b8)\b/gi;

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
  } catch {
    return safe;
  }
}

const UNSAFE_HREF_RE = /^\s*(?:javascript|vbscript|data\s*:\s*text\/html)\s*:/i;

function decodeSvgSource(input: string): string {
  const trimmed = input.trim();
  const utf8Match = /^data:image\/svg\+xml;utf8,/i.exec(trimmed);
  if (utf8Match) {
    const payload = trimmed.slice(utf8Match[0].length);
    try { return decodeURIComponent(payload); } catch { return payload; }
  }
  const b64Match = /^data:image\/svg\+xml;base64,/i.exec(trimmed);
  if (b64Match) {
    const payload = trimmed.slice(b64Match[0].length);
    try {
      const bin = atob(payload);
      const bytes = Uint8Array.from(bin, (ch) => ch.charCodeAt(0));
      return typeof TextDecoder !== "undefined" ? new TextDecoder().decode(bytes) : bin;
    } catch {
      return "";
    }
  }
  return trimmed;
}

export function sanitizeSvgForDownload(svgInput: string): string {
  let svg = decodeSvgSource(svgInput);
  let prev = "";
  while (svg !== prev) {
    prev = svg;
    svg = svg
      .replace(/<script\b[^>]*>[\s\S]*?<\/script\s*>/gi, "")
      .replace(/<script\b[^>]*\/?>/gi, "")
      .replace(/<foreignObject\b[^>]*>[\s\S]*?<\/foreignObject\s*>/gi, "");
  }
  return svg.replace(
    /<([a-zA-Z][\w:-]*)((?:\s+(?:"[^"]*"|'[^']*'|[^<>"'/]|\/(?!>))*)?)\s*(\/?)>/g,
    (_full, tag: string, attrs: string, close: string) => {
      const cleanAttrs = (attrs || "")
        .replace(/\s+on[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s"'=<>`]+)/gi, "")
        .replace(
          /\s+((?:xlink:)?href)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+))/gi,
          (match, _name: string, dq?: string, sq?: string, bare?: string) =>
            UNSAFE_HREF_RE.test(dq ?? sq ?? bare ?? "") ? "" : match,
        );
      return `<${tag}${cleanAttrs}${close}>`;
    },
  );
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
