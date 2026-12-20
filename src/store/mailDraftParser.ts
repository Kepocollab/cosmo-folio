import { CATEGORY_COLOR_MAP } from "../lib/categoryColors";
import { isValidIsoDate, offsetDateIso, shiftIsoDate, todayIso } from "../lib/isoDate";
import type {
  CalendarCategory,
  CalendarEvent,
  MailMessage,
  MailSuggestedEvent,
  ResourceItem,
  ResourceKind,
} from "../types";
import {
  cleanEventTitle,
  extractLocationFromClause,
  extractMailSuggestedEvents,
  inferCategoryFromText,
} from "./mailSentenceParser";

export { CATEGORY_COLOR_MAP };
export {
  extractMailSuggestedEvents,
  findInlineDateTimeMatches,
  parseQuickEventInput,
} from "./mailSentenceParser";

const RESOURCE_LINK_PRIORITY: Record<ResourceKind, number> = {
  pdf: 0,
  slides: 1,
  note: 2,
  spreadsheet: 3,
  image: 4,
};

const FOLDER_STOPWORDS = new Set([
  "the", "and", "for", "with", "from", "into", "notes", "docs", "files", "general",
]);
const COURSE_CODE_RE = /\b([a-z]{2,5})\s*(\d{3})\b/gi;

function extractCourseCodes(text: string): string[] {
  const out: string[] = [];
  const re = new RegExp(COURSE_CODE_RE.source, "gi");
  let m: RegExpExecArray | null;
  while ((m = re.exec(text)) !== null) {
    out.push(`${m[1].toLowerCase()}${m[2]}`);
  }
  return out;
}

function tokenizeFolder(text: string): string[] {
  return text
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((tok) => tok.length >= 3 && !FOLDER_STOPWORDS.has(tok));
}

export function inferFolderForMail(
  mail: MailMessage,
  existingFolders?: ReadonlyArray<string>,
): string {
  if (!existingFolders || existingFolders.length === 0) return "General";
  const uniqueFolders = Array.from(new Set(existingFolders.map((f) => f.trim()).filter(Boolean)));
  if (uniqueFolders.length === 0) return "General";

  const labelsLower = mail.labels.map((l) => l.trim().toLowerCase()).filter(Boolean);
  const combined = `${mail.labels.join(" ")} ${mail.subject}`;
  const combinedLower = combined.toLowerCase();
  const mailCodes = new Set(extractCourseCodes(combined));
  const mailTokens = new Set(tokenizeFolder(combined));

  let bestFolder = "General";
  let bestScore = 0;
  for (const folder of uniqueFolders) {
    const fLower = folder.toLowerCase();
    let score = 0;
    if (labelsLower.includes(fLower)) score += 10;
    else if (fLower.length >= 4 && combinedLower.includes(fLower)) score += 6;

    for (const code of extractCourseCodes(folder)) {
      if (mailCodes.has(code)) score += 8;
    }
    for (const tok of tokenizeFolder(folder)) {
      if (mailTokens.has(tok)) score += 2;
    }
    if (score > bestScore) {
      bestScore = score;
      bestFolder = folder;
    }
  }
  return bestScore > 0 ? bestFolder : "General";
}

export function inferCategoryForMail(mail: MailMessage): CalendarCategory {
  return inferCategoryFromText(`${mail.labels.join(" ")} ${mail.subject}`, mail.accountId);
}

/** Pick the highest-signal saved resource originating from a given email (PDF first). */
export function pickPreferredResourceForMail(
  resources: ReadonlyArray<ResourceItem>,
  mailId: string,
): ResourceItem | undefined {
  const matching = resources.filter((r) => r.sourceMailId === mailId);
  if (matching.length === 0) return undefined;
  return [...matching].sort(
    (a, b) => RESOURCE_LINK_PRIORITY[a.kind] - RESOURCE_LINK_PRIORITY[b.kind],
  )[0];
}

export function appendUniqueIds(
  existing: ReadonlyArray<string> | undefined,
  additions: ReadonlyArray<string>,
): string[] | undefined {
  const next = new Set(existing ?? []);
  for (const id of additions) {
    if (id) next.add(id);
  }
  return next.size > 0 ? Array.from(next) : undefined;
}

export function removeId(
  existing: ReadonlyArray<string> | undefined,
  targetId: string,
): string[] | undefined {
  if (!existing || existing.length === 0) return existing ? [] : undefined;
  const filtered = existing.filter((id) => id !== targetId);
  return filtered.length > 0 ? filtered : undefined;
}

function buildEventFromSuggestion(
  se: MailSuggestedEvent,
  mail: MailMessage,
  eventId: string,
  linkedResourceId: string | undefined,
  status: CalendarEvent["status"],
  notes: string,
): CalendarEvent {
  const isOvernight = Boolean(se.startTime && se.endTime && se.endTime < se.startTime);
  const endDate = isOvernight ? (shiftIsoDate(se.date, 1) ?? undefined) : undefined;
  return {
    id: eventId,
    title: se.title,
    date: se.date,
    endDate,
    startTime: se.startTime,
    endTime: se.endTime,
    location: se.location,
    category: se.category,
    color: CATEGORY_COLOR_MAP[se.category],
    status,
    notes,
    linkedResourceId,
    linkedResourceIds: linkedResourceId ? [linkedResourceId] : undefined,
    sourceMailId: mail.id,
  };
}

export function parseMailEventDraft(
  mail: MailMessage,
  resources: ReadonlyArray<ResourceItem>,
  eventId: string,
  suggestedOverride?: MailSuggestedEvent,
): CalendarEvent {
  const linkedResourceId = pickPreferredResourceForMail(resources, mail.id)?.id;
  if (suggestedOverride) {
    return buildEventFromSuggestion(
      suggestedOverride,
      mail,
      eventId,
      linkedResourceId,
      "confirmed",
      `From ${mail.fromName}: ${mail.preview}`,
    );
  }
  if (mail.suggestedEvent) {
    return buildEventFromSuggestion(
      mail.suggestedEvent,
      mail,
      eventId,
      linkedResourceId,
      "confirmed",
      `From ${mail.fromName}: ${mail.preview}`,
    );
  }
  const extracted = extractMailSuggestedEvents(mail);
  if (extracted[0]) {
    return buildEventFromSuggestion(
      extracted[0],
      mail,
      eventId,
      linkedResourceId,
      "provisional",
      mail.preview,
    );
  }
  const refIso = isValidIsoDate(mail.dateIso.slice(0, 10)) ? mail.dateIso.slice(0, 10) : todayIso();
  const category = inferCategoryForMail(mail);
  return {
    id: eventId,
    title: cleanEventTitle(mail.subject).slice(0, 80) || "Event",
    date: shiftIsoDate(refIso, 1) ?? offsetDateIso(1, refIso),
    location: extractLocationFromClause(`${mail.subject}\n${mail.body}`),
    category,
    color: CATEGORY_COLOR_MAP[category],
    status: "provisional",
    notes: mail.preview,
    linkedResourceId,
    linkedResourceIds: linkedResourceId ? [linkedResourceId] : undefined,
    sourceMailId: mail.id,
  };
}
