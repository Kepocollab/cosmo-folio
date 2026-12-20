export interface SelectOptionLike {
  value: string;
  label: string;
  disabled?: boolean;
}

export interface SelectMenuPosition {
  placement: "top" | "bottom";
  top?: number;
  bottom?: number;
  left: number;
  minWidth: number;
  maxWidth: number;
  maxHeight: number;
}

export function computeSelectMenuPosition(
  rect: { left: number; right: number; top: number; bottom: number; width: number },
  viewport: { width: number; height: number },
  optionCount: number,
  align: "left" | "right" = "left",
  hasSearch = false,
): SelectMenuPosition {
  const pad = 8;
  const gap = 6;
  const usableW = Math.max(168, viewport.width - pad * 2);
  const minWidth = Math.min(Math.max(rect.width, 168), usableW);
  const rawMaxWidth = Math.min(Math.max(rect.width + 80, 280), usableW);
  const estimatedHeight = Math.min(272, Math.max(1, optionCount) * 34 + (hasSearch ? 46 : 12));
  const spaceBelow = Math.max(0, viewport.height - rect.bottom - pad - gap);
  const spaceAbove = Math.max(0, rect.top - pad - gap);
  const openTop = spaceBelow < Math.min(estimatedHeight, 190) && spaceAbove > spaceBelow;
  const maxHeight = Math.max(
    120,
    Math.min(264, (openTop ? spaceAbove : spaceBelow) - (hasSearch ? 44 : 8)),
  );

  let left = align === "right" ? rect.right - minWidth : rect.left;
  left = Math.max(pad, Math.min(left, Math.max(pad, viewport.width - minWidth - pad)));
  const maxWidth = Math.min(rawMaxWidth, Math.max(minWidth, viewport.width - left - pad));

  return openTop
    ? { placement: "top", bottom: viewport.height - rect.top + gap, left, minWidth, maxWidth, maxHeight }
    : { placement: "bottom", top: rect.bottom + gap, left, minWidth, maxWidth, maxHeight };
}

export function stepSelectOptionIndex<T extends SelectOptionLike>(
  options: ReadonlyArray<T>,
  currentIndex: number,
  delta: 1 | -1,
): number {
  const len = options.length;
  if (len === 0) return -1;
  let idx = currentIndex < 0 || currentIndex >= len ? (delta === 1 ? -1 : 0) : currentIndex;
  for (let step = 0; step < len; step += 1) {
    idx = (idx + delta + len) % len;
    if (!options[idx]?.disabled) return idx;
  }
  return -1;
}

export function firstEnabledOptionIndex<T extends SelectOptionLike>(
  options: ReadonlyArray<T>,
  fromEnd = false,
): number {
  if (options.length === 0) return -1;
  return fromEnd
    ? stepSelectOptionIndex(options, 0, -1)
    : stepSelectOptionIndex(options, options.length - 1, 1);
}

export function findTypeaheadOptionIndex<T extends SelectOptionLike>(
  options: ReadonlyArray<T>,
  buf: string,
  startIndex = -1,
): number {
  const q = buf.trim().toLowerCase();
  if (!q || options.length === 0) return -1;
  const len = options.length;
  const base = startIndex < -1 || startIndex >= len ? -1 : startIndex;
  for (let i = 1; i <= len; i += 1) {
    const idx = ((base + i) % len + len) % len;
    const opt = options[idx];
    if (!opt?.disabled && opt.label.toLowerCase().startsWith(q)) return idx;
  }
  return -1;
}

export function filterSelectOptions<T extends SelectOptionLike>(
  options: ReadonlyArray<T>,
  query: string,
): ReadonlyArray<T> {
  const q = query.trim().toLowerCase();
  if (!q) return options;
  return options.filter((o) => o.label.toLowerCase().includes(q));
}
