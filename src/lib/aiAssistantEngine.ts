import { formatEventDateLabel } from "../components/Mail/mailHelpers";
import { getState } from "../store/workspaceStore";
import {
  buildUnscheduledMailEvents, extractMailBodyText, extractMailText, extractResourceBodyText, extractResourceText,
  pickSnippetLines, runGeminiGroundedTurn, scoreCorpusEntry, tokenizeQuery,
} from "./aiAssistantCorpus";
import type { AiActionOffer, AiCitation, AiTurnInput, AiTurnOutput } from "./aiAssistantTypes";

export * from "./aiAssistantTypes";

const FETCH_INTENT_RE =
  /(?:\b(?:fetch|sync|pull|recupere(?:r)?|importe(?:r)?)\b[\s\S]{0,40}\b(?:e?mails?|inboxes?|courriels?|messages?|pdfs?|attachments?|pieces?\s+jointes?)\b|\b(?:tout(?:s|es)?\s+les\s+mails?|all\s+(?:my\s+)?(?:e?mails?|inboxes?))\b|^\s*(?:fetch|sync)(?:\s+all)?(?:\s+e?mails?)?\s*$)/i;
const PLAN_ALL_RE = /\b(?:plan\s+all|schedule\s+all|add\s+all\s+(?:deadlines|events)|planifie(?:r)?\s+tout|ajoute(?:r)?\s+tout)\b/i;
const SCHEDULE_RE = /\b(?:calendar|schedule|deadlines?|exams?|midterms?|quiz(?:zes)?|conflicts?|overlaps?|upcoming|events?|week|agenda|examens?|partiels?|calendrier|echeances?|emploi\s+du\s+temps)\b/i;
const DOC_ANALYSIS_RE = /\b(?:topics?|summary|summarize|analyze|analyse|explain|read|guide|handout|inside|contents?|notes?|resume|resumer)\b/i;
const PDF_LIST_RE = /\b(?:pdf|pdfs|attachment|attachments|handout|file|files|slides|csv|csvs|spreadsheet|piece(?:s)?\s+jointe(?:s)?|document(?:s)?)\b/i;
const REPLY_RE = /\b(?:draft|write|compose|reply|respond|repondre|redige(?:r)?|ecri(?:re|s))\b/i;
const GENERIC_ATT_TOKENS = new Set([
  "summarize", "summary", "list", "show", "attached", "attachment", "attachments", "pdf", "pdfs", "csv", "csvs",
  "file", "files", "slides", "handout", "handouts", "spreadsheet", "spreadsheets", "document", "documents",
  "piece", "pieces", "jointe", "jointes", "resume", "resumer", "mail", "mails", "email", "emails", "all", "my", "inside",
]);

export async function runAiAssistantTurn(input: AiTurnInput): Promise<AiTurnOutput> {
  const { prompt, state, includeMail, activeResourceId, activeMailId, pinnedResourceIds, callbacks } = input;
  const normalizedPrompt = prompt.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  const activeMessages = includeMail ? state.messages.filter((m) => !m.isArchived) : [];
  const totalAttachments = activeMessages.reduce((n, m) => n + m.attachments.length, 0);
  const tokens = tokenizeQuery(prompt);

  if (FETCH_INTENT_RE.test(normalizedPrompt) && !REPLY_RE.test(normalizedPrompt) && callbacks?.onFetchAllMail) {
    const res = await callbacks.onFetchAllMail();
    if (!res) {
      return {
        content: "### Mail & PDF Sync Paused\nCould not save synced emails and attachments locally (browser storage may be full or a sync is already running).",
        citations: [],
        actions: [{ kind: "open-digest", label: "Open AI Digest" }],
        steps: ["Attempted local mail & PDF sync", "Kept existing workspace state intact"],
        engineLabel: "Folio AI",
      };
    }
    const latestMessages = getState().messages;
    const citeSource = latestMessages.length >= state.messages.length ? latestMessages : state.messages;
    const citations: AiCitation[] = citeSource
      .filter((m) => !m.isArchived && m.attachments.length > 0)
      .sort((a, b) => Date.parse(b.dateIso) - Date.parse(a.dateIso))
      .slice(0, 6)
      .map((m) => ({ kind: "mail", id: m.id, label: m.subject, meta: `${m.attachments.length} file${m.attachments.length === 1 ? "" : "s"}` }));
    const actions: AiActionOffer[] = [{ kind: "open-digest", label: "Open AI Digest" }];
    if (res.unscheduledEventCount > 0) actions.push({ kind: "schedule-all", label: `Schedule all (${res.unscheduledEventCount})` });
    return {
      content: [
        "### Mail & PDF Sync Complete",
        `- **Emails scanned:** ${res.scannedMailCount}${res.newlyFetchedMailCount > 0 ? ` (${res.newlyFetchedMailCount} newly fetched)` : ""}`,
        `- **PDFs & attachments filed to Resources:** ${res.pdfCount} PDFs indexed${res.newlyFiledResourceCount > 0 ? `, ${res.newlyFiledResourceCount} new resource${res.newlyFiledResourceCount === 1 ? "" : "s"} saved` : " (all up to date)"}`,
        `- **Calendar items ready:** ${res.unscheduledEventCount} unscheduled deadline${res.unscheduledEventCount === 1 ? "" : "s"} detected across messages`,
        "",
        "Open **AI Digest** to browse every extracted PDF card and schedule events in one click.",
      ].join("\n"),
      citations,
      actions,
      steps: [
        `Fetched & scanned ${res.scannedMailCount} inbox messages`,
        `Extracted ${res.pdfCount} PDFs & attachments into Resources`,
        `Cross-checked ${res.unscheduledEventCount} deadlines against Calendar`,
      ],
      engineLabel: "Folio AI",
    };
  }

  if (PLAN_ALL_RE.test(normalizedPrompt) && callbacks?.onScheduleAllDigest) {
    const created = callbacks.onScheduleAllDigest();
    return {
      content: created > 0
        ? `### Planned ${created} Event${created === 1 ? "" : "s"}\nScheduled all unscheduled email events onto your Calendar and linked their PDFs/attachments automatically.`
        : "### Everything Is Already Planned\nEvery detected event across your active emails is already on your Calendar.",
      citations: [],
      actions: [{ kind: "open-digest", label: "View AI Digest" }],
      steps: ["Matched email dates against Calendar", `Scheduled ${created} event${created === 1 ? "" : "s"}`],
      engineLabel: "Folio AI",
    };
  }

  const pinnedSet = new Set(pinnedResourceIds);
  const scoredResources = state.resources
    .map((r) => ({ item: r, text: extractResourceText(r), score: scoreCorpusEntry(tokens, `${r.title} ${r.folder} ${r.kind}`, extractResourceText(r), (r.id === activeResourceId ? 6 : 0) + (pinnedSet.has(r.id) ? 5 : 0)) }))
    .filter((entry) => entry.score > 0).sort((a, b) => b.score - a.score).slice(0, 4);

  const scoredMails = activeMessages
    .map((m) => ({ item: m, text: extractMailText(m), score: scoreCorpusEntry(tokens, `${m.subject} ${m.fromName} ${m.attachments.map((a) => a.filename).join(" ")}`, extractMailText(m), m.id === activeMailId ? 6 : 0) }))
    .filter((entry) => entry.score > 0).sort((a, b) => b.score - a.score).slice(0, 4);

  const scoredEvents = state.events
    .map((ev) => ({ item: ev, score: scoreCorpusEntry(tokens, `${ev.title} ${ev.category} ${ev.location ?? ""}`, `${ev.date} ${ev.startTime ?? ""} ${ev.notes ?? ""}`) }))
    .filter((entry) => entry.score > 0).sort((a, b) => b.score - a.score).slice(0, 4);

  const citations: AiCitation[] = [
    ...scoredMails.slice(0, 3).map(({ item }) => ({ kind: "mail" as const, id: item.id, label: item.subject, meta: item.fromName })),
    ...scoredResources.slice(0, 3).map(({ item }) => ({ kind: "resource" as const, id: item.id, label: item.title, meta: `${item.folder} · ${item.kind.toUpperCase()}` })),
    ...scoredEvents.slice(0, 2).map(({ item }) => ({ kind: "event" as const, id: item.id, label: item.title, meta: formatEventDateLabel(item.date) })),
  ];

  let geminiFallbackNote: string | undefined;
  if (input.engineMode === "gemini" && input.geminiApiKey?.trim()) {
    const contextMails = scoredMails.length > 0
      ? scoredMails
      : activeMessages.slice(0, 6).map((item) => ({ item, text: extractMailText(item) }));
    const contextResources = scoredResources.length > 0
      ? scoredResources
      : state.resources.slice(0, 6).map((item) => ({ item, text: extractResourceText(item) }));
    const contextBlock = [
      ...contextMails.map(({ item, text }) => `[EMAIL: ${item.subject}]\n${text.slice(0, 900)}`),
      ...contextResources.map(({ item, text }) => `[RESOURCE (${item.kind}): ${item.title}]\n${text.slice(0, 900)}`),
      ...state.events.slice(0, 8).map((ev) => `[EVENT: ${ev.title}] ${ev.date} ${ev.startTime ?? ""}-${ev.endTime ?? ""} ${ev.location ?? ""}`),
    ].join("\n\n");
    const geminiTurn = await runGeminiGroundedTurn(input, contextBlock, citations, [{ kind: "fetch-mail", label: "Fetch mail & PDFs" }]);
    if (geminiTurn.reply) return geminiTurn.reply;
    geminiFallbackNote = geminiTurn.fallbackNote;
  }
  const withFallback = (steps: string[]): string[] => (geminiFallbackNote ? [geminiFallbackNote, ...steps] : steps);

  if (REPLY_RE.test(normalizedPrompt)) {
    const targetMail = scoredMails[0]?.item ?? activeMessages.find((m) => m.id === activeMailId) ?? activeMessages[0];
    if (targetMail) {
      const firstName = targetMail.fromName.split(/\s+/)[0] || "there";
      const draftBody = `Hi ${firstName},\n\nThanks for sending "${targetMail.subject}". I reviewed the details${targetMail.attachments.length > 0 ? ` and saved ${targetMail.attachments[0].filename}` : ""}, and I'll follow up shortly.\n\nBest,\n${state.userProfile?.name || "Alex"}`;
      return {
        content: `### Suggested Reply to ${targetMail.fromName}\n> **Subject:** Re: ${targetMail.subject}\n\n${draftBody}`,
        citations: [{ kind: "mail", id: targetMail.id, label: targetMail.subject, meta: targetMail.fromName }],
        actions: [{ kind: "compose-reply", label: "Open in Compose", composeDraft: { toEmail: targetMail.fromEmail, subject: `Re: ${targetMail.subject}`, body: draftBody } }],
        steps: withFallback([`Read thread "${targetMail.subject}"`, "Drafted concise reply"]),
        engineLabel: "Folio AI",
      };
    }
  }

  if (
    SCHEDULE_RE.test(normalizedPrompt)
    && !PDF_LIST_RE.test(normalizedPrompt)
    && !DOC_ANALYSIS_RE.test(normalizedPrompt)
    && (scoredResources[0]?.score ?? 0) < 10
  ) {
    const unscheduled = buildUnscheduledMailEvents(state, includeMail);
    const upcoming = [...state.events].filter((e) => e.status !== "done").sort((a, b) => a.date.localeCompare(b.date)).slice(0, 6);
    const lines = ["### Upcoming Schedule & Mail Deadlines"];
    for (const ev of upcoming) {
      lines.push(`- **${ev.title}** — ${formatEventDateLabel(ev.date)}${ev.startTime ? ` · ${ev.startTime}` : ""}${ev.location ? ` (${ev.location})` : ""}`);
    }
    if (unscheduled.length > 0) {
      lines.push("", `#### Detected in Mail (not yet scheduled: ${unscheduled.length})`);
      for (const item of unscheduled.slice(0, 5)) {
        const conflictNote = item.conflicts.length > 0 ? ` · Overlaps ${item.conflicts[0].title}` : "";
        lines.push(`- **${item.suggested.title}** — ${formatEventDateLabel(item.suggested.date)}${item.suggested.startTime ? ` · ${item.suggested.startTime}` : ""}${conflictNote}`);
      }
    }
    return {
      content: lines.join("\n"),
      citations: upcoming.slice(0, 4).map((ev) => ({ kind: "event", id: ev.id, label: ev.title, meta: formatEventDateLabel(ev.date) })),
      actions: unscheduled.length > 0 ? [{ kind: "schedule-all", label: `Schedule all (${unscheduled.length})` }] : [],
      steps: withFallback([`Checked ${state.events.length} Calendar events`, ...(includeMail ? [`Scanned ${activeMessages.length} emails for deadlines`] : ["Mail context excluded"])]),
      engineLabel: "Folio AI",
    };
  }

  const isGenericPdfListQuery =
    PDF_LIST_RE.test(normalizedPrompt) && tokens.length > 0 && tokens.every((tok) => GENERIC_ATT_TOKENS.has(tok));
  if (isGenericPdfListQuery || (PDF_LIST_RE.test(normalizedPrompt) && scoredResources.length === 0 && scoredMails.length === 0)) {
    const rows: string[] = ["### PDFs & Attachments Inside Your Emails"];
    const mailCites: AiCitation[] = [];
    for (const m of activeMessages) {
      for (const att of m.attachments) {
        rows.push(`- **${att.filename}** (${att.resourceKind.toUpperCase()} · ${att.sizeLabel}) — from *${m.fromName}*: ${pickSnippetLines(att.previewText, [], 1)[0] ?? m.subject}`);
        if (mailCites.length < 5) mailCites.push({ kind: "mail", id: m.id, label: att.filename, meta: m.fromName });
      }
    }
    if (rows.length === 1) rows.push("- No attachments found in your current inbox. Run **Fetch mail & PDFs** to pull fresh course packets.");
    return {
      content: rows.join("\n"),
      citations: mailCites,
      actions: [{ kind: "fetch-mail", label: "Fetch & file all PDFs" }, { kind: "open-digest", label: "Open AI Digest" }],
      steps: withFallback([`Scanned ${activeMessages.length} emails (${totalAttachments} attachments)`, "Indexed PDF handouts, slides & CSV tables"]),
      engineLabel: "Folio AI",
    };
  }

  if (scoredMails.length > 0 || scoredResources.length > 0 || scoredEvents.length > 0) {
    const lines: string[] = ["### Workspace Findings"];
    for (const { item } of scoredMails.slice(0, 2)) {
      const attBadge = item.attachments.length > 0 ? ` · ${item.attachments.map((a) => a.filename).join(", ")}` : "";
      lines.push(`- **Email — ${item.subject}** (${item.fromName}${attBadge}): ${pickSnippetLines(extractMailBodyText(item), tokens, 2).join(" ")}`);
    }
    for (const { item } of scoredResources.slice(0, 2)) {
      lines.push(`- **${item.kind.toUpperCase()} — ${item.title}** (${item.folder}): ${pickSnippetLines(extractResourceBodyText(item), tokens, 3).join(" ")}`);
    }
    for (const { item } of scoredEvents.slice(0, 2)) {
      lines.push(`- **Calendar — ${item.title}**: ${formatEventDateLabel(item.date)}${item.startTime ? ` · ${item.startTime}` : ""}${item.location ? ` · ${item.location}` : ""}`);
    }
    return {
      content: lines.join("\n"),
      citations,
      actions: [{ kind: "fetch-mail", label: "Fetch mail & PDFs" }],
      steps: withFallback([`Searched ${activeMessages.length} emails (${totalAttachments} attachments)`, `Checked ${state.resources.length} resources & ${state.events.length} events`]),
      engineLabel: "Folio AI",
    };
  }

  const unread = activeMessages.filter((m) => m.isUnread).length;
  const unscheduled = buildUnscheduledMailEvents(state, includeMail);
  return {
    content: [
      "### Folio Workspace Snapshot",
      `- **Mail:** ${activeMessages.length} active messages (${unread} unread) containing ${totalAttachments} attachment${totalAttachments === 1 ? "" : "s"}.`,
      `- **Resources:** ${state.resources.length} saved notes, PDFs, slide decks, and sheets.`,
      `- **Calendar:** ${state.events.length} scheduled events${unscheduled.length > 0 ? ` (+ ${unscheduled.length} ready to schedule from Mail)` : ""}.`,
      "",
      "Ask about any email, PDF handout, CSV table, or click **Fetch mail & PDFs** to extract everything automatically.",
    ].join("\n"),
    citations: activeMessages.slice(0, 3).map((m) => ({ kind: "mail", id: m.id, label: m.subject, meta: m.fromName })),
    actions: [{ kind: "fetch-mail", label: "Fetch mail & PDFs" }, ...(unscheduled.length > 0 ? [{ kind: "schedule-all" as const, label: `Schedule all (${unscheduled.length})` }] : [])],
    steps: withFallback([`Indexed ${activeMessages.length} emails & ${state.resources.length} resources`]),
    engineLabel: "Folio AI",
  };
}
