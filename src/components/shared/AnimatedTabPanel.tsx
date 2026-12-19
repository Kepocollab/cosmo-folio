import type { CSSProperties, ReactNode } from "react";

export interface AnimatedTabPanelProps {
  panelKey: string;
  direction?: number;
  minHeight?: number;
  className?: string;
  children: ReactNode;
}

type TabShiftStyle = CSSProperties & {
  "--tab-shift": string;
};

/**
 * Composite-only directional tab panel container (120Hz GPU glide, zero height animation).
 * Uses `.js-tab-glide` and `--tab-shift` from `src/styles/transitions.css`.
 */
export function AnimatedTabPanel({
  panelKey,
  direction = 0,
  minHeight = 0,
  className = "",
  children,
}: AnimatedTabPanelProps) {
  const shift = direction > 0 ? "8px" : direction < 0 ? "-8px" : "0px";
  const glideStyle: TabShiftStyle = { "--tab-shift": shift };

  return (
    <div
      className={`relative${className ? ` ${className}` : ""}`}
      style={minHeight > 0 ? { minHeight: `${minHeight}px` } : undefined}
    >
      <div key={panelKey} style={glideStyle} className="js-tab-glide w-full">
        {children}
      </div>
    </div>
  );
}
