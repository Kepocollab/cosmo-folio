import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { Check, ChevronDown, Search } from "lucide-react";
import { POPOVER_VARIANTS, REDUCED_POPOVER } from "../../lib/motion";
import { focusAdjacentToTrigger, markSelectDismissed } from "./ModalShell";
import {
  computeSelectMenuPosition,
  filterSelectOptions,
  findTypeaheadOptionIndex,
  firstEnabledOptionIndex,
  stepSelectOptionIndex,
  type SelectMenuPosition,
} from "./appSelectUtils";

export { computeSelectMenuPosition, filterSelectOptions, findTypeaheadOptionIndex, firstEnabledOptionIndex, stepSelectOptionIndex, type SelectMenuPosition };

export interface AppSelectOption<T extends string = string> {
  value: T;
  label: string;
  disabled?: boolean;
}

export interface AppSelectProps<T extends string = string> {
  value: T; options: ReadonlyArray<AppSelectOption<T>>; onChange: (value: T) => void;
  placeholder?: string; ariaLabel?: string; ariaLabelledBy?: string; title?: string;
  disabled?: boolean; size?: "xs" | "sm" | "md"; align?: "left" | "right";
  variant?: "field" | "pill" | "ghost"; searchable?: boolean; searchPlaceholder?: string;
  className?: string; triggerClassName?: string;
}

const SIZE_CLASSES: Record<NonNullable<AppSelectProps["size"]>, string> = {
  xs: "h-7 px-2.5 text-[12px] gap-1.5",
  sm: "h-8 px-3 text-[12.5px] gap-2",
  md: "min-h-[36px] px-3 py-2 text-[13.5px] gap-2",
};
const VARIANT_CLASSES: Record<NonNullable<AppSelectProps["variant"]>, string> = {
  field: "js-field w-full text-[var(--fg)] focus-visible:border-[var(--focus-ring-edge)]",
  pill: "border border-[var(--line)] bg-[var(--surface)] text-[var(--fg)] hover:border-[var(--line-strong)] focus-visible:ring-2 focus-visible:ring-[var(--focus-ring-edge)]",
  ghost: "border border-transparent bg-transparent text-[var(--fg)] hover:bg-[var(--surface-alt)] focus-visible:ring-2 focus-visible:ring-[var(--focus-ring-edge)]",
};
const VARIANT_RADIUS: Record<NonNullable<AppSelectProps["variant"]>, string> = { field: "rounded-xl", pill: "rounded-full", ghost: "rounded-lg" };

export function AppSelect<T extends string = string>({
  value, options, onChange, placeholder = "Select…", ariaLabel, ariaLabelledBy, title,
  disabled = false, size = "md", align = "left", variant = "field",
  searchable, searchPlaceholder = "Filter…", className = "", triggerClassName = "",
}: AppSelectProps<T>) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [highlighted, setHighlighted] = useState(-1);
  const [pos, setPos] = useState<SelectMenuPosition | null>(null);

  const listboxId = useId();
  const reduced = useReducedMotion();
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const searchRef = useRef<HTMLInputElement | null>(null);
  const optRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const typeaheadRef = useRef<{ buf: string; timer: ReturnType<typeof setTimeout> | null }>({ buf: "", timer: null });

  const showSearch = searchable ?? options.length >= 10;
  const filtered = useMemo(() => filterSelectOptions(options, query), [options, query]);
  const selected = useMemo(() => options.find((o) => o.value === value), [options, value]);

  const measure = useCallback(() => {
    const el = triggerRef.current;
    if (!el || typeof window === "undefined") return;
    setPos(computeSelectMenuPosition(el.getBoundingClientRect(), { width: window.innerWidth, height: window.innerHeight }, options.length, align, showSearch));
  }, [options.length, align, showSearch]);

  const closeMenu = useCallback((restoreFocus = false) => {
    setOpen(false);
    setQuery("");
    if (restoreFocus) triggerRef.current?.focus();
  }, []);

  const openMenu = useCallback(() => {
    if (disabled) return;
    measure();
    const selIdx = options.findIndex((o) => o.value === value && !o.disabled);
    setHighlighted(selIdx >= 0 ? selIdx : firstEnabledOptionIndex(options));
    setQuery("");
    setOpen(true);
  }, [disabled, measure, options, value]);

  const commit = useCallback((opt: AppSelectOption<T> | undefined) => {
    if (!opt || opt.disabled) return;
    if (opt.value !== value) onChange(opt.value);
    closeMenu(true);
  }, [closeMenu, onChange, value]);

  useEffect(() => {
    const state = typeaheadRef.current;
    return () => { if (state.timer !== null) clearTimeout(state.timer); };
  }, []);

  useLayoutEffect(() => { if (open) measure(); }, [open, measure]);

  useLayoutEffect(() => {
    if (!open || !pos || typeof window === "undefined") return;
    const menu = menuRef.current;
    if (!menu) return;
    const renderedWidth = menu.offsetWidth;
    if (renderedWidth <= 0) return;
    const pad = 8;
    const vw = window.innerWidth;
    const triggerRect = triggerRef.current?.getBoundingClientRect();
    let nextLeft = align === "right" && triggerRect ? triggerRect.right - renderedWidth : pos.left;
    nextLeft = Math.max(pad, Math.min(nextLeft, Math.max(pad, vw - renderedWidth - pad)));
    const nextMaxWidth = Math.min(pos.maxWidth, Math.max(pos.minWidth, vw - nextLeft - pad));
    if (Math.abs(nextLeft - pos.left) > 0.5 || Math.abs(nextMaxWidth - pos.maxWidth) > 0.5) {
      setPos((prev) => (prev ? { ...prev, left: nextLeft, maxWidth: nextMaxWidth } : prev));
    }
  }, [open, pos, align, filtered.length]);

  useEffect(() => {
    if (!open) return;
    const raf = showSearch ? requestAnimationFrame(() => searchRef.current?.focus({ preventScroll: true })) : null;
    let viewportRaf = 0;
    const onPointer = (e: PointerEvent) => {
      const target = e.target as Node | null;
      if (target && (triggerRef.current?.contains(target) || menuRef.current?.contains(target))) return;
      markSelectDismissed();
      closeMenu(false);
    };
    const onEscape = (e: KeyboardEvent) => {
      if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); closeMenu(true); }
    };
    const onViewport = (e: Event) => {
      if (e.target instanceof Node && menuRef.current?.contains(e.target)) return;
      if (viewportRaf === 0) viewportRaf = requestAnimationFrame(() => { viewportRaf = 0; measure(); });
    };
    const onFocusIn = (e: FocusEvent) => {
      const target = e.target as Node | null;
      if (target && (triggerRef.current?.contains(target) || menuRef.current?.contains(target))) return;
      closeMenu(false);
    };
    window.addEventListener("pointerdown", onPointer);
    window.addEventListener("keydown", onEscape, true);
    window.addEventListener("resize", onViewport);
    window.addEventListener("scroll", onViewport, true);
    document.addEventListener("focusin", onFocusIn);
    return () => {
      if (raf !== null) cancelAnimationFrame(raf);
      if (viewportRaf !== 0) cancelAnimationFrame(viewportRaf);
      window.removeEventListener("pointerdown", onPointer);
      window.removeEventListener("keydown", onEscape, true);
      window.removeEventListener("resize", onViewport);
      window.removeEventListener("scroll", onViewport, true);
      document.removeEventListener("focusin", onFocusIn);
    };
  }, [open, showSearch, closeMenu, measure]);

  useEffect(() => {
    if (open && highlighted >= 0) optRefs.current[highlighted]?.scrollIntoView?.({ block: "nearest" });
  }, [open, highlighted]);

  const filteredRef = useRef(filtered);
  filteredRef.current = filtered;

  useEffect(() => {
    const list = filteredRef.current;
    optRefs.current.length = list.length;
    if (!open) return;
    const selIdx = list.findIndex((o) => o.value === value && !o.disabled);
    setHighlighted(selIdx >= 0 ? selIdx : firstEnabledOptionIndex(list));
  }, [query, open, options, value]);

  const handleTypeahead = (ch: string) => {
    const state = typeaheadRef.current;
    if (state.timer !== null) clearTimeout(state.timer);
    state.buf += ch;
    state.timer = setTimeout(() => { state.buf = ""; state.timer = null; }, 500);
    const list = open ? filtered : options;
    const match = findTypeaheadOptionIndex(list, state.buf, open ? highlighted : options.findIndex((o) => o.value === value));
    if (match >= 0) { if (open) setHighlighted(match); else commit(options[match]); }
  };

  const handleKeyDown = (e: ReactKeyboardEvent, inSearchInput = false) => {
    if (disabled) return;
    if (!open) {
      if (e.key === "ArrowDown" || e.key === "ArrowUp" || e.key === "Enter" || e.key === " ") { e.preventDefault(); openMenu(); return; }
      if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) handleTypeahead(e.key);
      return;
    }
    if (e.key === "ArrowDown") { e.preventDefault(); setHighlighted((i) => stepSelectOptionIndex(filtered, i, 1)); }
    else if (e.key === "ArrowUp") { e.preventDefault(); setHighlighted((i) => stepSelectOptionIndex(filtered, i, -1)); }
    else if (e.key === "Home" && !inSearchInput) { e.preventDefault(); setHighlighted(firstEnabledOptionIndex(filtered, false)); }
    else if (e.key === "End" && !inSearchInput) { e.preventDefault(); setHighlighted(firstEnabledOptionIndex(filtered, true)); }
    else if (e.key === "Enter" || (e.key === " " && !inSearchInput)) { e.preventDefault(); commit(filtered[highlighted]); }
    else if (e.key === "Tab") {
      if ((inSearchInput || menuRef.current?.contains(e.target as Node)) && focusAdjacentToTrigger(triggerRef.current, e.shiftKey)) e.preventDefault();
      closeMenu(false);
    }
    else if (!inSearchInput && e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) handleTypeahead(e.key);
  };

  const triggerLeft = open ? triggerRef.current?.getBoundingClientRect().left : undefined;
  const horizontalOrigin = align === "right" || (pos && triggerLeft !== undefined && pos.left < triggerLeft - 4) ? "right" : "left";
  const origin = `${pos?.placement === "top" ? "bottom" : "top"} ${horizontalOrigin}`;
  const widthClass = variant === "field" ? (/\bw-/.test(className) ? "" : "w-full") : "inline-block";

  return (
    <div className={`relative ${widthClass} ${className}`}>
      <button
        ref={triggerRef} type="button" role={showSearch ? undefined : "combobox"} aria-haspopup="listbox" aria-expanded={open}
        aria-controls={!showSearch && open ? listboxId : undefined} aria-activedescendant={!showSearch && open && highlighted >= 0 ? `${listboxId}-opt-${highlighted}` : undefined}
        aria-label={ariaLabel} aria-labelledby={ariaLabelledBy} title={title} disabled={disabled}
        onClick={() => (open ? closeMenu(false) : openMenu())} onKeyDown={(e) => handleKeyDown(e, false)}
        className={`js-press flex items-center justify-between text-left focus:outline-none disabled:cursor-not-allowed disabled:opacity-50 ${VARIANT_CLASSES[variant]} ${/\brounded(?:-|$|\s)/.test(triggerClassName) ? "" : VARIANT_RADIUS[variant]} ${SIZE_CLASSES[size]} ${open && variant !== "ghost" ? "border-[var(--line-strong)]" : ""} ${triggerClassName}`}
      >
        <span className={`min-w-0 truncate ${selected ? "text-[var(--fg)]" : "text-[var(--muted)]"}`}>{selected?.label ?? placeholder}</span>
        <ChevronDown
          className={`h-3.5 w-3.5 shrink-0 transition-transform duration-[220ms] ease-[var(--ease-out)] motion-reduce:transition-none ${open ? "rotate-180 text-[var(--fg)]" : "text-[var(--muted)]"}`}
          strokeWidth={1.8}
        />
      </button>

      {typeof document !== "undefined" && createPortal(
        <AnimatePresence>
          {open && pos && (
            <motion.div
              key="app-select-popover"
              ref={menuRef} data-select-popover="true" data-floating-overlay="true"
              variants={reduced ? REDUCED_POPOVER : POPOVER_VARIANTS} initial="initial" animate="animate" exit="exit"
              onKeyDown={(e) => handleKeyDown(e, e.target === searchRef.current)}
              style={{ position: "fixed", top: pos.top, bottom: pos.bottom, left: pos.left, minWidth: pos.minWidth, maxWidth: pos.maxWidth, transformOrigin: origin }}
              className="js-glass-popover z-[140] overflow-hidden rounded-[16px] border border-[var(--line-strong)] bg-[var(--surface)] p-1.5 text-[var(--fg)] shadow-[var(--shadow-popover)]"
            >
              {showSearch && (
                <div className="mb-1 flex items-center gap-1.5 rounded-[10px] border border-[var(--line)] bg-[var(--surface-alt)] px-2.5 py-1.5 transition-[border-color] duration-150 focus-within:border-[var(--line-strong)]">
                  <Search className="h-3.5 w-3.5 shrink-0 text-[var(--muted)]" />
                  <input
                    ref={searchRef} type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={searchPlaceholder}
                    aria-label={ariaLabel ?? (ariaLabelledBy ? undefined : (searchPlaceholder ?? "Filter options"))}
                    aria-labelledby={!ariaLabel && ariaLabelledBy ? ariaLabelledBy : undefined}
                    role="combobox" aria-autocomplete="list" aria-expanded={open} aria-controls={listboxId} aria-activedescendant={highlighted >= 0 ? `${listboxId}-opt-${highlighted}` : undefined}
                    className="w-full bg-transparent text-[12.5px] text-[var(--fg)] placeholder:text-[var(--muted)] focus:outline-none"
                  />
                </div>
              )}
              <div id={listboxId} role="listbox" aria-label={ariaLabel} aria-labelledby={ariaLabelledBy} style={{ maxHeight: pos.maxHeight }} className="overscroll-contain space-y-0.5 overflow-y-auto">
                {filtered.length === 0 ? (
                  <p className="px-2.5 py-2 text-center text-[12px] text-[var(--muted)]">No matches</p>
                ) : (
                  filtered.map((opt, idx) => {
                    const isSelected = opt.value === value;
                    const isActive = idx === highlighted;
                    return (
                      <button
                        key={opt.value} id={`${listboxId}-opt-${idx}`} ref={(el) => { optRefs.current[idx] = el; }}
                        type="button" role="option" aria-selected={isSelected} disabled={opt.disabled}
                        onMouseEnter={() => { if (!opt.disabled) setHighlighted(idx); }} onClick={() => commit(opt)}
                        className={`flex min-h-[32px] w-full items-center justify-between gap-2 rounded-[10px] px-2.5 py-1.5 text-left text-[13px] transition-colors duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring-edge)] ${opt.disabled ? "cursor-not-allowed text-[var(--muted)]/55" : isActive ? "bg-[var(--surface-hover)] text-[var(--fg)]" : "text-[var(--fg)]"} ${isSelected ? "font-medium" : ""}`}
                      >
                        <span className="truncate">{opt.label}</span>
                        {isSelected && <Check className="js-copy-pop h-3.5 w-3.5 shrink-0 text-[var(--fg)]" strokeWidth={2.1} />}
                      </button>
                    );
                  })
                )}
              </div>
            </motion.div>
          )}
        </AnimatePresence>,
        document.body,
      )}
    </div>
  );
}
