import type { HTMLAttributes, ReactNode } from "react";
import { useCollapsibleMounted } from "./useCollapsibleMounted";
export { useCollapsibleMounted };

export interface CollapsibleRegionProps
  extends Omit<HTMLAttributes<HTMLDivElement>, "children" | "aria-hidden" | "inert"> {
  open: boolean;
  className?: string;
  innerClassName?: string;
  children?: ReactNode;
  [key: `data-${string}`]: string | undefined;
}

/**
 * Accessible compositor-only collapsible disclosure (`.js-grid-expand`).
 * Uses `opacity` + `translate3d` while mounted and `display: none` when fully
 * closed, pairing `data-open` with `aria-hidden` and `inert`.
 */
export function CollapsibleRegion({
  open,
  className = "",
  innerClassName = "",
  children,
  ...rest
}: CollapsibleRegionProps) {
  const mounted = useCollapsibleMounted(open, 180);

  return (
    <div
      {...rest}
      className={`js-grid-expand${className ? ` ${className}` : ""}`}
      data-open={open ? "true" : "false"}
      data-mounted={mounted ? "true" : "false"}
      aria-hidden={!open || undefined}
      inert={!open || undefined}
    >
      <div className={`js-grid-expand-inner${innerClassName ? ` ${innerClassName}` : ""}`}>
        {children}
      </div>
    </div>
  );
}
