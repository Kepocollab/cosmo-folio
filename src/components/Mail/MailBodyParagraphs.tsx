import type { ReactNode } from "react";
import {
  extractDateFromClause,
  extractTimeFromClause,
  findInlineDateTimeMatches,
  type InlineMatch,
} from "../../store/mailSentenceParser";

interface MatchSets {
  matchedDateIsos?: ReadonlySet<string>;
  matchedTimes?: ReadonlySet<string>;
  matchedLocations?: ReadonlySet<string>;
}

function isMatchLinkedToEvent(
  match: InlineMatch,
  dateIso: string | undefined,
  hasSuggestions: boolean,
  sets: MatchSets,
): boolean {
  if (!hasSuggestions) return false;
  if (!sets.matchedDateIsos && !sets.matchedTimes && !sets.matchedLocations) return true;
  if (match.kind === "date") {
    if (!sets.matchedDateIsos || sets.matchedDateIsos.size === 0) return false;
    const parsed = extractDateFromClause(match.text, dateIso ?? "");
    return parsed.explicit && sets.matchedDateIsos.has(parsed.date);
  }
  if (match.kind === "time") {
    if (!sets.matchedTimes || sets.matchedTimes.size === 0) return false;
    const parsed = extractTimeFromClause(match.text);
    return Boolean(parsed.startTime && sets.matchedTimes.has(parsed.startTime));
  }
  if (!sets.matchedLocations || sets.matchedLocations.size === 0) return false;
  const locKey = match.text.trim().toLowerCase().replace(/^(?:location\s*:\s*|in\s+|at\s+)/, "");
  if (!locKey) return false;
  for (const target of sets.matchedLocations) {
    if (target === locKey || target.includes(locKey) || locKey.includes(target)) return true;
  }
  return false;
}

function renderParagraphWithHighlights(
  text: string,
  paraIdx: number,
  dateIso: string | undefined,
  hasSuggestions: boolean,
  sets: MatchSets,
  onMatchClick: (matchText: string) => void,
): ReactNode[] {
  const matches = findInlineDateTimeMatches(text, dateIso);
  if (matches.length === 0) return [text];
  const nodes: ReactNode[] = [];
  let cursor = 0;
  for (const match of matches) {
    if (match.start > cursor) {
      nodes.push(text.slice(cursor, match.start));
    }
    const kindLabel = match.kind === "date" ? "Date" : match.kind === "time" ? "Time" : "Location";
    const linked = isMatchLinkedToEvent(match, dateIso, hasSuggestions, sets);
    nodes.push(
      linked ? (
        <button
          key={`m-${paraIdx}-${match.start}`}
          type="button"
          onClick={() => onMatchClick(match.text)}
          title={`Jump to event (${match.kind})`}
          className="inline cursor-pointer rounded-[4px] px-0.5 font-medium text-[var(--accent)] underline decoration-[var(--accent)]/35 underline-offset-2 transition-colors hover:bg-[var(--accent-tint)] hover:decoration-[var(--accent)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring-edge)]"
        >
          {match.text}
        </button>
      ) : (
        <span
          key={`m-${paraIdx}-${match.start}`}
          title={`${kindLabel} mentioned in email`}
          className="text-[var(--muted)] underline decoration-[var(--line-strong)] decoration-dotted underline-offset-2"
        >
          {match.text}
        </span>
      ),
    );
    cursor = match.end;
  }
  if (cursor < text.length) nodes.push(text.slice(cursor));
  return nodes;
}

export function MailBodyParagraphs({
  body,
  dateIso,
  hasSuggestions = true,
  matchedDateIsos,
  matchedTimes,
  matchedLocations,
  onMatchClick,
}: {
  body: string;
  dateIso?: string;
  hasSuggestions?: boolean;
  matchedDateIsos?: ReadonlySet<string>;
  matchedTimes?: ReadonlySet<string>;
  matchedLocations?: ReadonlySet<string>;
  onMatchClick: (matchText: string) => void;
}) {
  const paragraphs = body
    .split(/\n{2,}/)
    .map((block) => block.trim())
    .filter(Boolean);
  const sets: MatchSets = { matchedDateIsos, matchedTimes, matchedLocations };

  return (
    <div className="js-reading-measure mt-2.5 space-y-2 break-words select-text text-[14.5px] leading-[1.55] text-[var(--fg)] sm:text-[15px]">
      {paragraphs.map((para, idx) => (
        <p key={idx} className="whitespace-pre-line">
          {renderParagraphWithHighlights(para, idx, dateIso, hasSuggestions, sets, onMatchClick)}
        </p>
      ))}
    </div>
  );
}
