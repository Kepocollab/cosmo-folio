import type { ReactNode } from "react";
import { findInlineDateTimeMatches } from "../../store/mailSentenceParser";

function renderParagraphWithHighlights(
  text: string,
  paraIdx: number,
  onMatchClick: (matchText: string) => void,
): ReactNode[] {
  const matches = findInlineDateTimeMatches(text);
  if (matches.length === 0) return [text];
  const nodes: ReactNode[] = [];
  let cursor = 0;
  for (const match of matches) {
    if (match.start > cursor) {
      nodes.push(text.slice(cursor, match.start));
    }
    nodes.push(
      <button
        key={`m-${paraIdx}-${match.start}`}
        type="button"
        onClick={() => onMatchClick(match.text)}
        title={`Jump to event (${match.kind})`}
        className="inline cursor-pointer rounded-[4px] px-0.5 font-medium text-[var(--accent)] underline decoration-[var(--accent)]/35 underline-offset-2 transition-colors hover:bg-[var(--accent-tint)] hover:decoration-[var(--accent)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring-edge)]"
      >
        {match.text}
      </button>,
    );
    cursor = match.end;
  }
  if (cursor < text.length) nodes.push(text.slice(cursor));
  return nodes;
}

export function MailBodyParagraphs({
  body,
  onMatchClick,
}: {
  body: string;
  onMatchClick: (matchText: string) => void;
}) {
  const paragraphs = body
    .split(/\n{2,}/)
    .map((block) => block.trim())
    .filter(Boolean);

  return (
    <div className="js-reading-measure mt-2.5 space-y-2 break-words select-text text-[14.5px] leading-[1.55] text-[var(--fg)] sm:text-[15px]">
      {paragraphs.map((para, idx) => (
        <p key={idx} className="whitespace-pre-line">
          {renderParagraphWithHighlights(para, idx, onMatchClick)}
        </p>
      ))}
    </div>
  );
}
