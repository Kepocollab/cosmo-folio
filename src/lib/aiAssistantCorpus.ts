import { findMatchingCalendarEvent, resolveMailSuggestedEvents } from "../components/Mail/mailHelpers";
import { findEventConflicts } from "./scheduleConflicts";
import type { AiActionOffer, AiCitation, AiTurnInput, AiTurnOutput } from "./aiAssistantTypes";
import type { CalendarEvent, MailMessage, ResourceItem, WorkspaceState } from "../types";

const STOPWORDS = new Set([
  "the", "and", "for", "with", "that", "this", "from", "what", "are", "you", "your", "have", "about",
  "les", "des", "une", "dans", "pour", "avec", "sur", "mes", "mon", "tous", "tout", "toutes", "est", "sont", "que", "qui",
]);

export function tokenizeQuery(text: string): string[] {
  return text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length >= 2 && !STOPWORDS.has(w));
}

export function scoreCorpusEntry(tokens: ReadonlyArray<string>, title: string, body: string, bonus = 0): number {
  if (tokens.length === 0) return bonus;
  const t = title.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  const b = body.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  let score = bonus;
  let hits = 0;
  for (const tok of tokens) {
    if (t.includes(tok)) { score += 5; hits += 1; }
    else if (b.includes(tok)) { score += 2; hits += 1; }
  }
  return hits > 0 ? score : 0;
}

export function extractResourceBodyText(r: ResourceItem): string {
  const parts = [r.content];
  if (r.slides) parts.push(r.slides.map((s) => `${s.title}: ${s.bullets.join("; ")}`).join("\n"));
  if (r.sheet) parts.push([r.sheet.columns.join(" | "), ...r.sheet.rows.map((row) => row.join(" | "))].join("\n"));
  return parts.filter(Boolean).join("\n") || r.excerpt;
}

export function extractResourceText(r: ResourceItem): string {
  return [r.title, r.folder, r.tags.join(" "), r.excerpt, extractResourceBodyText(r)].filter(Boolean).join("\n");
}

export function extractMailBodyText(m: MailMessage): string {
  const attText = m.attachments.map((att) => {
    const extra = att.sheet
      ? att.sheet.rows.map((r) => r.join(", ")).join(" ; ")
      : att.slides
        ? att.slides.map((s) => `${s.title}: ${s.bullets.join(", ")}`).join(" ; ")
        : "";
    return `${att.previewText}\n${extra}`.trim();
  }).join("\n");
  const replies = m.thread.map((r) => `${r.fromName}: ${r.body}`).join("\n");
  return [m.body, replies, attText].filter(Boolean).join("\n");
}

export function extractMailText(m: MailMessage): string {
  return `${m.subject}\nFrom: ${m.fromName} <${m.fromEmail}>\n${extractMailBodyText(m)}`;
}

export function pickSnippetLines(text: string, tokens: ReadonlyArray<string>, maxLines = 3): string[] {
  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter((l) => l.length > 8 && !l.startsWith("(Binary PDF"));
  if (tokens.length === 0) return lines.slice(0, maxLines);
  const scored = lines.map((line) => {
    const low = line.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
    const score = tokens.reduce((acc, tok) => acc + (low.includes(tok) ? 1 : 0), 0);
    return { line, score };
  });
  scored.sort((a, b) => b.score - a.score);
  const top = scored.filter((s) => s.score > 0).slice(0, maxLines).map((s) => s.line);
  return top.length > 0 ? top : lines.slice(0, maxLines);
}

export function buildUnscheduledMailEvents(state: WorkspaceState, includeMail = true) {
  if (!includeMail) return [];
  const out: Array<{ mail: MailMessage; suggested: ReturnType<typeof resolveMailSuggestedEvents>[number]; conflicts: CalendarEvent[] }> = [];
  for (const m of state.messages) {
    if (m.isArchived) continue;
    for (const se of resolveMailSuggestedEvents(m)) {
      if (!findMatchingCalendarEvent(m.id, se, state.events)) {
        const conflicts = findEventConflicts({ date: se.date, startTime: se.startTime, endTime: se.endTime }, state.events);
        out.push({ mail: m, suggested: se, conflicts });
      }
    }
  }
  return out.sort((a, b) => a.suggested.date.localeCompare(b.suggested.date));
}

export async function runGeminiGroundedTurn(
  input: AiTurnInput,
  contextBlock: string,
  citations: AiCitation[],
  actions: AiActionOffer[],
): Promise<{ reply: AiTurnOutput | null; fallbackNote?: string }> {
  const key = input.geminiApiKey?.trim();
  if (!key || typeof fetch === "undefined") return { reply: null };
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(key)}`;
  const systemPrompt = [
    "You are Folio AI, a concise student & community workspace assistant.",
    "Answer strictly from the provided emails, PDF attachments, resources, and calendar events.",
    "Use clear headings and bullet points; reply in the user's language (English or French).",
  ].join(" ");
  const controller = typeof AbortController !== "undefined" ? new AbortController() : null;
  const timeoutId = controller ? globalThis.setTimeout(() => controller.abort(), 20_000) : null;
  try {
    const res = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal: controller?.signal,
      body: JSON.stringify({
        contents: [{ role: "user", parts: [{ text: `${systemPrompt}\n\nWORKSPACE CONTEXT:\n${contextBlock}\n\nUSER QUESTION:\n${input.prompt}` }] }],
      }),
    });
    if (!res.ok) return { reply: null, fallbackNote: `Gemini API HTTP ${res.status} — answered with Folio Local AI` };
    const payload: unknown = await res.json();
    const candidates = (payload as { candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }> })?.candidates;
    const text = candidates?.[0]?.content?.parts?.map((p) => p.text ?? "").join("").trim();
    if (!text) return { reply: null, fallbackNote: "Gemini returned empty text — answered with Folio Local AI" };
    return {
      reply: {
        content: text,
        citations,
        actions,
        steps: ["Indexed workspace emails & PDFs", "Grounded Gemini 2.5 Flash response"],
        engineLabel: "Gemini 2.5 Flash",
      },
    };
  } catch (err) {
    const isAbort = err instanceof DOMException && err.name === "AbortError";
    return { reply: null, fallbackNote: isAbort ? "Gemini timed out — answered with Folio Local AI" : "Gemini unreachable — answered with Folio Local AI" };
  } finally {
    if (timeoutId !== null) globalThis.clearTimeout(timeoutId);
  }
}
