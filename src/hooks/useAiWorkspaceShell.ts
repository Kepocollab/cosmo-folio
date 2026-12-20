import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  buildAiMailDigestReport, persistDigestReport, readStoredDigestReport, refreshAiMailDigestReport,
  type AiMailDigestReport, type AiMailFetchStep,
} from "../lib/aiMailDigest";
import type { AiFetchSummary } from "../lib/aiAssistantTypes";
import { extractMailSuggestedEvents } from "../store/mailSentenceParser";
import { getState, workspaceActions } from "../store/workspaceStore";
import {
  persistDockCollapsed, readStoredDockCollapsed, readStoredDockPlacement,
  type DockPlacement,
} from "../components/AiDock/dockState";
import type { MainTab, ToastAction } from "../types";

const SIDEBAR_PINNED_KEY = "cosmo-folio.sidebar-pinned";
const SIDEBAR_OPEN_KEY = "cosmo-folio.sidebar-open";
const EMPTY_STEPS: AiMailFetchStep[] = [];
type NotifyFn = (msg: string, tone?: "neutral" | "accent" | "danger", action?: ToastAction) => void;

function readBoolKey(key: string, fallback: boolean): boolean {
  if (typeof window === "undefined") return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    return raw === null ? fallback : raw === "true";
  } catch {
    return fallback;
  }
}

const FETCH_STEP_LABELS = [
  ["fetch", "Fetching all campus & community emails"],
  ["extract", "Reading embedded PDFs, slides & CSV tables"],
  ["file", "Filing attachments into Resources folders"],
  ["digest", "Building AI digest & Calendar conflict map"],
] as const;

const buildFetchSteps = (activeIdx: number, detailIdx?: number, detail?: string): AiMailFetchStep[] =>
  FETCH_STEP_LABELS.map(([id, label], idx) => ({
    id, label, detail: idx === detailIdx ? detail : undefined,
    status: idx < activeIdx ? "done" : idx === activeIdx ? "active" : "pending",
  }));

export function useAiWorkspaceShell({
  canDock,
  canCoexistRails,
  onNotify,
  onNavigateTab,
  onOpenMailDigestTab,
}: {
  canDock: boolean;
  canCoexistRails: boolean;
  onNotify: NotifyFn;
  onNavigateTab: (tab: MainTab) => void;
  onOpenMailDigestTab: () => void;
}) {
  const [sidebarPinned, setSidebarPinned] = useState<boolean>(() => readBoolKey(SIDEBAR_PINNED_KEY, false));
  const [sidebarOpen, setSidebarOpen] = useState<boolean>(() => readBoolKey(SIDEBAR_OPEN_KEY, false));
  const [aiDockVisible, setAiDockVisible] = useState<boolean>(true);
  const [aiDockPlacement, setAiDockPlacement] = useState<DockPlacement>(readStoredDockPlacement);
  const [aiDockCollapsed, setAiDockCollapsed] = useState<boolean>(readStoredDockCollapsed);

  const [digestReport, setDigestReport] = useState<AiMailDigestReport | null>(readStoredDigestReport);
  const [digestFetching, setDigestFetching] = useState(false);
  const [digestSteps, setDigestSteps] = useState<AiMailFetchStep[]>(EMPTY_STEPS);
  const fetchingRef = useRef(false);
  const bulkSeqRef = useRef(1);
  const digestReportRef = useRef(digestReport);
  digestReportRef.current = digestReport;

  useEffect(() => {
    try { window.localStorage.setItem(SIDEBAR_PINNED_KEY, String(sidebarPinned)); } catch { /* ignore */ }
  }, [sidebarPinned]);

  useEffect(() => {
    try { window.localStorage.setItem(SIDEBAR_OPEN_KEY, String(sidebarOpen && sidebarPinned)); } catch { /* ignore */ }
  }, [sidebarOpen, sidebarPinned]);

  useEffect(() => {
    if (canDock && !canCoexistRails && sidebarOpen && sidebarPinned && aiDockPlacement === "docked" && aiDockVisible && !aiDockCollapsed) {
      setAiDockCollapsed(true);
      persistDockCollapsed(true);
    }
  }, [canDock, canCoexistRails, sidebarOpen, sidebarPinned, aiDockPlacement, aiDockVisible, aiDockCollapsed]);

  const clearDigestReport = useCallback(() => {
    setDigestReport(null);
    persistDigestReport(null);
  }, []);

  const toggleSidebar = useCallback(() => setSidebarOpen((prev) => !prev), []);
  const closeSidebar = useCallback(() => setSidebarOpen(false), []);
  const toggleSidebarPin = useCallback(() => {
    setSidebarPinned((prev) => {
      const next = !prev;
      if (next) {
        setSidebarOpen(true);
        if (canDock && !canCoexistRails && aiDockPlacement === "docked" && aiDockVisible && !aiDockCollapsed) {
          setAiDockCollapsed(true);
          persistDockCollapsed(true);
        }
      }
      return next;
    });
  }, [canDock, canCoexistRails, aiDockPlacement, aiDockVisible, aiDockCollapsed]);

  const handleChangeAiDockPlacement = useCallback((next: DockPlacement) => {
    setAiDockPlacement(next);
    if (next === "docked" && canDock && !canCoexistRails && sidebarOpen && sidebarPinned) { setSidebarPinned(false); setSidebarOpen(false); }
  }, [canDock, canCoexistRails, sidebarOpen, sidebarPinned]);

  const handleChangeAiDockCollapsed = useCallback((next: boolean) => {
    setAiDockCollapsed(next);
    if (!next && canDock && !canCoexistRails && sidebarOpen && sidebarPinned) { setSidebarPinned(false); setSidebarOpen(false); }
  }, [canDock, canCoexistRails, sidebarOpen, sidebarPinned]);

  const toggleAiDock = useCallback(() => {
    if (aiDockPlacement === "docked" && canDock) {
      const next = aiDockVisible ? !aiDockCollapsed : false;
      if (!aiDockVisible) setAiDockVisible(true);
      handleChangeAiDockCollapsed(next);
      persistDockCollapsed(next);
      return;
    }
    setAiDockVisible((prev) => !prev);
  }, [aiDockPlacement, canDock, aiDockVisible, aiDockCollapsed, handleChangeAiDockCollapsed]);

  const runFetchAllMail = useCallback(async (opts?: { accountId?: string | null; openDigestView?: boolean }): Promise<AiFetchSummary | null> => {
    if (fetchingRef.current) return null;
    fetchingRef.current = true;
    setDigestFetching(true);
    setDigestSteps(buildFetchSteps(0));

    try {
      const [{ buildLiveCampusMailBatch }] = await Promise.all([
        import("../data/liveMailFeed"),
        new Promise<void>((resolve) => window.setTimeout(resolve, 90)),
      ]);
      const incoming = buildLiveCampusMailBatch();
      setDigestSteps(buildFetchSteps(1, 0, `${incoming.length} checked`));

      await new Promise<void>((resolve) => window.setTimeout(resolve, 80));
      const accountId = opts?.accountId ?? null;
      const syncRes = workspaceActions.syncAllMailAndAttachments(incoming, accountId);
      if (!syncRes) { setDigestSteps(EMPTY_STEPS); return null; }

      setDigestSteps(buildFetchSteps(3, 2, `${syncRes.newlyFiledResourceIds.length} new`));

      const report = buildAiMailDigestReport(getState(), {
        accountId,
        newlyFetchedMailIds: new Set(syncRes.newlyFetchedIds),
        newlyFiledResourceIds: new Set(syncRes.newlyFiledResourceIds),
      });
      setDigestReport(report);
      persistDigestReport(report);
      setDigestSteps(EMPTY_STEPS);

      if (opts?.openDigestView) {
        onNavigateTab("mail");
        onOpenMailDigestTab();
      }

      const changed = syncRes.newlyFetchedIds.length > 0 || syncRes.newlyFiledResourceIds.length > 0;
      const parts = [
        `${report.scannedMailCount} emails`,
        `${report.totalAttachmentCount} files (${report.pdfCount} PDFs)`,
      ];
      if (syncRes.newlyFiledResourceIds.length > 0) parts.push(`${syncRes.newlyFiledResourceIds.length} filed`);
      onNotify(
        `AI Mail Sync: ${parts.join(" · ")}`,
        "accent",
        changed
          ? {
            label: "Undo",
            onClick: () => {
              if (workspaceActions.restoreWorkspaceSnapshot(syncRes.snapshot)) {
                setDigestReport(null);
                persistDigestReport(null);
                onNotify("Undid AI Mail Sync", "neutral");
              }
            },
          }
          : undefined,
      );

      return {
        scannedMailCount: report.scannedMailCount,
        newlyFetchedMailCount: report.newlyFetchedMailCount,
        pdfCount: report.pdfCount,
        newlyFiledResourceCount: report.newlyFiledResourceCount,
        unscheduledEventCount: report.unscheduledEventCount,
      };
    } finally {
      fetchingRef.current = false;
      setDigestFetching(false);
    }
  }, [onNotify, onNavigateTab, onOpenMailDigestTab]);

  const scheduleAllDigestEvents = useCallback((): number => {
    const curState = getState();
    const report = buildAiMailDigestReport(curState, { accountId: digestReport?.accountId ?? null });
    const entries = report.events
      .filter((ev) => !ev.scheduledEventId)
      .map((ev) => {
        const mail = curState.messages.find((m) => m.id === ev.mailId);
        return mail ? { mail, suggested: ev.suggested } : null;
      })
      .filter((x): x is NonNullable<typeof x> => Boolean(x));

    if (entries.length === 0) {
      onNotify("All detected email events are already on Calendar", "neutral");
      return 0;
    }

    const res = workspaceActions.scheduleDigestEventsBatch(entries);
    if (!res) return 0;
    const prevReport = digestReportRef.current;
    const nextReport = refreshAiMailDigestReport(getState(), prevReport) ?? buildAiMailDigestReport(getState(), { accountId: prevReport?.accountId ?? null });
    setDigestReport(nextReport);
    persistDigestReport(nextReport);
    onNotify(`Scheduled ${res.createdEvents.length} email event${res.createdEvents.length === 1 ? "" : "s"}`, "accent", {
      label: "Undo",
      onClick: () => {
        if (workspaceActions.restoreWorkspaceSnapshot(res.snapshot)) {
          const refreshed = refreshAiMailDigestReport(getState(), nextReport) ?? buildAiMailDigestReport(getState(), { accountId: nextReport.accountId });
          setDigestReport(refreshed);
          persistDigestReport(refreshed);
          onNotify("Undid scheduled digest events", "neutral");
        }
      },
    });
    return res.createdEvents.length;
  }, [digestReport?.accountId, onNotify]);

  const bulkImportMailboxFiles = useCallback(async (files: FileList | File[], accountId?: string | null) => {
    const list = Array.from(files);
    if (list.length === 0) return;
    const fallbackAcc = accountId || getState().mailAccounts[0]?.id || "acc-campus";
    const { parseMailboxTextToMessages } = await import("../lib/emlParser");
    const parsed: ReturnType<typeof parseMailboxTextToMessages> = [];
    let skippedOversized = 0;
    for (const file of list) {
      if (file.size > 5 * 1024 * 1024) { skippedOversized += 1; continue; }
      const raw = await file.text().catch(() => "");
      const msgs = parseMailboxTextToMessages(raw, fallbackAcc, (p) => `${p}-${Date.now().toString(36)}-${(bulkSeqRef.current += 1)}`);
      for (const m of msgs) {
        const detected = extractMailSuggestedEvents(m);
        parsed.push({ ...m, suggestedEvents: detected.length > 0 ? detected : undefined, suggestedEvent: detected[0] });
      }
    }
    if (parsed.length === 0) {
      onNotify(
        skippedOversized > 0
          ? `Skipped ${skippedOversized} file${skippedOversized === 1 ? "" : "s"} over the 5 MB import limit`
          : "No valid .eml or .mbox messages found in selected files",
        "danger",
      );
      return;
    }
    const prevReport = digestReportRef.current;
    const syncRes = workspaceActions.syncAllMailAndAttachments(parsed, null);
    if (!syncRes) return;
    const report = buildAiMailDigestReport(getState(), {
      accountId: null,
      newlyFetchedMailIds: new Set(syncRes.newlyFetchedIds),
      newlyFiledResourceIds: new Set(syncRes.newlyFiledResourceIds),
    });
    setDigestReport(report);
    persistDigestReport(report);
    const skipNote = skippedOversized > 0 ? ` (skipped ${skippedOversized} > 5 MB)` : "";
    onNotify(`Imported ${parsed.length} message${parsed.length === 1 ? "" : "s"} & filed ${syncRes.newlyFiledResourceIds.length} attachment${syncRes.newlyFiledResourceIds.length === 1 ? "" : "s"}${skipNote}`, "accent", {
      label: "Undo",
      onClick: () => {
        if (workspaceActions.restoreWorkspaceSnapshot(syncRes.snapshot)) {
          setDigestReport(prevReport);
          persistDigestReport(prevReport);
          onNotify("Undid mailbox import", "neutral");
        }
      },
    });
  }, [onNotify]);

  return useMemo(() => ({
    sidebarPinned, sidebarOpen, toggleSidebar, closeSidebar, toggleSidebarPin,
    aiDockVisible, setAiDockVisible, aiDockPlacement, setAiDockPlacement: handleChangeAiDockPlacement,
    aiDockCollapsed, setAiDockCollapsed: handleChangeAiDockCollapsed, toggleAiDock,
    digestReport, setDigestReport, clearDigestReport, digestFetching, digestSteps,
    runFetchAllMail, scheduleAllDigestEvents, bulkImportMailboxFiles,
  }), [
    sidebarPinned, sidebarOpen, toggleSidebar, closeSidebar, toggleSidebarPin,
    aiDockVisible, aiDockPlacement, handleChangeAiDockPlacement,
    aiDockCollapsed, handleChangeAiDockCollapsed, toggleAiDock,
    digestReport, clearDigestReport, digestFetching, digestSteps,
    runFetchAllMail, scheduleAllDigestEvents, bulkImportMailboxFiles,
  ]);
}
