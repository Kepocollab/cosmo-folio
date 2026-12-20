import { isValidIsoDate, offsetDateIso, parseIsoDate, pad2, shiftIsoDate, todayIso } from "../lib/isoDate";
import type { CalendarCategory, MailMessage, MailSuggestedEvent } from "../types";

export interface InlineMatch { start: number; end: number; text: string; kind: "date" | "time" | "location"; }
export interface ParsedTimeResult { startTime?: string; endTime?: string; isDeadline?: boolean; }
export interface ParsedDateResult { date: string; explicit: boolean; }
const MONTHS: Record<string, number> = { jan: 0, january: 0, feb: 1, february: 1, mar: 2, march: 2, apr: 3, april: 3, may: 4, jun: 5, june: 5, jul: 6, july: 6, aug: 7, august: 7, sep: 8, sept: 8, september: 8, oct: 9, october: 9, nov: 10, november: 10, dec: 11, december: 11 };
const WEEKDAYS: Record<string, number> = { sunday: 0, sun: 0, monday: 1, mon: 1, tuesday: 2, tue: 2, tues: 2, wednesday: 3, wed: 3, thursday: 4, thu: 4, thur: 4, thurs: 4, friday: 5, fri: 5, saturday: 6, sat: 6 };
const NUM_WORDS: Record<string, number> = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10 };
const ABBREV = new Set("prof dr mr mrs ms st vs eg ie etc jr sr".split(" "));
const BAD_LOC_START = new Set([...Object.keys(MONTHS), ...Object.keys(WEEKDAYS), ..."general problem pset homework assignment detail details advance mind case time person total order progress fact short brief practice review class lecture chapter section draft discussion question questions exam quiz midterm final lab email mail reply update tomorrow today tonight weekend week morning afternoon evening night noon midnight the this that all any our your my their least most first second third last next front part full addition particular one two".split(" ")]);
const GENERIC_TITLES = new Set("meet meeting session slot event reminder update it we you they there here details".split(" "));
const MONTH_SRC = "jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t|tember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?";
const ISO_RE = /\b(\d{4})-(\d{2})-(\d{2})\b/;
const MONTH_DAY_RE = new RegExp(`\\b(${MONTH_SRC})\\s+(\\d{1,2})(?:st|nd|rd|th)?(?:,\\s*(\\d{4}))?\\b`, "i");
const DAY_MONTH_RE = new RegExp(`\\b(\\d{1,2})(?:st|nd|rd|th)?\\s+(${MONTH_SRC})(?:,?\\s*(\\d{4}))?\\b`, "i");
const SLASH_DATE_RE = /\b(\d{1,2})\/(\d{1,2})(?:\/(\d{4}))?\b/;
const IN_DAYS_RE = /\b(?:in\s+(\d{1,2}|one|two|three|four|five|six|seven|eight|nine|ten)\s+days?|(\d{1,2}|one|two|three|four|five|six|seven|eight|nine|ten)\s+days?\s+from\s+now)\b/i;
const WEEKDAY_NAME_SRC = "monday|tuesday|wednesday|thursday|friday|saturday|sunday|mon|tues?|wed|thu(?:rs?)?|fri|sat|sun";
const WEEKDAY_MONTH_DAY_RE = new RegExp(`\\b(?:(?:next|this|on)\\s+)?(?:${WEEKDAY_NAME_SRC}),?\\s+${MONTH_DAY_RE.source}`, "i");
const WEEKDAY_RE = /\b(?:(next|this|on)\s+)?(monday|tuesday|wednesday|thursday|friday|saturday|sunday|Mon|Tue|Tues|Wed|Thu|Thur|Thurs|Fri|Sat|Sun)\b/i;
const TIME_RANGE_SRC = "\\b(\\d{1,2})(?:([:h])(\\d{2})?)?\\s*(am|pm)?\\s*(?:[–—-]|\\bto\\b)\\s*(\\d{1,2})(?:([:h])(\\d{2})?)?\\s*(am|pm)?\\b";
const SINGLE_TIME_SRC = "\\b(\\d{1,2})(?::(\\d{2})|h(\\d{2})?)\\s*(am|pm)?\\b|\\b(\\d{1,2})\\s*(am|pm)\\b";
const LOC_PAREN_RE = /\([^()]{0,36}(?:\d{1,2}[:h]\d{0,2}|\d{1,2}\s*(?:am|pm))[^,)]{0,24}(?:,\s*|\s+(?:in|at)\s+)([A-Z][A-Za-z0-9 &'-]{2,40}?)\s*\)/;
const LOC_PREFIX_RE = /\b(?:[Ll]ocation\s*:\s*|[Ii]n\s+|[Aa]t\s+)(Room\s+[A-Za-z0-9-]+|[A-Z][A-Za-z0-9&'-]*(?:\s+[A-Z0-9][A-Za-z0-9&'-]*){0,4})(?=[.,;\n)]|\s+(?:for|with|before|after|from|to|on|and|or|at|is|are|will|if|when|who|this|that|tomorrow|today)\b|$)|\b(Room\s+\d+[A-Za-z0-9-]*)(?=[.,;\n)]|\s+(?:for|with|before|after|from|to|on|and|or|at|is)\b|$)/g;
const DEADLINE_CUE_RE = /\b(?:due|deadline|before|by|submit(?:ted|ting)?)\b/i;
const CANCEL_RE = /\b(?:cancell?ed|postponed|called\s+off|no\s+longer\s+happening)\b/i;
const COURSE_CODE_RE = /\b[A-Z]{2,5}\s?\d{3}\b/;

const isValidClock = (h: number, min: number, mer?: string): boolean => min >= 0 && min <= 59 && (mer ? h >= 1 && h <= 12 : h >= 0 && h <= 23);
const to24hNum = (h: number, mer?: string): number => (mer === "pm" && h < 12 ? h + 12 : mer === "am" && h === 12 ? 0 : h);
const addOneHour = (hhmm: string): string | undefined => { const h = Number(hhmm.slice(0, 2)); return h < 23 ? `${pad2(h + 1)}:${hhmm.slice(3, 5)}` : undefined; };
const resolveRef = (refIso?: string): string => (refIso && isValidIsoDate(refIso.slice(0, 10)) ? refIso.slice(0, 10) : todayIso());

function resolveRollover(refIso: string, month: number, day: number, explicitYear?: string): string | null {
  const ref = parseIsoDate(refIso) ?? new Date();
  let year = explicitYear ? Number(explicitYear) : ref.getFullYear();
  if (!isValidIsoDate(`${year}-${pad2(month + 1)}-${pad2(day)}`)) return null;
  if (!explicitYear) {
    const diff = (new Date(year, month, day).getTime() - new Date(ref.getFullYear(), ref.getMonth(), ref.getDate()).getTime()) / 86_400_000;
    if (diff < -30 && isValidIsoDate(`${year + 1}-${pad2(month + 1)}-${pad2(day)}`)) year += 1;
  }
  return `${year}-${pad2(month + 1)}-${pad2(day)}`;
}

export const isCancelledClause = (text: string): boolean => CANCEL_RE.test(text);

export function inferCategoryFromText(text: string, accountId?: string, subjectText?: string): CalendarCategory {
  if (accountId === "acc-community") return "community";
  const subjLower = subjectText?.toLowerCase() ?? "";
  const lower = text.toLowerCase();
  const examRe = /\b(?:midterm|final\s+(?:exam|test|assessment)|finals|exam|quiz)\b/;
  const deadlineRe = /\b(?:due|deadline|submit|submission)\b/;
  if (subjLower && examRe.test(subjLower)) return "exam";
  if (subjLower && deadlineRe.test(subjLower)) return "deadline";
  if (examRe.test(lower)) return "exam";
  if (deadlineRe.test(lower)) return "deadline";
  if (/\b(?:robotics|club|demo\s+night|sprint|society)\b/.test(lower)) return "club";
  if (/\b(?:pantry|mutual\s+aid|volunteer|community\s+hub|clinic)\b/.test(lower)) return "community";
  if (/\b(?:lecture|office\s+hours|seminar|lab|recitation|workshop|tutorial)\b/.test(lower) || COURSE_CODE_RE.test(text)) return "course";
  return "personal";
}

function parseSlashDate(text: string, m: RegExpExecArray, baseRef: string): string | null {
  if (/\b(?:grade|score|part|page|v)\s*$/i.test(text.slice(Math.max(0, m.index - 10), m.index))) return null;
  if (/^\s*(?:of|full|more)\b/i.test(text.slice(m.index + m[0].length, m.index + m[0].length + 6))) return null;
  const [a, b] = [Number(m[1]), Number(m[2])];
  const isEuro = a > 12 && b >= 1 && b <= 12;
  return resolveRollover(baseRef, (isEuro ? b : a) - 1, isEuro ? a : b, m[3]);
}

export function extractDateFromClause(text: string, refIso: string): ParsedDateResult {
  const baseRef = resolveRef(refIso);
  const isoM = ISO_RE.exec(text);
  if (isoM && isValidIsoDate(isoM[0])) return { date: isoM[0], explicit: true };
  const md = MONTH_DAY_RE.exec(text);
  if (md) { const r = resolveRollover(baseRef, MONTHS[md[1].toLowerCase()], Number(md[2]), md[3]); if (r) return { date: r, explicit: true }; }
  const dm = DAY_MONTH_RE.exec(text);
  if (dm) { const r = resolveRollover(baseRef, MONTHS[dm[2].toLowerCase()], Number(dm[1]), dm[3]); if (r) return { date: r, explicit: true }; }
  const sd = SLASH_DATE_RE.exec(text);
  if (sd) { const r = parseSlashDate(text, sd, baseRef); if (r) return { date: r, explicit: true }; }
  const inD = IN_DAYS_RE.exec(text);
  if (inD) {
    const raw = (inD[1] ?? inD[2] ?? "").toLowerCase();
    const delta = NUM_WORDS[raw] ?? Number(raw);
    if (Number.isFinite(delta) && delta >= 0) return { date: offsetDateIso(delta, baseRef), explicit: true };
  }
  if (/\btomorrow\b/i.test(text)) return { date: offsetDateIso(1, baseRef), explicit: true };
  if (/\b(?:today|tonight)\b/i.test(text)) return { date: baseRef, explicit: true };
  if (/\bthis\s+weekend\b/i.test(text)) { const d = (parseIsoDate(baseRef) ?? new Date()).getDay(); return { date: offsetDateIso(d === 0 || d === 6 ? 0 : 6 - d, baseRef), explicit: true }; }
  if (/\bnext\s+week\b/i.test(text)) return { date: offsetDateIso(7, baseRef), explicit: true };
  const wd = WEEKDAY_RE.exec(text);
  if (wd && (wd[2].length > 5 || wd[1] || /^[A-Z]/.test(wd[2]))) {
    const refDay = (parseIsoDate(baseRef) ?? new Date()).getDay();
    let delta = (WEEKDAYS[wd[2].toLowerCase()] - refDay + 7) % 7;
    if (wd[1]?.toLowerCase() === "next" && delta === 0) delta = 7;
    return { date: offsetDateIso(delta, baseRef), explicit: true };
  }
  return { date: shiftIsoDate(baseRef, 1) ?? offsetDateIso(1, baseRef), explicit: false };
}

export function extractTimeFromClause(text: string): ParsedTimeResult {
  const cleaned = text.replace(/\b\d{4}-\d{2}-\d{2}\b/g, " ");
  const rangeRe = new RegExp(TIME_RANGE_SRC, "gi");
  let rm: RegExpExecArray | null;
  while ((rm = rangeRe.exec(cleaned)) !== null) {
    if ((!rm[2] && !rm[4] && !rm[6] && !rm[8]) || (rm[2] === ":" && !rm[3]) || (rm[6] === ":" && !rm[7])) continue;
    const [sh, smin, eh, emin] = [Number(rm[1]), Number(rm[3] ?? 0), Number(rm[5]), Number(rm[7] ?? 0)];
    const endMer = rm[8]?.toLowerCase();
    const startMer = rm[4]?.toLowerCase() ?? (endMer && (eh === 12 ? sh === 12 : sh <= eh || sh === 12) ? endMer : undefined);
    const resolvedEndMer = endMer ?? (startMer === "am" && eh === 12 && sh !== 12 ? "pm" : rm[4]?.toLowerCase());
    if (!isValidClock(sh, smin, startMer) || !isValidClock(eh, emin, resolvedEndMer)) continue;
    const [sh24, eh24] = [to24hNum(sh, startMer), to24hNum(eh, resolvedEndMer)];
    const [startTime, rawEnd] = [`${pad2(sh24)}:${pad2(smin)}`, `${pad2(eh24)}:${pad2(emin)}`];
    const isOvernight = sh24 >= 18 && eh24 <= 6 && rawEnd !== startTime;
    return { startTime, endTime: rawEnd > startTime || isOvernight ? rawEnd : undefined };
  }
  const singleRe = new RegExp(SINGLE_TIME_SRC, "gi");
  let sm: RegExpExecArray | null;
  while ((sm = singleRe.exec(cleaned)) !== null) {
    const [h, min, mer] = [Number(sm[1] ?? sm[5]), Number(sm[2] ?? sm[3] ?? 0), (sm[4] ?? sm[6])?.toLowerCase()];
    if (!isValidClock(h, min, mer)) continue;
    const startTime = `${pad2(to24hNum(h, mer))}:${pad2(min)}`;
    const isDeadline = DEADLINE_CUE_RE.test(cleaned);
    return { startTime, endTime: isDeadline ? undefined : addOneHour(startTime), isDeadline };
  }
  return {};
}

function isCleanLocation(candidate: string): boolean {
  const trimmed = candidate.trim();
  const first = trimmed.split(/\s+/)[0]?.toLowerCase().replace(/[^a-z]/g, "") ?? "";
  return trimmed.length >= 3 && first.length > 0 && !BAD_LOC_START.has(first) && !/^\d{1,2}[:h]?\d{0,2}\s*(?:am|pm)?$/i.test(trimmed);
}

export function extractLocationFromClause(text: string): string | undefined {
  const pm = LOC_PAREN_RE.exec(text);
  if (pm?.[1] && isCleanLocation(pm[1])) return pm[1].trim();
  const re = new RegExp(LOC_PREFIX_RE.source, "g");
  let m: RegExpExecArray | null;
  while ((m = re.exec(text)) !== null) {
    const cand = (m[1] ?? m[2] ?? "").trim();
    if (isCleanLocation(cand)) return cand;
  }
  return undefined;
}

export function cleanEventTitle(raw: string): string {
  const s = raw.replace(/^(?:\s*(?:re|fwd?|fw|reminder|update|notice|courtesy notice)\s*:\s*)+/i, "").replace(/^\s*\[[^\]]{1,24}\]\s*/, "").replace(/\s*\([^)]*(?:\d{1,2}[:h]\d{0,2}|am|pm)[^)]*\)\s*/gi, " ").replace(/\s+(?:flyer|poster)\s*$/i, "").replace(/[\s.,;:—–-]+$/, "").replace(/\s{2,}/g, " ").trim();
  return s ? `${s[0].toUpperCase()}${s.slice(1)}` : "";
}

function deriveClauseTitle(clause: string, fallbackSubject: string): string {
  const patterns = [
    /(?:finalized|shared|attached)\s+(?:the\s+)?(?:flyer|poster|schedule|sheet)\s+for\s+(?:our|the|a)?\s*(?:free\s+)?([^,.()\n]+?)(?=\s+(?:on|from|at|in|tomorrow|today|next|this)\b|$)/i,
    /(?:added|scheduled|booked|set up)\s+(?:an?|our|the)?\s*([^,.()\n]+?)(?:\s+slot)?(?=\s+(?:on|from|at|in|tomorrow|today|next|this)\b|$)/i,
    /^([^,.()\n]{3,64}?)\s+(?:is\s+on|runs|starts|begins|from\s+\d|on\s+(?:mon|tue|wed|thu|fri|sat|sun|jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec|\d{4}-))/i,
  ];
  for (const re of patterns) {
    const raw = re.exec(clause.trim())?.[1];
    if (!raw) continue;
    const pruned = cleanEventTitle(raw.replace(/^(?:i|we|hi|hello|hey|please|note|the|a|an|our|my|free)\s+/gi, "").replace(/^(?:the|a|an|our|my|free)\s+/gi, ""));
    if (pruned.length >= 3 && pruned.length <= 72 && !GENERIC_TITLES.has(pruned.toLowerCase())) return pruned;
  }
  return cleanEventTitle(fallbackSubject).slice(0, 80) || "Event";
}

function splitSentences(text: string): string[] {
  const out: string[] = [];
  for (const line of text.replace(/\r\n?/g, "\n").split(/\n+/)) {
    const parts = line.trim().split(/([.!?]+)\s+/);
    let buf = "";
    for (let i = 0; i < parts.length; i += 2) {
      const seg = parts[i] ?? "";
      const punct = parts[i + 1] ?? "";
      buf = buf ? `${buf} ${seg}` : seg;
      const tail = seg.trim().split(/\s+/).pop() ?? "";
      if (punct.includes(".") && (ABBREV.has(tail.toLowerCase()) || /^[A-Z]$/.test(tail))) buf += punct;
      else { if (buf.trim()) out.push(buf.trim()); buf = ""; }
    }
    if (buf.trim()) out.push(buf.trim());
  }
  return out;
}

const titleKey = (t: string): string => t.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim().split(" ").slice(0, 3).join(" ");
const locOverlap = (a?: string, b?: string): boolean => Boolean(a && b && (a.toLowerCase().includes(b.toLowerCase()) || b.toLowerCase().includes(a.toLowerCase())));

export function extractMailSuggestedEvents(mail: MailMessage, refIso?: string): MailSuggestedEvent[] {
  const baseRef = resolveRef(refIso ?? mail.dateIso);
  const explicit: MailSuggestedEvent[] = [];
  const results: MailSuggestedEvent[] = [];
  const pushUnique = (ev: MailSuggestedEvent, explicitDate: boolean, fromCurated: boolean): void => {
    const key = titleKey(ev.title);
    const dup = results.some((r) => {
      if (r.date === ev.date && r.startTime === ev.startTime && (titleKey(r.title) === key || !explicitDate || fromCurated)) return true;
      if (!fromCurated && explicit.includes(r)) {
        if (ev.startTime && r.startTime === ev.startTime && (!explicitDate || titleKey(r.title) === key || locOverlap(r.location, ev.location) || (ev.title.toLowerCase().includes("office") && r.title.toLowerCase().includes("office")))) return true;
        if (!ev.startTime && ((r.date === ev.date && (!ev.location || locOverlap(r.location, ev.location))) || (!r.startTime && locOverlap(r.location, ev.location)))) return true;
      }
      return false;
    });
    if (!dup) { if (fromCurated) explicit.push(ev); results.push(ev); }
  };
  for (const se of mail.suggestedEvents ?? []) pushUnique(se, true, true);
  if (mail.suggestedEvent) pushUnique(mail.suggestedEvent, true, true);
  const subjectCtx = `${mail.labels.join(" ")} ${mail.subject}`;
  const scanText = (text: string, clauseRef: string): void => {
    let pendingLocation: string | undefined;
    for (const clause of splitSentences(text)) {
      if (isCancelledClause(clause)) continue;
      const dateInfo = extractDateFromClause(clause, clauseRef);
      const timeInfo = extractTimeFromClause(clause);
      if (!dateInfo.explicit && !timeInfo.startTime) {
        if (/^\s*location\s*:/i.test(clause)) {
          pendingLocation = extractLocationFromClause(clause) ?? pendingLocation;
        }
        continue;
      }
      if (explicit.length > 0 && !timeInfo.startTime && (/\?\s*$/.test(clause) || /\b(?:before|during|after)\s+(?:our|the|this|that)\b/i.test(clause))) continue;
      const location = extractLocationFromClause(clause) ?? pendingLocation;
      pendingLocation = undefined;
      pushUnique({ title: deriveClauseTitle(clause, mail.subject), date: dateInfo.date, startTime: timeInfo.startTime, endTime: timeInfo.endTime, location, category: inferCategoryFromText(`${subjectCtx} ${clause}`, mail.accountId, subjectCtx) }, dateInfo.explicit, false);
    }
  };
  scanText(mail.body, baseRef);
  for (const reply of mail.thread) {
    const rRef = resolveRef(reply.dateIso || baseRef);
    if (reply.isSelf && !extractDateFromClause(reply.body, rRef).explicit && !new RegExp(TIME_RANGE_SRC, "i").test(reply.body)) continue;
    scanText(reply.body, rRef);
  }
  if (results.length === 0) scanText(mail.subject, baseRef);
  return results;
}

export function findInlineDateTimeMatches(text: string, refIso?: string): InlineMatch[] {
  const baseRef = resolveRef(refIso);
  const candidates: InlineMatch[] = [];
  const add = (re: RegExp, kind: InlineMatch["kind"], check?: (m: RegExpExecArray) => boolean) => {
    const g = new RegExp(re.source, re.flags.includes("g") ? re.flags : `${re.flags}g`);
    let m: RegExpExecArray | null;
    while ((m = g.exec(text)) !== null) if (!check || check(m)) candidates.push({ start: m.index, end: m.index + m[0].length, text: m[0], kind });
  };
  add(new RegExp(TIME_RANGE_SRC, "gi"), "time", (m) => Boolean(m[2] || m[4] || m[6] || m[8]));
  add(new RegExp(SINGLE_TIME_SRC, "gi"), "time", (m) => isValidClock(Number(m[1] ?? m[5]), Number(m[2] ?? m[3] ?? 0), (m[4] ?? m[6])?.toLowerCase()));
  add(ISO_RE, "date", (m) => isValidIsoDate(m[0]));
  add(SLASH_DATE_RE, "date", (m) => Boolean(parseSlashDate(text, m, baseRef)));
  add(WEEKDAY_MONTH_DAY_RE, "date");
  add(MONTH_DAY_RE, "date"); add(DAY_MONTH_RE, "date"); add(IN_DAYS_RE, "date");
  add(/\b(?:tomorrow|today|tonight|this\s+weekend|next\s+week)\b/i, "date");
  add(WEEKDAY_RE, "date", (m) => m[2].length > 5 || Boolean(m[1]) || /^[A-Z]/.test(m[2]));
  add(LOC_PREFIX_RE, "location", (m) => isCleanLocation(m[1] ?? m[2] ?? ""));
  const lpRe = new RegExp(LOC_PAREN_RE.source, "g");
  let lpm: RegExpExecArray | null;
  while ((lpm = lpRe.exec(text)) !== null) {
    const loc = lpm[1]?.trim();
    if (!loc || !isCleanLocation(loc)) continue;
    const start = lpm.index + lpm[0].replace(/\s*\)$/, "").length - loc.length;
    candidates.push({ start, end: start + loc.length, text: loc, kind: "location" });
  }
  candidates.sort((a, b) => a.start - b.start || (b.end - b.start) - (a.end - a.start));
  const merged: InlineMatch[] = [];
  for (const c of candidates) if (!merged.length || c.start >= merged[merged.length - 1].end) merged.push(c);
  return merged;
}

export function parseQuickEventInput(query: string, refIso?: string): MailSuggestedEvent | null {
  const trimmed = query.trim();
  if (!trimmed) return null;
  const baseRef = resolveRef(refIso);
  const dateInfo = extractDateFromClause(trimmed, baseRef);
  const timeInfo = extractTimeFromClause(trimmed);
  if (!dateInfo.explicit && !timeInfo.startTime) return null;
  const matches = findInlineDateTimeMatches(trimmed, baseRef);
  let location = extractLocationFromClause(trimmed);
  if (!location && matches.length > 0) {
    const tail = trimmed.slice(matches[matches.length - 1].end).replace(/^[\s,–—-]+/, "").trim();
    if (/^[A-Z]/.test(tail) && isCleanLocation(tail) && tail.split(/\s+/).length <= 5) location = tail;
  }
  let title = trimmed;
  for (const m of [...matches].reverse()) title = `${title.slice(0, m.start)} ${title.slice(m.end)}`;
  if (location) {
    const escapedLoc = location.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    title = title.replace(new RegExp(`(?<![A-Za-z0-9])${escapedLoc}(?![A-Za-z0-9])`, "i"), " ");
  }
  title = cleanEventTitle(title.replace(/\b(?:on|at|in|from|by|before)\s*$/i, "").replace(/\b(?:on|at|in|from)\s+(?=[,]|$)/gi, " "));
  if (title.replace(/[^a-zA-Z]/g, "").length < 2) return null;
  return { title: title.slice(0, 80), date: dateInfo.explicit ? dateInfo.date : baseRef, startTime: timeInfo.startTime, endTime: timeInfo.endTime, location, category: inferCategoryFromText(trimmed) };
}
