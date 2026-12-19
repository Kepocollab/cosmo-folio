import type { HTMLAttributes, ReactNode } from "react";
export { useCollapsibleMounted } from "./useCollapsibleMounted";

export interface CollapsibleRegionProps
  extends Omit<HTMLAttributes<HTMLDivElement>, "children" | "aria-hidden" | "inert"> {
  open: boolean;
  className?: string;
  innerClassName?: string;
  children?: ReactNode;
  [key: `data-${string}`]: string | undefined;
}

/**
 * Accessible CSS Grid collapsible disclosure (`0fr <-> 1fr` via `.js-grid-expand`).
 * Pairs `data-open` with `aria-hidden` and `inert` when collapsed so hidden
 * controls never receive focus or leak into assistive trees.
 */
export function CollapsibleRegion({
  open,
  className = "",
  innerClassName = "",
  children,
  ...rest
}: CollapsibleRegionProps) {
  return (
    <div
      {...rest}
      className={`js-grid-expand${className ? ` ${className}` : ""}`}
      data-open={open ? "true" : "false"}
      aria-hidden={!open || undefined}
      inert={!open || undefined}
    >
      <div className={`js-grid-expand-inner${innerClassName ? ` ${innerClassName}` : ""}`}>
        {children}
      </div>
    </div>
  );
}
