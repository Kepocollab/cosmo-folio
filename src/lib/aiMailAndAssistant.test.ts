import { beforeEach, describe, expect, it, vi } from "vitest";
import { buildLiveCampusMailBatch } from "../data/liveMailFeed";
import { clampDockWidth, computeMaxDockWidth, DEFAULT_DOCK_WIDTH, MAX_DOCK_WIDTH, MIN_DOCK_WIDTH } from "../components/AiDock/dockState";
import { getState, workspaceActions } from "../store/workspaceStore";
import { runAiAssistantTurn } from "./aiAssistantEngine";
import { buildAiMailDigestReport, refreshAiMailDigestReport } from "./aiMailDigest";
import { parseEmlToMailMessage, parseMailboxTextToMessages } from "./emlParser";

describe("AI Mail & PDF fetch pipeline, digest, assistant engine, and dock geometry", () => {
  beforeEach(() => {
    workspaceActions.resetDemoData();
  });

  it("extracts readable text & page count from base64 PDF inside .eml while preserving disclosure note", () => {
    const pdfPayload = "%PDF-1.4\n1 0 obj << /Type /Pages /Count 2 >>\n2 0 obj << /Type /Page >>\n3 0 obj << /Type /Page >>\nBT (Lecture 12 Dynamic Programming Notes) Tj ET";
    const eml = [
      "From: Prof. Brooks <ebrooks@oakridge.edu>",
      "Subject: Lecture 12 PDF",
      'Content-Type: multipart/mixed; boundary="b"',
      "",
      "--b",
      'Content-Type: text/plain; charset="utf-8"',
      "",
      "Slides and PDF attached.",
      "--b",
      'Content-Type: application/pdf; name="lecture12.pdf"',
      'Content-Disposition: attachment; filename="lecture12.pdf"',
      "Content-Transfer-Encoding: base64",
      "",
      btoa(pdfPayload),
      "--b--",
    ].join("\r\n");

    let seq = 0;
    const msg = parseEmlToMailMessage(eml, "acc-campus", (p) => `${p}-${++seq}`);
    expect(msg?.attachments).toHaveLength(1);
    expect(msg?.attachments[0].previewText).toContain("Lecture 12 Dynamic Programming Notes");
    expect(msg?.attachments[0].previewText).toContain("2 pages");
    expect(msg?.attachments[0].previewText).toContain("Binary PDF content is not persisted via .eml import");
  });

  it("splits multi-message .mbox payloads into separate MailMessages", () => {
    const mbox = [
      "From prof@oakridge.edu Mon Dec 14 09:00:00 2026",
      "From: Prof. Brooks <ebrooks@oakridge.edu>",
      "Subject: First Mbox Thread",
      "",
      "First message body.",
      "From maya@oakridge-aid.org Tue Dec 15 10:30:00 2026",
      "From: Maya Patel <maya@oakridge-aid.org>",
      "Subject: Second Mbox Thread",
      "",
      "Second message body.",
    ].join("\n");

    let seq = 0;
    const msgs = parseMailboxTextToMessages(mbox, "acc-campus", (p) => `${p}-${++seq}`);
    expect(msgs).toHaveLength(2);
    expect(msgs[0].subject).toBe("First Mbox Thread");
    expect(msgs[1].subject).toBe("Second Mbox Thread");

    // Single .eml with a body line starting with "From <name> ... 2026" must NOT falsely split
    const trickyEml = [
      "From: Maya Patel <maya@oakridge-aid.org>",
      "Subject: Grant follow-up",
      "",
      "Notes below:",
      "From Maya about the 2026 grant timeline.",
    ].join("\n");
    const singleParsed = parseMailboxTextToMessages(trickyEml, "acc-community", (p) => `${p}-${++seq}`);
    expect(singleParsed).toHaveLength(1);
    expect(singleParsed[0].subject).toBe("Grant follow-up");
    expect(singleParsed[0].body).toContain("From Maya about the 2026 grant timeline.");
  });

  it("fetches live mail batch, auto-files all PDFs/slides/CSVs idempotently, and restores cleanly on Undo", () => {
    const initialCount = getState().messages.length;
    const initialResCount = getState().resources.length;
    const batch = buildLiveCampusMailBatch();

    const first = workspaceActions.syncAllMailAndAttachments(batch, null);
    expect(first).not.toBeNull();
    if (!first) return;
    expect(first.newlyFetchedIds.length).toBe(batch.length);
    expect(first.newlyFiledResourceIds.length).toBeGreaterThan(0);
    expect(getState().messages.length).toBe(initialCount + batch.length);
    expect(getState().resources.length).toBe(initialResCount + first.newlyFiledResourceIds.length);

    // Second run must be 100% idempotent (zero duplicate messages or resources)
    const second = workspaceActions.syncAllMailAndAttachments(batch, null);
    expect(second).not.toBeNull();
    if (!second) return;
    expect(second.newlyFetchedIds).toHaveLength(0);
    expect(second.newlyFiledResourceIds).toHaveLength(0);

    // Digest report reflects all scanned emails, PDFs, and detected events; refresh preserves New badges
    const digest = buildAiMailDigestReport(getState(), {
      accountId: null,
      newlyFetchedMailIds: new Set(first.newlyFetchedIds),
      newlyFiledResourceIds: new Set(first.newlyFiledResourceIds),
    });
    const refreshedDigest = refreshAiMailDigestReport(getState(), digest);
    expect(refreshedDigest?.attachments.some((a) => a.isNew)).toBe(true);
    expect(refreshedDigest?.generatedAt).toBe(digest.generatedAt);
    expect(digest.scannedMailCount).toBeGreaterThanOrEqual(batch.length);
    expect(digest.pdfCount).toBeGreaterThanOrEqual(4);
    expect(digest.attachments.some((a) => a.filename === "CS201-Dynamic-Programming-Handout.pdf")).toBe(true);
    expect(digest.unscheduledEventCount).toBeGreaterThan(0);

    // Bulk schedule detected events and verify bidirectional link back to PDFs
    const entries = digest.events
      .filter((e) => !e.scheduledEventId)
      .map((e) => ({ mail: getState().messages.find((m) => m.id === e.mailId)!, suggested: e.suggested }));
    const scheduled = workspaceActions.scheduleDigestEventsBatch(entries);
    expect(scheduled?.createdEvents.length).toBe(entries.length);
    const dpEvent = getState().events.find((e) => e.title === "CS 201 DP Review Lab");
    expect(dpEvent?.linkedResourceIds?.length).toBeGreaterThan(0);

    // Undo restores exact pre-fetch snapshot
    expect(workspaceActions.restoreWorkspaceSnapshot(first.snapshot)).toBe(true);
    expect(getState().messages.length).toBe(initialCount);
    expect(getState().resources.length).toBe(initialResCount);
  });

  it("handles English & French AI fetch intents, PDF Q&A, schedule scan, and reply drafting", async () => {
    const fetchSpy = vi.fn(async () => {
      const res = workspaceActions.syncAllMailAndAttachments(buildLiveCampusMailBatch(), null);
      if (!res) return null;
      const report = buildAiMailDigestReport(getState(), {
        accountId: null,
        newlyFetchedMailIds: new Set(res.newlyFetchedIds),
        newlyFiledResourceIds: new Set(res.newlyFiledResourceIds),
      });
      return {
        scannedMailCount: report.scannedMailCount,
        newlyFetchedMailCount: report.newlyFetchedMailCount,
        pdfCount: report.pdfCount,
        newlyFiledResourceCount: report.newlyFiledResourceCount,
        unscheduledEventCount: report.unscheduledEventCount,
      };
    });

    const frFetch = await runAiAssistantTurn({
      prompt: "Récupère tous les mails et les pdf dedans",
      state: getState(),
      includeMail: true,
      activeResourceId: null,
      activeMailId: null,
      pinnedResourceIds: [],
      engineMode: "local",
      callbacks: { onFetchAllMail: fetchSpy },
    });
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    expect(frFetch.content).toContain("Mail & PDF Sync Complete");
    expect(frFetch.actions.some((a) => a.kind === "open-digest")).toBe(true);
    // Citations after fetch must include newly fetched emails (not stale pre-fetch state)
    expect(frFetch.citations.some((c) => c.label.includes("Dynamic Programming") || c.label.includes("Problem Set 6"))).toBe(true);

    // "Analyze my CS 201 Midterm Guide" must NOT hijack into mail sync or generic Upcoming Schedule
    const analyzeTurn = await runAiAssistantTurn({
      prompt: "Analyze my CS 201 Midterm Guide",
      state: getState(),
      includeMail: true,
      activeResourceId: null,
      activeMailId: null,
      pinnedResourceIds: [],
      engineMode: "local",
      callbacks: { onFetchAllMail: fetchSpy },
    });
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    expect(analyzeTurn.content.toLowerCase()).toContain("dijkstra");
    expect(analyzeTurn.content).not.toContain("Upcoming Schedule");

    // Quick prompt "Summarize my attached PDFs & CSVs" must list email attachments directly
    const pdfSummary = await runAiAssistantTurn({
      prompt: "Summarize my attached PDFs & CSVs",
      state: getState(),
      includeMail: true,
      activeResourceId: null,
      activeMailId: null,
      pinnedResourceIds: [],
      engineMode: "local",
    });
    expect(pdfSummary.content).toContain("PDFs & Attachments Inside Your Emails");
    expect(pdfSummary.content).toContain("CS201-Dynamic-Programming-Handout.pdf");

    // includeMail: false must exclude mail deadlines from schedule scan
    const noMailSchedule = await runAiAssistantTurn({
      prompt: "What deadlines and exams are coming up?",
      state: getState(),
      includeMail: false,
      activeResourceId: null,
      activeMailId: null,
      pinnedResourceIds: [],
      engineMode: "local",
    });
    expect(noMailSchedule.content).not.toContain("Detected in Mail");
    expect(noMailSchedule.actions).toHaveLength(0);

    const pdfQa = await runAiAssistantTurn({
      prompt: "What topics are in CS201-Midterm-Guide.pdf?",
      state: getState(),
      includeMail: true,
      activeResourceId: null,
      activeMailId: null,
      pinnedResourceIds: [],
      engineMode: "local",
    });
    expect(pdfQa.content.toLowerCase()).toContain("dijkstra");
    expect(pdfQa.citations.length).toBeGreaterThan(0);

    const replyTurn = await runAiAssistantTurn({
      prompt: "Draft a reply to Prof. Brooks",
      state: getState(),
      includeMail: true,
      activeResourceId: null,
      activeMailId: "mail-cs201-officehours",
      pinnedResourceIds: [],
      engineMode: "local",
    });
    expect(replyTurn.actions.some((a) => a.kind === "compose-reply")).toBe(true);

    const scheduleTurn = await runAiAssistantTurn({
      prompt: "What deadlines and exams are coming up?",
      state: getState(),
      includeMail: true,
      activeResourceId: null,
      activeMailId: null,
      pinnedResourceIds: [],
      engineMode: "local",
    });
    expect(scheduleTurn.content).toContain("Upcoming Schedule");
  });

  it("fails closed (returns null & preserves state) when QuotaExceededError blocks mail sync or batch schedule", async () => {
    const beforeMailCount = getState().messages.length;
    const beforeResCount = getState().resources.length;
    const beforeEvtCount = getState().events.length;
    const digest = buildAiMailDigestReport(getState(), { accountId: null });
    const entries = digest.events
      .filter((e) => !e.scheduledEventId)
      .map((e) => ({ mail: getState().messages.find((m) => m.id === e.mailId)!, suggested: e.suggested }));
    expect(entries.length).toBeGreaterThan(0);

    const dispatched: Event[] = [];
    const quotaStorage = {
      getItem: () => null, removeItem: () => {}, clear: () => {}, key: () => null, length: 0,
      setItem: () => { throw new DOMException("Storage quota exceeded", "QuotaExceededError"); },
    } as Storage;

    vi.stubGlobal("window", {
      localStorage: quotaStorage,
      dispatchEvent: (ev: Event) => { dispatched.push(ev); return true; },
      addEventListener: () => {},
      removeEventListener: () => {},
    });

    try {
      const syncResult = workspaceActions.syncAllMailAndAttachments(buildLiveCampusMailBatch(), null);
      expect(syncResult).toBeNull();
      expect(getState().messages.length).toBe(beforeMailCount);
      expect(getState().resources.length).toBe(beforeResCount);

      const schedResult = workspaceActions.scheduleDigestEventsBatch(entries);
      expect(schedResult).toBeNull();
      expect(getState().events.length).toBe(beforeEvtCount);
      expect(dispatched.some((e) => e.type === "folio:storage-error")).toBe(true);

      const pausedTurn = await runAiAssistantTurn({
        prompt: "Fetch all emails & PDFs",
        state: getState(),
        includeMail: true,
        activeResourceId: null,
        activeMailId: null,
        pinnedResourceIds: [],
        engineMode: "local",
        callbacks: { onFetchAllMail: async () => null },
      });
      expect(pausedTurn.content).toContain("Sync Paused");
      expect(pausedTurn.content).not.toContain("Sync Complete");
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("clamps docked AI side panel width safely across desktop and narrow viewports", () => {
    expect(computeMaxDockWidth(1440)).toBe(MAX_DOCK_WIDTH);
    expect(computeMaxDockWidth(900)).toBe(340);
    expect(clampDockWidth(999, 1440)).toBe(MAX_DOCK_WIDTH);
    expect(clampDockWidth(120, 1440)).toBe(MIN_DOCK_WIDTH);
    expect(clampDockWidth(Number.NaN, 1440)).toBe(DEFAULT_DOCK_WIDTH);
  });
});
