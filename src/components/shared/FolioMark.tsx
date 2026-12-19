export interface FolioMarkProps {
  className?: string;
}

/**
 * Monochrome geometric Folio brand mark: two overlapping notebook sheets with
 * a solid architectural spine and ruled index lines. Crisp at 16px and 32px
 * in `currentColor` with no background pill wrapper.
 */
export function FolioMark({ className = "h-5 w-5" }: FolioMarkProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      focusable="false"
      className={className}
    >
      {/* Back overlapping page sheet */}
      <path
        d="M7.5 6V4.75A2.25 2.25 0 0 1 9.75 2.5h8.5A2.25 2.25 0 0 1 20.5 4.75V15.5a2.25 2.25 0 0 1-2.25 2.25H17"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {/* Solid folio binding spine flush inside the front sheet's left edge */}
      <path
        d="M5.75 6H6.75V21.25H5.75A2.25 2.25 0 0 1 3.5 19V8.25A2.25 2.25 0 0 1 5.75 6Z"
        fill="currentColor"
      />
      {/* Front page sheet */}
      <rect
        x="3.5"
        y="6"
        width="13.5"
        height="15.25"
        rx="2.25"
        stroke="currentColor"
        strokeWidth="1.75"
      />
      {/* Editorial index rules */}
      <path
        d="M9.25 11.25H14M9.25 15H12.75"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
      />
    </svg>
  );
}
