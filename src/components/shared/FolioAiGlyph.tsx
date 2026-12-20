export interface FolioAiGlyphProps {
  className?: string;
}

/**
 * Monochrome architectural prism/lens mark for Folio AI controls.
 * Crisp at 14px–24px in currentColor with zero sparkle clutter or tinted pills.
 */
export function FolioAiGlyph({ className = "h-4 w-4" }: FolioAiGlyphProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      focusable="false"
      className={className}
    >
      <rect
        x="3.5"
        y="3.5"
        width="17"
        height="17"
        rx="5"
        stroke="currentColor"
        strokeWidth="1.75"
      />
      <path
        d="M12 7.25L14.2 10.8L17.75 12L14.2 13.2L12 16.75L9.8 13.2L6.25 12L9.8 10.8L12 7.25Z"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
    </svg>
  );
}
