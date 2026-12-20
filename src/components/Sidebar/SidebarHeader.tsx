import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { Pin, PinOff, Plus, X } from "lucide-react";
import { POPOVER_VARIANTS, REDUCED_POPOVER } from "../../lib/motion";
import type { MainTab } from "../../types";

const CREATE_ITEMS: ReadonlyArray<{ tab: MainTab; label: string }> = [
  { tab: "resources", label: "New resource" },
  { tab: "calendar", label: "New event" },
  { tab: "mail", label: "Compose mail" },
];

export interface SidebarHeaderProps {
  open: boolean;
  pinned: boolean;
  canPin: boolean;
  isPinnedLayout: boolean;
  onTogglePin: () => void;
  onClose: () => void;
  onOpenCreate: (tab: MainTab) => void;
}

export function SidebarHeader({
  open, pinned, canPin, isPinnedLayout, onTogglePin, onClose, onOpenCreate,
}: SidebarHeaderProps) {
  const reduced = useReducedMotion();
  const [menuPos, setMenuPos] = useState<{ top: number; left: number } | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) setMenuPos(null);
  }, [open]);

  useEffect(() => {
    if (!menuPos) return;
    const onDown = (e: PointerEvent) => {
      const t = e.target as Node | null;
      if (t && (menuRef.current?.contains(t) || triggerRef.current?.contains(t))) return;
      setMenuPos(null);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.preventDefault();
      e.stopPropagation();
      setMenuPos(null);
      triggerRef.current?.focus();
    };
    window.addEventListener("pointerdown", onDown, true);
    window.addEventListener("keydown", onKey, true);
    return () => {
      window.removeEventListener("pointerdown", onDown, true);
      window.removeEventListener("keydown", onKey, true);
    };
  }, [menuPos]);

  return (
    <>
      <div className="flex h-12 shrink-0 items-center justify-between border-b border-[var(--line)] px-3.5">
        <span className="font-display text-[15px] font-semibold tracking-[-0.015em] text-[var(--fg)]">
          Workspace
        </span>
        <div className="flex items-center gap-0.5">
          {canPin && (
            <button
              type="button"
              onClick={onTogglePin}
              aria-pressed={pinned}
              title={pinned ? "Unpin sidebar" : "Pin sidebar"}
              aria-label={pinned ? "Unpin sidebar" : "Pin sidebar"}
              className={`js-press inline-flex h-7 w-7 items-center justify-center rounded-lg transition-colors ${
                pinned
                  ? "bg-[var(--accent-tint)] text-[var(--accent)]"
                  : "text-[var(--muted)] hover:bg-[var(--surface-hover)] hover:text-[var(--fg)]"
              }`}
            >
              {pinned ? <PinOff className="h-3.5 w-3.5" strokeWidth={1.8} /> : <Pin className="h-3.5 w-3.5" strokeWidth={1.8} />}
            </button>
          )}
          <button
            ref={triggerRef}
            type="button"
            aria-label="Quick create"
            title="Quick create"
            aria-haspopup="menu"
            aria-expanded={Boolean(menuPos)}
            onClick={(e) => {
              e.stopPropagation();
              if (menuPos) { setMenuPos(null); return; }
              const rect = e.currentTarget.getBoundingClientRect();
              setMenuPos({ top: rect.bottom + 6, left: Math.max(12, Math.min(rect.left, window.innerWidth - 196)) });
            }}
            className="js-press inline-flex h-7 w-7 items-center justify-center rounded-lg text-[var(--muted)] transition-colors hover:bg-[var(--surface-hover)] hover:text-[var(--fg)]"
          >
            <Plus className="h-4 w-4" strokeWidth={1.85} />
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close sidebar"
            title="Close sidebar"
            className="js-press inline-flex h-7 w-7 items-center justify-center rounded-lg text-[var(--muted)] transition-colors hover:bg-[var(--surface-hover)] hover:text-[var(--fg)]"
          >
            <X className="h-3.5 w-3.5" strokeWidth={1.85} />
          </button>
        </div>
      </div>

      {typeof document !== "undefined" && createPortal(
        <AnimatePresence>
          {menuPos && (
            <motion.div
              ref={menuRef}
              key="sidebar-create-menu"
              role="menu"
              aria-label="Quick create"
              data-floating-overlay="true"
              variants={reduced ? REDUCED_POPOVER : POPOVER_VARIANTS}
              initial="initial"
              animate="animate"
              exit="exit"
              style={{ top: menuPos.top, left: menuPos.left, width: 184 }}
              className="js-glass-popover fixed z-[140] rounded-[12px] p-1 text-[var(--fg)]"
            >
              {CREATE_ITEMS.map((item) => (
                <button
                  key={item.tab}
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setMenuPos(null);
                    onOpenCreate(item.tab);
                    if (!isPinnedLayout) onClose();
                  }}
                  className="js-press flex h-8 w-full items-center rounded-[8px] px-2.5 text-left text-[13px] font-medium text-[var(--fg)] hover:bg-[var(--surface-hover)]"
                >
                  {item.label}
                </button>
              ))}
            </motion.div>
          )}
        </AnimatePresence>,
        document.body,
      )}
    </>
  );
}
