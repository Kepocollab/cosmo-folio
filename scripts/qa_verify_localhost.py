#!/usr/bin/env python3
"""Automated localhost Playwright QA, layout, motion, and E2E verification harness for Folio.

Serves the production build in ``dist/`` via ``npx vite preview`` on an ephemeral loopback port,
runs the full viewport x theme x tab matrix, captures full-window screenshots in ``qa-out/``,
and validates structural invariants, CLS, frame timing, GPU exit animations, persistence, and
reduced-motion support. Writes ``qa-out/report.json`` and exits 0 only if all hard gates pass.
"""
from __future__ import annotations

import json
import math
import os
import pathlib
import shutil
import signal
import socket
import subprocess
import sys
import tempfile
import time
import urllib.request
from contextlib import contextmanager
from typing import Any, Callable, Iterator

from playwright.sync_api import Browser, BrowserContext, Page, Response, sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
DIST = ROOT / "dist"
OUT = ROOT / "qa-out"

THEME_STORAGE_KEY = "cosmo-folio.theme"
WORKSPACE_STORAGE_KEY = "cosmo-folio.workspace.v1"

VIEWPORTS: list[tuple[int, int]] = [
    (1440, 900),
    (1280, 800),
    (420, 844),
]
THEMES: list[str] = ["light", "dark"]
TABS: list[tuple[str, str]] = [
    ("resources", "Resources"),
    ("calendar", "Calendar"),
    ("mail", "Mail"),
]

# Bright blue focus rings explicitly forbidden by the neutral graphite focus policy.
BANNED_BLUE_RGB = {
    "rgb(0, 102, 204)",
    "rgb(0, 122, 255)",
    "rgb(41, 151, 255)",
}

CLS_LIMIT = 0.001

OBS_INIT_JS = r"""
(() => {
  window.__qaCls = 0;
  window.__qaClsEntries = [];
  window.__qaLongTasks = [];
  window.__qaRaf = { running: false, stamps: [], rafId: 0 };

  try {
    const clsObs = new PerformanceObserver((list) => {
      for (const entry of list.getEntries()) {
        if (!entry.hadRecentInput) {
          window.__qaCls += entry.value;
          const srcs = (entry.sources || []).slice(0, 2).map((s) => {
            if (!s || !s.node) return "unknown";
            const cls = typeof s.node.className === "string"
              ? s.node.className.trim().split(/\s+/)[0] || ""
              : "";
            return s.node.tagName + (cls ? "." + cls : "");
          });
          window.__qaClsEntries.push({
            value: Number(entry.value.toFixed(6)),
            startTime: Number(entry.startTime.toFixed(1)),
            sources: srcs,
          });
        }
      }
    });
    clsObs.observe({ type: "layout-shift", buffered: true });
  } catch (err) {
    window.__qaClsError = String(err);
  }

  try {
    const ltObs = new PerformanceObserver((list) => {
      for (const entry of list.getEntries()) {
        if (entry.duration > 50) {
          window.__qaLongTasks.push({
            duration: Number(entry.duration.toFixed(2)),
            startTime: Number(entry.startTime.toFixed(1)),
          });
        }
      }
    });
    ltObs.observe({ type: "longtask", buffered: true });
  } catch (err) {
    window.__qaLongTaskError = String(err);
  }

  window.__qaStartRafProbe = () => {
    if (window.__qaRaf.rafId) cancelAnimationFrame(window.__qaRaf.rafId);
    window.__qaRaf = { running: true, stamps: [], rafId: 0, ltStart: window.__qaLongTasks.length };
    const tick = (ts) => {
      if (!window.__qaRaf.running) return;
      window.__qaRaf.stamps.push(ts);
      window.__qaRaf.rafId = requestAnimationFrame(tick);
    };
    window.__qaRaf.rafId = requestAnimationFrame(tick);
  };

  window.__qaStopRafProbe = () => {
    window.__qaRaf.running = false;
    if (window.__qaRaf.rafId) {
      cancelAnimationFrame(window.__qaRaf.rafId);
      window.__qaRaf.rafId = 0;
    }
    const stamps = window.__qaRaf.stamps;
    const deltas = [];
    for (let i = 1; i < stamps.length; i += 1) {
      deltas.push(Number((stamps[i] - stamps[i - 1]).toFixed(2)));
    }
    const newLongTasks = window.__qaLongTasks.slice(window.__qaRaf.ltStart || 0);
    return { deltas, frameCount: stamps.length, newLongTasks };
  };
})();
"""

STRUCTURAL_AUDIT_JS = r"""
() => {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const overflowPx = Math.round(document.documentElement.scrollWidth - vw);
  const nativeSelectCount = document.querySelectorAll("select").length;
  const nativeDateInputCount = document.querySelectorAll('input[type="date"]').length;

  const isTrulyVisible = (el) => {
    if (!el || !(el instanceof Element)) return false;
    const style = getComputedStyle(el);
    if (style.display === "none" || style.visibility === "hidden" || Number(style.opacity) === 0) {
      return false;
    }
    const r = el.getBoundingClientRect();
    if (r.width <= 0.5 || r.height <= 0.5) return false;
    if (r.right <= 0 || r.left >= vw || r.bottom <= 0 || r.top >= vh) return false;
    return true;
  };

  const describe = (el) => {
    const aria = (el.getAttribute("aria-label") || "").trim();
    const title = (el.getAttribute("title") || "").trim();
    const txt = (el.textContent || "").replace(/\s+/g, " ").trim().slice(0, 40);
    return aria || title || txt || el.tagName.toLowerCase();
  };

  const under24All = [];
  const under24Controls = [];
  const targetEls = document.querySelectorAll('button, [role="tab"], [role="combobox"]');
  for (const el of targetEls) {
    if (!isTrulyVisible(el)) continue;
    const r = el.getBoundingClientRect();
    if (r.width < 23.5 || r.height < 23.5) {
      const inCalCell = Boolean(el.closest("[data-calendar-date]"));
      const entry = {
        label: describe(el),
        tag: el.tagName.toLowerCase(),
        role: el.getAttribute("role") || null,
        width: Number(r.width.toFixed(1)),
        height: Number(r.height.toFixed(1)),
        inCalendarCell: inCalCell,
      };
      under24All.push(entry);
      // Zero exemptions: every visible interactive target must meet the >= 24px floor.
      under24Controls.push(entry);
    }
  }

  // Check resting floating occlusion (header/toast wrappers must not block resting controls).
  const occlusionIssues = [];
  const header = document.querySelector("header");
  const headerRect = header ? header.getBoundingClientRect() : null;
  const headerBottom = headerRect ? headerRect.bottom : 0;
  const hasModal = Boolean(document.querySelector('[role="dialog"][aria-modal="true"]'));

  if (!hasModal) {
    const toastWrap = document.querySelector("div.fixed.inset-x-0.bottom-5");
    if (toastWrap) {
      const wrapStyle = getComputedStyle(toastWrap);
      const hasToast = Boolean(toastWrap.querySelector('[role="status"]'));
      if (!hasToast && wrapStyle.pointerEvents !== "none") {
        occlusionIssues.push({
          kind: "toast_wrapper_blocks_pointer",
          pointerEvents: wrapStyle.pointerEvents,
        });
      }
    }

    const candidates = document.querySelectorAll('button, a[href], [role="tab"], [role="combobox"]');
    for (const el of candidates) {
      if (header && header.contains(el)) continue;
      if (el.closest('[role="status"]')) continue;
      if (!isTrulyVisible(el)) continue;
      const r = el.getBoundingClientRect();
      // Skip elements partially clipped behind the top header bar or viewport edges.
      if (r.top < headerBottom + 2 || r.bottom > vh - 2 || r.left < 2 || r.right > vw - 2) continue;
      const cx = r.left + r.width / 2;
      const cy = r.top + r.height / 2;
      const topEl = document.elementFromPoint(cx, cy);
      if (!topEl) continue;
      if (topEl !== el && !el.contains(topEl) && !topEl.contains(el)) {
        const coveredByHeader = Boolean(header && header.contains(topEl));
        const coveredByToast = Boolean(topEl.closest('[role="status"]') || topEl.closest("div.fixed.inset-x-0.bottom-5"));
        if (coveredByHeader || coveredByToast) {
          occlusionIssues.push({
            kind: coveredByToast ? "toast_occludes_button" : "header_occludes_button",
            target: describe(el),
            blocker: describe(topEl),
            at: [Math.round(cx), Math.round(cy)],
          });
        }
      }
    }
  }

  return {
    overflowPx,
    nativeSelectCount,
    nativeDateInputCount,
    under24All,
    under24Controls,
    occlusionIssues,
  };
}
"""


def pick_free_port() -> int:
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as sock:
        sock.bind(("127.0.0.1", 0))
        return int(sock.getsockname()[1])


def wait_http(url: str, timeout: float = 20.0, proc: subprocess.Popen[bytes] | None = None) -> float:
    t0 = time.perf_counter()
    deadline = t0 + timeout
    last_err: Exception | None = None
    while time.perf_counter() < deadline:
        if proc is not None and proc.poll() is not None:
            err_txt = ""
            if proc.stderr is not None:
                try:
                    err_txt = proc.stderr.read().decode("utf-8", errors="replace").strip()
                except Exception:  # noqa: BLE001
                    pass
            raise RuntimeError(f"vite preview exited early with code {proc.returncode}: {err_txt}")
        try:
            with urllib.request.urlopen(url, timeout=1.5) as resp:
                if resp.status == 200:
                    return (time.perf_counter() - t0) * 1000.0
        except Exception as exc:  # noqa: BLE001
            last_err = exc
        time.sleep(0.12)
    raise RuntimeError(f"Timeout waiting for {url}: {last_err}")


def kill_proc_group(proc: subprocess.Popen[bytes] | None) -> None:
    if proc is None:
        return
    if proc.poll() is None:
        try:
            os.killpg(proc.pid, signal.SIGKILL)
        except (ProcessLookupError, PermissionError):
            pass
    try:
        proc.wait(timeout=3)
    except Exception:  # noqa: BLE001
        pass


class VitePreviewServer:
    """Loopback HTTP server serving ``dist/`` via ``npx vite preview`` with guaranteed teardown."""

    def __init__(self) -> None:
        self.port = pick_free_port()
        self.base_url = f"http://127.0.0.1:{self.port}"
        self.proc: subprocess.Popen[bytes] | None = None

    def __enter__(self) -> "VitePreviewServer":
        if not (DIST / "index.html").is_file():
            raise FileNotFoundError(
                f"Missing production build at {DIST / 'index.html'}. Run `npm run build` first."
            )
        vite_bin = ROOT / "node_modules" / ".bin" / "vite"
        cmd = (
            [str(vite_bin), "preview", "--host", "127.0.0.1", "--port", str(self.port), "--strictPort"]
            if vite_bin.is_file()
            else ["npx", "vite", "preview", "--host", "127.0.0.1", "--port", str(self.port), "--strictPort"]
        )
        self.proc = subprocess.Popen(
            cmd,
            cwd=str(ROOT),
            stdout=subprocess.DEVNULL,
            stderr=subprocess.PIPE,
            start_new_session=True,
        )
        try:
            wait_http(f"{self.base_url}/", timeout=35.0, proc=self.proc)
        except Exception:
            kill_proc_group(self.proc)
            self.proc = None
            raise
        return self

    def __exit__(self, *_: object) -> None:
        kill_proc_group(self.proc)
        self.proc = None


@contextmanager
def launch_browser() -> Iterator[Browser]:
    tmp_dir = pathlib.Path(tempfile.mkdtemp(prefix=f"folio-qa-{os.getpid()}-"))
    browser: Browser | None = None
    try:
        with sync_playwright() as p:
            try:
                browser = p.chromium.launch(
                    channel="chrome",
                    headless=True,
                    args=[
                        "--no-first-run",
                        "--disable-background-networking",
                        "--disable-sync",
                        "--disable-features=Translate",
                    ],
                )
            except Exception:  # noqa: BLE001
                browser = p.chromium.launch(
                    headless=True,
                    args=[
                        "--no-first-run",
                        "--disable-background-networking",
                        "--disable-sync",
                    ],
                )
            yield browser
    finally:
        if browser is not None:
            try:
                browser.close()
            except Exception:  # noqa: BLE001
                pass
        shutil.rmtree(tmp_dir, ignore_errors=True)


class NetworkAndErrorLog:
    def __init__(self) -> None:
        self.console_errors: list[str] = []
        self.console_warnings: list[str] = []
        self.page_errors: list[str] = []
        self.failed_requests: list[dict[str, Any]] = []

    def attach(self, page: Page, label: str) -> None:
        def on_console(msg: Any) -> None:
            if msg.type == "error":
                self.console_errors.append(f"[{label}] {msg.text}")
            elif msg.type == "warning":
                self.console_warnings.append(f"[{label}] {msg.text}")

        def on_page_error(exc: Any) -> None:
            self.page_errors.append(f"[{label}] {exc}")

        def on_response(resp: Response) -> None:
            if resp.status >= 400:
                self.failed_requests.append(
                    {"context": label, "status": resp.status, "url": resp.url}
                )

        page.on("console", on_console)
        page.on("pageerror", on_page_error)
        page.on("response", on_response)


@contextmanager
def open_context(
    browser: Browser,
    width: int,
    height: int,
    *,
    theme: str | None = None,
    reduced_motion: bool = False,
) -> Iterator[tuple[BrowserContext, Page]]:
    context: BrowserContext | None = None
    try:
        context = browser.new_context(
            viewport={"width": width, "height": height},
            reduced_motion="reduce" if reduced_motion else "no-preference",
        )
        context.add_init_script(OBS_INIT_JS)
        if theme in {"light", "dark"}:
            context.add_init_script(
                f"try {{ window.localStorage.setItem({json.dumps(THEME_STORAGE_KEY)}, {json.dumps(theme)}); }} catch {{}}"
            )
        page = context.new_page()
        page.set_default_timeout(30_000)
        yield context, page
    finally:
        if context is not None:
            try:
                context.close()
            except Exception:  # noqa: BLE001
                pass


def settle(page: Page, ms: int = 380) -> None:
    page.wait_for_timeout(ms)
    page.evaluate("() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))")


def dismiss_toasts(page: Page) -> None:
    """Dismiss any visible toast banner and wait for its exit animation so screenshots stay clean."""
    for _ in range(3):
        btn = page.locator('button[aria-label="Dismiss notification"]').first
        if btn.count() > 0 and btn.is_visible():
            try:
                btn.click(timeout=1500)
            except Exception:  # noqa: BLE001
                break
            page.wait_for_timeout(280)
        else:
            break
    try:
        page.wait_for_function(
            "() => !document.querySelector('[role=\"status\"] > *')",
            timeout=2500,
        )
    except Exception:  # noqa: BLE001
        pass
    settle(page, 180)


def click_workspace_tab(page: Page, label: str) -> None:
    page.locator('nav[aria-label="Workspace views"] button[role="tab"]').filter(has_text=label).click()
    settle(page, 420)


def click_calendar_view(page: Page, label: str) -> None:
    page.locator('[role="tablist"][aria-label="Calendar view"] button[role="tab"]').filter(has_text=label).click()
    settle(page, 380)


def read_cls(page: Page) -> dict[str, Any]:
    return page.evaluate(
        """() => ({
          total: Number((window.__qaCls || 0).toFixed(6)),
          entries: window.__qaClsEntries || [],
          error: window.__qaClsError || null,
        })"""
    )


def percentile(values: list[float], pct: float) -> float:
    if not values:
        return 0.0
    ordered = sorted(values)
    idx = min(len(ordered) - 1, max(0, int(math.ceil((pct / 100.0) * len(ordered))) - 1))
    return round(ordered[idx], 2)


def check_blue_focus(page: Page, *, tab_id: str = "resources", check_modal: bool = False) -> list[dict[str, Any]]:
    """Verify inputs, tab buttons, and key/modal controls never emit banned bright-blue focus rings."""
    issues: list[dict[str, Any]] = []

    def inspect_active(kind_prefix: str, *, is_input: bool) -> None:
        res = page.evaluate(
            """() => {
              const el = document.activeElement;
              if (!el) return { missing: true };
              const s = getComputedStyle(el);
              return {
                tag: el.tagName.toLowerCase(),
                ariaLabel: el.getAttribute("aria-label") || "",
                text: (el.textContent || "").trim().slice(0, 32),
                boxShadow: s.boxShadow,
                outlineStyle: s.outlineStyle,
                outlineWidth: s.outlineWidth,
                outlineColor: s.outlineColor,
              };
            }"""
        )
        if res.get("missing"):
            issues.append({"kind": f"{kind_prefix}_no_active_element"})
            return
        if is_input and res.get("boxShadow") not in ("none", "", None):
            issues.append({"kind": f"{kind_prefix}_input_box_shadow_not_none", **res})
        outline_color = str(res.get("outlineColor", "")).lower().replace(", ", ", ")
        outline_style = str(res.get("outlineStyle", "")).lower()
        if outline_style not in ("none", "") and outline_color in BANNED_BLUE_RGB:
            issues.append({"kind": f"{kind_prefix}_banned_blue_outline", **res})

    def focus_and_check(locator: Any, label: str, *, is_input: bool) -> None:
        if locator.count() == 0:
            return
        target = locator.first
        if not target.is_visible():
            return
        target.focus()
        settle(page, 80)
        inspect_active(label, is_input=is_input)
        page.evaluate("() => document.activeElement && document.activeElement.blur && document.activeElement.blur()")

    # 1) Active-tab search/key controls
    if tab_id == "resources":
        search = page.get_by_label("Search resources")
        if search.count() > 0 and search.is_visible():
            search.click()
            focus_and_check(search, "search_input", is_input=True)
    elif tab_id == "calendar":
        focus_and_check(page.locator('button[aria-label="Previous month"]'), "cal_prev_month", is_input=False)
        focus_and_check(page.locator('button[aria-label="Next month"]'), "cal_next_month", is_input=False)
        focus_and_check(page.get_by_role("button", name="Display", exact=True), "cal_display_btn", is_input=False)
    elif tab_id == "mail":
        mail_search = page.get_by_label("Search mail")
        if mail_search.count() > 0 and mail_search.is_visible():
            mail_search.click()
            focus_and_check(mail_search, "mail_search_input", is_input=True)
        focus_and_check(page.locator('button[aria-label="Mail account"]'), "mail_account_select", is_input=False)
        focus_and_check(page.locator('button[aria-label="Import email"]'), "mail_import_btn", is_input=False)

    # 2) Workspace tab buttons + top-bar primary/icon controls
    tabs = page.locator('nav[aria-label="Workspace views"] button[role="tab"]')
    for idx in range(min(tabs.count(), 3)):
        focus_and_check(tabs.nth(idx), f"workspace_tab_{idx}", is_input=False)
    focus_and_check(page.locator('header button[aria-label="Search (⌘K)"]'), "header_search_btn", is_input=False)
    primary_labels = {"resources": "New resource", "calendar": "New event", "mail": "Compose mail"}
    if tab_id in primary_labels:
        focus_and_check(
            page.locator(f'header button[aria-label="{primary_labels[tab_id]}"]'),
            f"header_primary_{tab_id}",
            is_input=False,
        )

    # 3) Optional modal controls (Command Palette + EventEditorModal #folio-ev-title)
    if check_modal:
        pal_btn = page.locator('header button[aria-label="Search (⌘K)"]')
        if pal_btn.count() > 0 and pal_btn.is_visible():
            pal_btn.click()
            pal_dlg = page.get_by_role("dialog", name="Command palette")
            pal_dlg.wait_for(state="visible")
            settle(page, 220)
            focus_and_check(pal_dlg.locator("input").first, "modal_input", is_input=True)
            focus_and_check(pal_dlg.locator("button").first, "modal_button", is_input=False)
            page.keyboard.press("Escape")
            pal_dlg.wait_for(state="hidden")
            settle(page, 220)

        new_ev_btn = page.locator('header button[aria-label="New event"]')
        switched_to_cal = False
        if new_ev_btn.count() == 0 or not new_ev_btn.is_visible():
            click_workspace_tab(page, "Calendar")
            switched_to_cal = True
            new_ev_btn.wait_for(state="visible")
        new_ev_btn.click()
        ev_dlg = page.get_by_role("dialog", name="New event")
        ev_dlg.wait_for(state="visible")
        settle(page, 220)
        focus_and_check(ev_dlg.locator("#folio-ev-title"), "event_modal_title_input", is_input=True)
        page.keyboard.press("Escape")
        ev_dlg.wait_for(state="hidden")
        settle(page, 220)
        if switched_to_cal:
            click_workspace_tab(page, "Resources")

    return issues


def run_matrix(browser: Browser, base_url: str, err_log: NetworkAndErrorLog) -> dict[str, Any]:
    matrix_results: list[dict[str, Any]] = []
    blue_focus_issues: list[dict[str, Any]] = []
    screenshots: list[str] = []

    for width, height in VIEWPORTS:
        is_desktop = width >= 1280
        for theme in THEMES:
            label = f"{theme}-{width}x{height}"
            with open_context(browser, width, height, theme=theme) as (_ctx, page):
                err_log.attach(page, label)
                page.goto(f"{base_url}/", wait_until="networkidle")
                settle(page, 460)

                applied_theme = page.evaluate("() => document.documentElement.getAttribute('data-theme')")
                if applied_theme != theme:
                    err_log.page_errors.append(f"[{label}] expected data-theme={theme}, got {applied_theme}")

                # Audit each workspace tab + capture base screenshots.
                for tab_id, tab_label in TABS:
                    if tab_id != "resources":
                        click_workspace_tab(page, tab_label)
                    audit = page.evaluate(STRUCTURAL_AUDIT_JS)
                    audit_entry: dict[str, Any] = {
                        "viewport": f"{width}x{height}",
                        "theme": theme,
                        "tab": tab_id,
                        **audit,
                    }

                    bf = check_blue_focus(
                        page,
                        tab_id=tab_id,
                        check_modal=(tab_id == "resources" and width == 1440 and height == 900),
                    )
                    for item in bf:
                        blue_focus_issues.append(
                            {"viewport": f"{width}x{height}", "theme": theme, "tab": tab_id, **item}
                        )
                    audit_entry["blueFocusIssues"] = bf

                    if tab_id == "resources":
                        shot = f"res-{theme}-{width}x{height}.png"
                        page.screenshot(path=str(OUT / shot), full_page=False)
                        screenshots.append(shot)

                    elif tab_id == "calendar":
                        shot = f"cal-month-{theme}-{width}x{height}.png"
                        page.screenshot(path=str(OUT / shot), full_page=False)
                        screenshots.append(shot)
                        if is_desktop or (width == 420 and height == 844):
                            click_calendar_view(page, "Week")
                            week_shot = f"cal-week-{theme}-{width}x{height}.png"
                            page.screenshot(path=str(OUT / week_shot), full_page=False)
                            screenshots.append(week_shot)
                            week_audit = page.evaluate(STRUCTURAL_AUDIT_JS)
                            matrix_results.append({
                                "viewport": f"{width}x{height}",
                                "theme": theme,
                                "tab": "calendar-week",
                                **week_audit,
                            })
                            click_calendar_view(page, "Month")

                    elif tab_id == "mail":
                        shot = f"mail-{theme}-{width}x{height}.png"
                        page.screenshot(path=str(OUT / shot), full_page=False)
                        screenshots.append(shot)
                        if width == 420 and height == 844:
                            msg_row = page.locator('button:has-text("CS 201 Midterm Scope")').first
                            if msg_row.count() > 0:
                                msg_row.click()
                                settle(page, 380)
                                reader_shot = f"mail-reader-{theme}-420x844.png"
                                page.screenshot(path=str(OUT / reader_shot), full_page=False)
                                screenshots.append(reader_shot)
                                reader_audit = page.evaluate(STRUCTURAL_AUDIT_JS)
                                matrix_results.append({
                                    "viewport": f"{width}x{height}",
                                    "theme": theme,
                                    "tab": "mail-reader",
                                    **reader_audit,
                                })
                                back_btn = page.locator('button[aria-label="Back to inbox"], button[aria-label="Back to archive"]').first
                                if back_btn.count() > 0 and back_btn.is_visible():
                                    back_btn.click()
                                    settle(page, 280)

                    matrix_results.append(audit_entry)

                # Capture 1440x900 overlay & detail screenshots in both themes.
                if width == 1440 and height == 900:
                    # Mail reply box
                    reply_btn = page.locator('button[aria-label="Reply"]')
                    reply_btn.click()
                    settle(page, 480)
                    page.evaluate(
                        """() => {
                          const scroller = document.querySelector('section[aria-label="Message reader"] .js-scroll-contain');
                          if (scroller) scroller.scrollTop = scroller.scrollHeight;
                        }"""
                    )
                    settle(page, 180)
                    shot = f"mail-reply-{theme}-1440x900.png"
                    page.screenshot(path=str(OUT / shot), full_page=False)
                    screenshots.append(shot)
                    reply_btn.click()
                    settle(page, 380)

                    # Mail compose modal (via single contextual top-bar + New CTA)
                    page.locator('header button[aria-label="Compose mail"]').click()
                    compose_dlg = page.get_by_role("dialog", name="New message")
                    compose_dlg.wait_for(state="visible")
                    settle(page, 360)
                    shot = f"mail-compose-{theme}-1440x900.png"
                    page.screenshot(path=str(OUT / shot), full_page=False)
                    screenshots.append(shot)
                    page.keyboard.press("Escape")
                    compose_dlg.wait_for(state="hidden")
                    settle(page, 260)

                    # Resources Reader Overlay (Markdown note)
                    click_workspace_tab(page, "Resources")
                    page.get_by_role("button", name="Open Graph Traversal Study Guide").click()
                    reader_dlg = page.get_by_role("dialog", name="Graph Traversal Study Guide")
                    reader_dlg.wait_for(state="visible")
                    settle(page, 380)
                    shot = f"res-reader-{theme}-1440x900.png"
                    page.screenshot(path=str(OUT / shot), full_page=False)
                    screenshots.append(shot)
                    page.locator('button[aria-label="Back to resources"]').click()
                    reader_dlg.wait_for(state="hidden")
                    settle(page, 280)

                    # Calendar EventEditorModal + DatePickerPopover (via single contextual top-bar + New CTA)
                    click_workspace_tab(page, "Calendar")
                    page.locator('header button[aria-label="New event"]').click()
                    ev_dlg = page.get_by_role("dialog", name="New event")
                    ev_dlg.wait_for(state="visible")
                    settle(page, 340)
                    page.locator('button[aria-label="Start date"]').click()
                    dp_dlg = page.get_by_role("dialog", name="Start date")
                    dp_dlg.wait_for(state="visible")
                    settle(page, 280)
                    shot = f"cal-editor-{theme}-1440x900.png"
                    page.screenshot(path=str(OUT / shot), full_page=False)
                    screenshots.append(shot)
                    page.keyboard.press("Escape")
                    dp_dlg.wait_for(state="hidden")
                    page.keyboard.press("Escape")
                    ev_dlg.wait_for(state="hidden")
                    settle(page, 280)

                    # Command Palette (Cmd+K)
                    page.locator('header button[aria-label="Search (⌘K)"]').click()
                    pal_dlg = page.get_by_role("dialog", name="Command palette")
                    pal_dlg.wait_for(state="visible")
                    settle(page, 360)
                    shot = f"palette-{theme}-1440x900.png"
                    page.screenshot(path=str(OUT / shot), full_page=False)
                    screenshots.append(shot)
                    page.keyboard.press("Escape")
                    pal_dlg.wait_for(state="hidden")
                    settle(page, 260)

    return {
        "matrix": matrix_results,
        "blue_focus_issues": blue_focus_issues,
        "screenshots": screenshots,
    }


def probe_interaction(page: Page, action: Callable[[], None], settle_ms: int = 520) -> dict[str, Any]:
    page.evaluate("() => window.__qaStartRafProbe()")
    t0 = time.perf_counter()
    action()
    js_dispatch_ms = round((time.perf_counter() - t0) * 1000.0, 2)
    page.wait_for_timeout(settle_ms)
    raw = page.evaluate("() => window.__qaStopRafProbe()")
    deltas: list[float] = [float(x) for x in raw["deltas"]]
    return {
        "js_dispatch_ms": js_dispatch_ms,
        "frame_count": int(raw["frameCount"]),
        "p50_ms": percentile(deltas, 50),
        "p95_ms": percentile(deltas, 95),
        "max_ms": round(max(deltas), 2) if deltas else 0.0,
        "long_tasks_over_50ms": len(raw["newLongTasks"]),
        "long_tasks": raw["newLongTasks"],
    }


def run_month_cls_and_motion(browser: Browser, base_url: str, err_log: NetworkAndErrorLog) -> dict[str, Any]:
    with open_context(browser, 1440, 900, theme="light") as (_ctx, page):
        err_log.attach(page, "motion-cls-1440x900")
        page.goto(f"{base_url}/", wait_until="networkidle")
        settle(page, 500)

        cls_after_load = read_cls(page)["total"]
        # Snapshot cold-load long tasks separately so initial boot does not pollute interactive metrics.
        cold_load_long_tasks = page.evaluate("() => (window.__qaLongTasks || []).slice()")
        page.evaluate("() => { window.__qaLongTasks = []; }")

        timings: dict[str, Any] = {}
        cls_steps: dict[str, float] = {"initial_load": cls_after_load}

        def record_step(name: str, action: Callable[[], None], *, probe: bool = False) -> None:
            before = read_cls(page)["total"]
            if probe:
                timings[name] = probe_interaction(page, action, settle_ms=520)
            else:
                action()
                settle(page, 420)
            after = read_cls(page)["total"]
            cls_steps[name] = round(max(0.0, after - before), 6)

        # Tab switches: Resources -> Calendar -> Mail -> Resources
        record_step(
            "tab_res_to_cal",
            lambda: page.locator('nav[aria-label="Workspace views"] button[role="tab"]').filter(has_text="Calendar").click(),
            probe=True,
        )

        # Month grid height invariance across 3 consecutive months (start, +1, +2, +1, start)
        month_heights: list[dict[str, Any]] = []

        def measure_month(step_label: str) -> None:
            info = page.evaluate(
                """() => {
                  const activePane = document.querySelector("main > div:not([inert])");
                  const h1 =
                    activePane?.querySelector("h1") ||
                    document.querySelector(".cal-week-shell")?.closest("section")?.querySelector("h1") ||
                    document.querySelector("section h1");
                  const title = h1?.textContent?.trim() || "";
                  const shell = (activePane || document).querySelector(".cal-week-shell");
                  const grid = (activePane || document).querySelector('.cal-week-shell [role="grid"], .cal-week-shell .cal-month-enter');
                  return {
                    title,
                    shellHeight: shell ? Number(shell.getBoundingClientRect().height.toFixed(2)) : null,
                    gridHeight: grid ? Number(grid.getBoundingClientRect().height.toFixed(2)) : null,
                  };
                }"""
            )
            month_heights.append({"step": step_label, **info})

        measure_month("month_0")
        next_btn = page.locator('button[aria-label="Next month"]')
        prev_btn = page.locator('button[aria-label="Previous month"]')

        record_step("month_step_next_1", lambda: next_btn.click(), probe=True)
        measure_month("month_plus_1")
        record_step("month_step_next_2", lambda: next_btn.click(), probe=False)
        measure_month("month_plus_2")
        record_step("month_step_prev_1", lambda: prev_btn.click(), probe=False)
        measure_month("month_back_1")
        record_step("month_step_prev_2", lambda: prev_btn.click(), probe=False)
        measure_month("month_back_0")

        unique_titles = list(dict.fromkeys(m["title"] for m in month_heights if m["title"]))
        valid_shell_h = [m["shellHeight"] for m in month_heights if m["shellHeight"] is not None]
        valid_grid_h = [m["gridHeight"] for m in month_heights if m["gridHeight"] is not None]
        shell_delta = round(max(valid_shell_h) - min(valid_shell_h), 2) if valid_shell_h else -1.0
        grid_delta = round(max(valid_grid_h) - min(valid_grid_h), 2) if valid_grid_h else -1.0
        month_height_delta_px = max(shell_delta, grid_delta) if (valid_shell_h and valid_grid_h) else -1.0

        # Calendar Week open & close
        record_step(
            "cal_week_open",
            lambda: page.locator('[role="tablist"][aria-label="Calendar view"] button[role="tab"]').filter(has_text="Week").click(),
        )
        record_step(
            "cal_week_close",
            lambda: page.locator('[role="tablist"][aria-label="Calendar view"] button[role="tab"]').filter(has_text="Month").click(),
        )

        # Calendar -> Mail + reply expand/collapse
        record_step(
            "tab_cal_to_mail",
            lambda: page.locator('nav[aria-label="Workspace views"] button[role="tab"]').filter(has_text="Mail").click(),
            probe=True,
        )
        record_step("mail_reply_expand", lambda: page.locator('button[aria-label="Reply"]').click())
        record_step("mail_reply_collapse", lambda: page.locator('button[aria-label="Reply"]').click())

        # Mail -> Resources + category filter switch
        record_step(
            "tab_mail_to_res",
            lambda: page.locator('nav[aria-label="Workspace views"] button[role="tab"]').filter(has_text="Resources").click(),
        )
        record_step(
            "res_category_notes",
            lambda: page.locator('[role="tablist"][aria-label="Resource categories"] button[role="tab"]').filter(has_text="Notes").click(),
            probe=True,
        )
        record_step(
            "res_category_all",
            lambda: page.locator('[role="tablist"][aria-label="Resource categories"] button[role="tab"]').filter(has_text="All").click(),
        )

        # Command Palette open/close CLS
        record_step("palette_open", lambda: page.locator('header button[aria-label="Search (⌘K)"]').click())
        record_step("palette_close", lambda: page.keyboard.press("Escape"))

        cls_final = read_cls(page)
        all_long_tasks = page.evaluate("() => window.__qaLongTasks || []")

        # Smooth GPU exit animations: install an in-page rAF sampler BEFORE Escape so
        # intermediate opacity/transform frames are captured without CDP round-trip races.
        def sample_exit(name: str, open_fn: Callable[[], None], dialog_name: str, wait_ms: int) -> dict[str, Any]:
            open_fn()
            loc = page.get_by_role("dialog", name=dialog_name).first
            loc.wait_for(state="visible")
            settle(page, 340)
            page.evaluate(
                """(targetName) => {
                  const findDialog = () => Array.from(document.querySelectorAll('[role="dialog"]')).find((d) => {
                    if (d.getAttribute('aria-label') === targetName) return true;
                    const lid = d.getAttribute('aria-labelledby');
                    if (lid) {
                      const labelEl = document.getElementById(lid);
                      if (labelEl && labelEl.textContent && labelEl.textContent.trim() === targetName) return true;
                    }
                    return false;
                  }) || null;
                  const state = { done: false, sawPresent: false, escTs: null, samples: [], initTs: performance.now() };
                  window.__qaExitProbe = state;
                  const onEsc = (e) => {
                    if (e.key === "Escape") {
                      state.escTs = performance.now();
                      window.removeEventListener("keydown", onEsc, true);
                    }
                  };
                  window.addEventListener("keydown", onEsc, true);
                  const tick = () => {
                    const el = findDialog();
                    const now = performance.now();
                    const t = Math.round(now - (state.escTs ?? state.initTs));
                    if (el) {
                      state.sawPresent = true;
                      const s = getComputedStyle(el);
                      state.samples.push({
                        t,
                        afterEsc: state.escTs !== null,
                        opacity: Number(parseFloat(s.opacity).toFixed(4)),
                        transform: s.transform,
                      });
                    }
                    const elapsedEsc = state.escTs !== null ? now - state.escTs : 0;
                    const doneAfterEsc = state.escTs !== null && ((!el && state.sawPresent && elapsedEsc >= 120) || elapsedEsc >= 1200);
                    if (!doneAfterEsc && now - state.initTs < 3500) {
                      requestAnimationFrame(tick);
                    } else {
                      window.removeEventListener("keydown", onEsc, true);
                      state.done = true;
                    }
                  };
                  requestAnimationFrame(tick);
                }""",
                dialog_name,
            )
            page.keyboard.press("Escape")
            page.wait_for_function("() => window.__qaExitProbe && window.__qaExitProbe.done", timeout=10_000)
            probe = page.evaluate("() => window.__qaExitProbe")
            all_samples = probe.get("samples") or []
            samples = [s for s in all_samples if s.get("afterEsc")] or all_samples
            mid_sample = next(
                (
                    s
                    for s in samples
                    if (0.0 < float(s.get("opacity", 1.0)) < 0.999)
                    or (s.get("transform") not in (None, "", "none"))
                ),
                samples[-1] if samples else None,
            )
            still_there = page.get_by_role("dialog", name=dialog_name).count() > 0
            animating = bool(
                mid_sample
                and (
                    (0.0 < float(mid_sample.get("opacity", 1.0)) < 0.999)
                    or (mid_sample.get("transform") not in (None, "", "none"))
                )
            )
            return {
                "name": name,
                "dialog_name": dialog_name,
                "sampled_at_ms": wait_ms,
                "samples_count": len(samples),
                "mid_exit": mid_sample if mid_sample else {"present": False},
                "mid_opacity": mid_sample.get("opacity") if mid_sample else None,
                "mid_transform": mid_sample.get("transform") if mid_sample else None,
                "still_mounted_after_exit": still_there,
                "passed": animating and not still_there,
            }

        exit_checks = [
            sample_exit(
                "command_palette",
                lambda: page.locator('header button[aria-label="Search (⌘K)"]').click(),
                "Command palette",
                40,
            ),
            sample_exit(
                "mail_compose_modal",
                lambda: (
                    click_workspace_tab(page, "Mail"),
                    page.locator('header button[aria-label="Compose mail"]').click(),
                ),
                "New message",
                40,
            ),
            sample_exit(
                "date_picker_popover",
                lambda: (
                    click_workspace_tab(page, "Calendar"),
                    page.locator('header button[aria-label="New event"]').click(),
                    page.get_by_role("dialog", name="New event").wait_for(state="visible"),
                    settle(page, 280),
                    page.locator('button[aria-label="Start date"]').click(),
                ),
                "Start date",
                40,
            ),
        ]
        # Close EventEditorModal left open behind DatePickerPopover
        page.keyboard.press("Escape")
        page.get_by_role("dialog", name="New event").wait_for(state="hidden")
        settle(page, 220)

    return {
        "month_height_invariance": {
            "samples": month_heights,
            "distinct_titles": unique_titles,
            "distinct_title_count": len(unique_titles),
            "shell_delta_px": shell_delta,
            "grid_delta_px": grid_delta,
            "month_height_delta_px": month_height_delta_px,
        },
        "cls": {
            "total": cls_final["total"],
            "limit": CLS_LIMIT,
            "per_step": cls_steps,
            "entries": cls_final["entries"],
            "observer_error": cls_final["error"],
        },
        "frame_timing": {
            "environment": "Headless Chromium (software compositor may cap frame cadence vs native 120Hz GPU display).",
            "host_loadavg": [round(x, 2) for x in os.getloadavg()] if hasattr(os, "getloadavg") else [],
            "interactions": timings,
            "cold_load_long_tasks_over_50ms": len(cold_load_long_tasks),
            "cold_load_long_tasks": cold_load_long_tasks,
            "total_long_tasks_over_50ms": len(all_long_tasks),
            "all_long_tasks": all_long_tasks,
        },
        "exit_animations": exit_checks,
    }


def run_e2e_persistence(browser: Browser, base_url: str, err_log: NetworkAndErrorLog) -> dict[str, Any]:
    steps: dict[str, bool] = {}
    notes: list[str] = []
    errors: list[str] = []

    with open_context(browser, 1440, 900, theme=None) as (_ctx, page):
        err_log.attach(page, "e2e-persistence")
        page.goto(f"{base_url}/", wait_until="networkidle")
        settle(page, 450)

        # Ensure clean starting theme (light) without forcing it via init script.
        page.evaluate(
            f"() => {{ localStorage.removeItem({json.dumps(WORKSPACE_STORAGE_KEY)}); localStorage.setItem({json.dumps(THEME_STORAGE_KEY)}, 'light'); }}"
        )
        page.reload(wait_until="networkidle")
        settle(page, 450)

        try:
            # 1) Create a new Resource note ("QA Study Note") and favorite it.
            page.locator('header button[aria-label="New resource"]').click()
            modal = page.get_by_role("dialog", name="New resource")
            modal.wait_for(state="visible")
            modal.locator('input[placeholder="Untitled resource"]').fill("QA Study Note")
            modal.get_by_role("button", name="Create", exact=True).click()
            modal.wait_for(state="hidden")
            settle(page, 380)

            reader = page.get_by_role("dialog", name="QA Study Note")
            if reader.count() > 0 and reader.is_visible():
                reader.locator('button[aria-label="Add to favorites"]').click()
                settle(page, 180)
                reader.locator('button[aria-label="Back to resources"]').click()
                reader.wait_for(state="hidden")
                settle(page, 260)
            else:
                card_open = page.get_by_role("button", name="Open QA Study Note")
                card_open.wait_for(state="visible")
                card = card_open.locator("xpath=..")
                card.hover()
                settle(page, 140)
                fav_btn = card.locator('button[aria-label="Add QA Study Note to favorites"]')
                fav_btn.click()
                settle(page, 180)

            fav_active = page.locator('button[aria-label="Remove QA Study Note from favorites"]').count() > 0
            steps["resource_created_and_favorited"] = fav_active
            if not fav_active:
                errors.append("QA Study Note was not marked as favorite after creation.")

            # 2) Calendar: create "QA Study Session" using single top-bar + New CTA & custom DatePickerPopover.
            click_workspace_tab(page, "Calendar")
            page.locator('header button[aria-label="New event"]').click()
            ev_modal = page.get_by_role("dialog", name="New event")
            ev_modal.wait_for(state="visible")
            ev_modal.locator("#folio-ev-title").fill("QA Study Session")
            ev_modal.locator('button[aria-label="Start date"]').click()
            dp = page.get_by_role("dialog", name="Start date")
            dp.wait_for(state="visible")
            # Pick a visible day cell in the current month via custom popover grid.
            day_cells = dp.locator('[role="grid"] button[role="gridcell"]')
            picked_iso = None
            target_cell = day_cells.nth(14)  # Middle of the displayed 6x7 grid (always current month).
            picked_iso = target_cell.get_attribute("data-iso")
            target_cell.click()
            dp.wait_for(state="hidden")
            settle(page, 180)
            ev_modal.get_by_role("button", name="Create", exact=True).click()
            ev_modal.wait_for(state="hidden")
            settle(page, 380)
            notes.append(f"picked_event_iso={picked_iso}")
            ev_present = page.locator("text=QA Study Session").locator("visible=true").count() > 0
            if not ev_present:
                click_calendar_view(page, "Agenda")
                ev_present = page.locator("text=QA Study Session").locator("visible=true").count() > 0
                click_calendar_view(page, "Month")
            steps["calendar_event_created"] = ev_present
            if not ev_present:
                errors.append("QA Study Session not visible on Calendar after creation.")

            # 3) Mail -> Calendar -> Resources bidirectional demo workflow (multi-event + Plan this email).
            click_workspace_tab(page, "Mail")
            cs_row = page.locator('button:has-text("CS 201 Midterm Scope")').first
            cs_row.click()
            settle(page, 320)

            article = page.locator('section[aria-label="Message reader"] article').first
            both_cards = (
                article.locator("text=Prof. Brooks Extra Office Hours").count() > 0
                and article.locator("text=CS 201 Midterm Exam").count() > 0
            )
            steps["mail_multi_event_cards"] = both_cards
            if not both_cards:
                errors.append("Expected Prof. Brooks email to show both Extra Office Hours and CS 201 Midterm cards.")

            plan_btn = article.get_by_role("button", name="Plan this email")
            if plan_btn.count() > 0 and plan_btn.is_visible():
                plan_btn.click()
                settle(page, 380)
                in_cal_btn = article.locator('button:has-text("In Calendar · View")').first
                saved_btn = page.locator('section[aria-label="Attachments"] button:has-text("Saved · Open")').first
                in_cal_btn.wait_for(state="visible")
                saved_btn.wait_for(state="visible")
                suggested_title = "Prof. Brooks Extra Office Hours"
                steps["mail_event_added_to_calendar"] = True
                steps["mail_attachment_saved"] = True
                steps["plan_this_email_bundle"] = True
            else:
                steps["plan_this_email_bundle"] = False
                errors.append("Expected 'Plan this email' button on Prof. Brooks email.")
                add_cal_btn = article.locator('button:has-text("Add to Calendar")').first
                add_cal_btn.click()
                ev_modal2 = page.get_by_role("dialog", name="New event")
                ev_modal2.wait_for(state="visible")
                page.wait_for_function(
                    '() => { const el = document.querySelector("#folio-ev-title"); return Boolean(el && el.value && el.value.trim().length > 0); }',
                    timeout=3000,
                )
                suggested_title = ev_modal2.locator("#folio-ev-title").input_value()
                ev_modal2.get_by_role("button", name="Create", exact=True).click()
                ev_modal2.wait_for(state="hidden")
                settle(page, 380)
                in_cal_btn = article.locator('button:has-text("In Calendar · View")').first
                in_cal_btn.wait_for(state="visible")
                steps["mail_event_added_to_calendar"] = bool(suggested_title.strip()) and in_cal_btn.is_visible()
                save_btn = page.locator('section[aria-label="Attachments"] button:has-text("Save to Resources")').first
                save_btn.click()
                page.locator('section[aria-label="Attachments"] button:has-text("Saved · Open")').first.wait_for(state="visible")
                steps["mail_attachment_saved"] = True
            notes.append(f"mail_suggested_event={suggested_title}")

            # Open the scheduled event directly from Mail: must show BOTH the saved PDF and source email.
            steps["bidirectional_event_to_resource_and_mail"] = False
            in_cal_btn.click()
            detail_modal2 = page.get_by_role("dialog", name="Event details")
            detail_modal2.wait_for(state="visible")
            linked_pdf_btn = detail_modal2.locator('button:has-text("CS201 Midterm Guide")').first
            linked_pdf_btn.wait_for(state="visible")
            source_mail_btn = detail_modal2.locator('button:has-text("CS 201 Midterm Scope")').first
            source_mail_btn.wait_for(state="visible")

            # Follow the linked PDF from Event details -> Resources Reader, verify linked Event + Mail chips.
            linked_pdf_btn.click()
            detail_modal2.wait_for(state="hidden")
            settle(page, 420)
            pdf_reader = page.get_by_role("dialog", name="CS201 Midterm Guide")
            pdf_reader.wait_for(state="visible")
            pdf_mail_chip = pdf_reader.locator('button:has-text("CS 201 Midterm Scope")').first
            pdf_event_chip = pdf_reader.locator(f'button:has-text("{suggested_title}")').first
            pdf_mail_chip.wait_for(state="visible")
            pdf_event_chip.wait_for(state="visible")
            pdf_masthead = pdf_reader.locator('text="CS 201 MIDTERM SCOPE"').first
            pdf_masthead.wait_for(state="visible")
            steps["pdf_handout_label_present"] = pdf_reader.locator("text=Handout · Markdown").count() > 0
            dismiss_toasts(page)
            page.screenshot(path=str(OUT / "res-reader-pdf-light-1440x900.png"))
            steps["bidirectional_event_to_resource_and_mail"] = True

            # Verify renaming the saved PDF preserves the Mail <-> Resources link via sourceAttachmentId.
            title_input = pdf_reader.get_by_label("Resource title")
            title_input.fill("CS201 Midterm Renamed")
            title_input.press("Enter")
            settle(page, 220)
            renamed_reader = page.get_by_role("dialog", name="CS201 Midterm Renamed")
            renamed_reader.wait_for(state="visible")
            renamed_reader.locator('button:has-text("CS 201 Midterm Scope")').first.click()
            renamed_reader.wait_for(state="hidden")
            settle(page, 380)
            saved_open_after_rename = page.locator('section[aria-label="Attachments"] button:has-text("Saved · Open")').first
            saved_open_after_rename.wait_for(state="visible")
            saved_open_after_rename.click()
            settle(page, 380)
            renamed_reader.wait_for(state="visible")
            title_input2 = renamed_reader.get_by_label("Resource title")
            title_input2.fill("CS201 Midterm Guide")
            title_input2.press("Enter")
            settle(page, 220)
            pdf_reader.wait_for(state="visible")
            steps["rename_preserves_mail_attachment_link"] = True

            # Return to the source email from the PDF reader chip.
            pdf_reader.locator('button:has-text("CS 201 Midterm Scope")').first.click()
            pdf_reader.wait_for(state="hidden")
            settle(page, 420)
            reader_heading = page.locator('section[aria-label="Message reader"] h1', has_text="CS 201 Midterm Scope")
            reader_heading.wait_for(state="visible")
            steps["bidirectional_event_to_mail_bridge"] = reader_heading.is_visible()
            if not steps["bidirectional_event_to_mail_bridge"]:
                errors.append("Bidirectional Resource reader -> Mail bridge did not show 'CS 201 Midterm Scope'.")

            # 3b) Mail Import modal: paste raw email with a detected event.
            import_btn = page.get_by_role("button", name="Import email").first
            if import_btn.count() > 0 and import_btn.is_visible():
                import_btn.click()
                imp_dlg = page.locator('[role="dialog"]').filter(has_text="Import").first
                imp_dlg.wait_for(state="visible")
                settle(page, 220)
                textarea = imp_dlg.locator("textarea").first
                textarea.fill(
                    "Subject: Robotics Lab Sync\n"
                    "From: Samira <samira@oakridge.edu>\n\n"
                    "Join us tomorrow from 16:00 to 17:00 in Makerspace Bay B."
                )
                imp_submit = imp_dlg.locator('button:has-text("Import")').last
                imp_submit.click()
                imp_dlg.wait_for(state="hidden")
                settle(page, 380)
                imported_ok = (
                    page.locator('section[aria-label="Message reader"] h1', has_text="Robotics Lab Sync").count() > 0
                    and page.locator('section[aria-label="Message reader"] article button:has-text("Add to Calendar")').count() > 0
                )
                steps["mail_import_raw_email"] = imported_ok
                if not imported_ok:
                    errors.append("Imported raw email did not select Robotics Lab Sync with detected event.")
            else:
                steps["mail_import_raw_email"] = False
                errors.append("Mail Import button not found.")

            # 4) Toggle dark mode.
            theme_btn = page.locator('header button[aria-label="Switch to dark mode"]')
            theme_btn.click()
            settle(page, 240)
            theme_now = page.evaluate("() => document.documentElement.getAttribute('data-theme')")
            steps["dark_mode_toggled"] = theme_now == "dark"
            if theme_now != "dark":
                errors.append(f"Expected dark theme after toggle, got {theme_now}")

            # 5) Reload and assert persistence across storage & rendered DOM.
            page.reload(wait_until="networkidle")
            settle(page, 480)

            theme_after = page.evaluate("() => document.documentElement.getAttribute('data-theme')")
            steps["persisted_theme_dark"] = theme_after == "dark"
            if theme_after != "dark":
                errors.append(f"Theme did not persist after reload: {theme_after}")

            steps["persisted_active_tab_mail"] = (
                page.get_by_role("tab", name="Mail").get_attribute("aria-selected") == "true"
            )
            click_workspace_tab(page, "Resources")

            qa_note_persisted = page.get_by_role("button", name="Open QA Study Note").count() > 0
            qa_note_fav_persisted = page.get_by_role("button", name="Remove QA Study Note from favorites").count() > 0
            steps["persisted_qa_note"] = qa_note_persisted and qa_note_fav_persisted
            if not steps["persisted_qa_note"]:
                errors.append("QA Study Note or its favorite state did not persist after reload.")

            # Saved PDF attachment "CS201-Midterm-Guide.pdf" -> "CS201 Midterm Guide"
            saved_att_persisted = page.get_by_role("button", name="Open CS201 Midterm Guide").count() > 0
            steps["persisted_mail_attachment"] = saved_att_persisted
            if not saved_att_persisted:
                errors.append("Saved attachment 'CS201 Midterm Guide' not found in Resources after reload.")

            # Capture dark-mode PDF reader screenshot & verify masthead visibility after reload.
            if saved_att_persisted:
                page.get_by_role("button", name="Open CS201 Midterm Guide").first.click()
                pdf_dark = page.get_by_role("dialog", name="CS201 Midterm Guide")
                pdf_dark.wait_for(state="visible")
                pdf_dark.locator('text="CS 201 MIDTERM SCOPE"').first.wait_for(state="visible")
                dismiss_toasts(page)
                settle(page, 220)
                page.screenshot(path=str(OUT / "res-reader-pdf-dark-1440x900.png"))
                pdf_dark.locator('button[aria-label="Back to resources"]').click()
                pdf_dark.wait_for(state="hidden")
                settle(page, 260)
                steps["dark_pdf_reader_verified"] = True

            # 5b) Verify Wave 12 Resource editors (spreadsheet cell edit/sum, slide editor toggle, markdown edit).
            page.get_by_role("button", name="Open Mutual Aid Pantry Inventory").first.click()
            sheet_dlg = page.get_by_role("dialog", name="Mutual Aid Pantry Inventory")
            sheet_dlg.wait_for(state="visible")
            settle(page, 240)
            initial_tfoot = sheet_dlg.locator("tfoot").text_content() or ""
            cell_42 = sheet_dlg.locator("tbody tr").first.locator("button:has-text('42'), td:has-text('42')").first
            cell_42.click()
            cell_input = sheet_dlg.locator("tbody input").first
            cell_input.wait_for(state="visible")
            cell_input.fill("52")
            cell_input.press("Enter")
            settle(page, 200)
            updated_tfoot = sheet_dlg.locator("tfoot").text_content() or ""
            steps["spreadsheet_edit_updates_sum"] = ("280" in initial_tfoot and "290" in updated_tfoot) or (updated_tfoot != initial_tfoot)
            if not steps["spreadsheet_edit_updates_sum"]:
                errors.append(f"Spreadsheet sum did not update: before={initial_tfoot!r}, after={updated_tfoot!r}")
            sheet_dlg.locator('button[aria-label="Back to resources"]').click()
            sheet_dlg.wait_for(state="hidden")
            settle(page, 220)

            page.get_by_role("button", name="Open Priority Queues & Binary Heaps").first.click()
            slides_dlg = page.get_by_role("dialog", name="Priority Queues & Binary Heaps")
            slides_dlg.wait_for(state="visible")
            edit_slides_btn = slides_dlg.get_by_role("button", name="Edit slides")
            if edit_slides_btn.count() > 0:
                before_inputs = slides_dlg.locator("input, textarea").count()
                edit_slides_btn.click()
                settle(page, 200)
                after_inputs = slides_dlg.locator("input, textarea").count()
                steps["slide_editor_toggles"] = after_inputs > before_inputs
            else:
                steps["slide_editor_toggles"] = False
                errors.append("Edit slides button not found in Priority Queues & Binary Heaps.")
            slides_dlg.locator('button[aria-label="Back to resources"]').click()
            slides_dlg.wait_for(state="hidden")
            settle(page, 220)

            page.get_by_role("button", name="Open Graph Traversal Study Guide").first.click()
            md_dlg = page.get_by_role("dialog", name="Graph Traversal Study Guide")
            md_dlg.wait_for(state="visible")
            md_dlg.get_by_role("tab", name="Edit").click()
            settle(page, 200)
            steps["markdown_edit_mode_works"] = md_dlg.locator("textarea").count() > 0
            md_dlg.get_by_role("tab", name="Read").click()
            settle(page, 180)
            md_dlg.locator('button[aria-label="Back to resources"]').click()
            md_dlg.wait_for(state="hidden")
            settle(page, 220)

            img_health = page.evaluate(
                """async () => {
                  const imgs = Array.from(document.querySelectorAll("img"));
                  for (const img of imgs) {
                    img.scrollIntoView({ behavior: "instant", block: "center" });
                    if (!img.complete) {
                      await new Promise((resolve) => {
                        const timer = setTimeout(resolve, 2000);
                        img.addEventListener("load", () => { clearTimeout(timer); resolve(); }, { once: true });
                        img.addEventListener("error", () => { clearTimeout(timer); resolve(); }, { once: true });
                      });
                    }
                  }
                  const broken = imgs
                    .filter((img) => !img.complete || img.naturalWidth <= 0)
                    .map((img) => img.getAttribute("alt") || (img.getAttribute("src") || "").slice(0, 48) || "img");
                  const darkThemed = imgs.filter((img) => (img.getAttribute("src") || "").includes("%23161617") || (img.getAttribute("src") || "").includes("%23000000")).length;
                  const scroller = document.querySelector(".js-scroll-page");
                  if (scroller) scroller.scrollTop = 0;
                  return { total: imgs.length, broken, darkThemed };
                }"""
            )
            steps["dark_images_healthy"] = len(img_health["broken"]) == 0 and img_health["total"] > 0
            notes.append(f"dark_images_total={img_health['total']} dark_themed={img_health['darkThemed']}")
            if not steps["dark_images_healthy"]:
                errors.append(f"Broken images after dark-mode reload: {img_health['broken']}")

            click_workspace_tab(page, "Calendar")
            qa_event_persisted = page.locator("text=QA Study Session").locator("visible=true").count() > 0
            if not qa_event_persisted:
                # Fallback check in Agenda view in case picked date is scrolled out of month summary.
                click_calendar_view(page, "Agenda")
                qa_event_persisted = page.locator("text=QA Study Session").locator("visible=true").count() > 0
            steps["persisted_qa_event"] = qa_event_persisted
            if not qa_event_persisted:
                errors.append("QA Study Session did not persist in Calendar after reload.")

            persisted_plan_ev = page.locator("text=Prof. Brooks Extra Office Hours").count() > 0
            ps4_present = page.locator("text=CS 201 PS4 Due").count() > 0
            if not (persisted_plan_ev and ps4_present):
                click_calendar_view(page, "Agenda")
                persisted_plan_ev = persisted_plan_ev or page.locator("text=Prof. Brooks Extra Office Hours").count() > 0
                ps4_present = ps4_present or page.locator("text=CS 201 PS4 Due").count() > 0
            steps["persisted_plan_this_email_event"] = persisted_plan_ev
            if not steps["persisted_plan_this_email_event"]:
                errors.append("Event created via 'Plan this email' did not persist after reload.")

            steps["calendar_ps4_copy_present"] = ps4_present
            page.get_by_role("button", name="Display", exact=True).click()
            cal_prefs = page.get_by_role("dialog", name="Calendar display preferences")
            cal_prefs.wait_for(state="visible")
            steps["ics_controls_present"] = (
                cal_prefs.get_by_role("button", name="Import .ics").is_visible()
                and cal_prefs.get_by_role("button", name="Export .ics").is_visible()
            )
            page.keyboard.press("Escape")
            cal_prefs.wait_for(state="hidden")
        except Exception as exc:  # noqa: BLE001
            errors.append(f"E2E exception: {exc}")

    return {
        "steps": steps,
        "notes": notes,
        "errors": errors,
        "passed": len(errors) == 0 and all(steps.values()),
    }


def run_overflow_menu_e2e(browser: Browser, base_url: str, err_log: NetworkAndErrorLog) -> dict[str, Any]:
    steps: dict[str, bool] = {}
    errors: list[str] = []
    persisted_ws: str | None = None

    try:
        with open_context(browser, 1440, 900, theme="light") as (_ctx, page):
            err_log.attach(page, "overflow-menu-desktop")
            page.goto(f"{base_url}/", wait_until="networkidle")
            settle(page, 380)

            # Create a real 3rd, 4th, and 5th linked event via Calendar UI (proves AppSelect + overflow Home/End/Tab).
            click_workspace_tab(page, "Calendar")
            for idx in range(3):
                page.locator('header button[aria-label="New event"]').click()
                ev_modal = page.get_by_role("dialog", name="New event")
                ev_modal.wait_for(state="visible")
                ev_modal.locator("#folio-ev-title").fill(f"QA Overflow Review {idx + 1}")
                ev_modal.locator('button[aria-label="Add linked resource"]').click()
                listbox = page.locator('[data-select-popover="true"]')
                listbox.wait_for(state="visible")
                listbox.get_by_role("option", name="Graph Traversal Study Guide").click()
                listbox.wait_for(state="hidden")
                ev_modal.get_by_role("button", name="Create", exact=True).click()
                ev_modal.wait_for(state="hidden")
                settle(page, 200)

            persisted_ws = page.evaluate(f"() => localStorage.getItem({json.dumps(WORKSPACE_STORAGE_KEY)})")
            if not persisted_ws:
                return {"steps": {"created_overflow_events": False}, "errors": ["Workspace did not persist after creating overflow linked events."], "passed": False}
            steps["created_overflow_events_via_ui"] = True

            click_workspace_tab(page, "Resources")
            page.get_by_role("button", name="Open Graph Traversal Study Guide").click()
            reader = page.get_by_role("dialog", name="Graph Traversal Study Guide")
            reader.wait_for(state="visible")
            settle(page, 260)

            dismiss_toasts(page)
            trigger = reader.locator('button[aria-label="4 more linked events"]')
            trigger.wait_for(state="visible")
            trigger.click()
            menu = page.get_by_role("menu", name="More linked events")
            menu.wait_for(state="visible")
            settle(page, 220)
            page.keyboard.press("End")
            end_txt = page.evaluate("() => document.activeElement?.textContent || ''")
            page.keyboard.press("Home")
            home_txt = page.evaluate("() => document.activeElement?.textContent || ''")
            page.keyboard.press("ArrowDown")
            active_info = page.evaluate("() => ({ role: document.activeElement?.getAttribute('role') || '', text: document.activeElement?.textContent || '' })")
            steps["desktop_menu_keyboard_focus"] = (
                "QA Overflow Review 3" in end_txt
                and "CS 201 Midterm Exam" in home_txt
                and active_info["role"] == "menuitem"
                and "QA Overflow Review 1" in active_info["text"]
            )
            if not steps["desktop_menu_keyboard_focus"]:
                errors.append(f"Keyboard nav failed: end={end_txt!r}, home={home_txt!r}, down={active_info!r}")

            page.screenshot(path=str(OUT / "res-overflow-menu-light-1440x900.png"))

            page.keyboard.press("Escape")
            menu.wait_for(state="hidden")
            settle(page, 180)
            reader_still_open = reader.is_visible()
            focus_back = page.evaluate("() => document.activeElement?.getAttribute('aria-label') === '4 more linked events'")
            steps["desktop_escape_keeps_reader_and_restores_focus"] = reader_still_open and bool(focus_back)
            if not steps["desktop_escape_keeps_reader_and_restores_focus"]:
                errors.append(f"Escape check failed: reader_open={reader_still_open}, focus_back={focus_back}")

            # Tab / Shift+Tab must keep focus inside ResourceReaderOverlay (never drop to document.body).
            trigger.click()
            menu.wait_for(state="visible")
            settle(page, 160)
            page.keyboard.press("Tab")
            menu.wait_for(state="hidden")
            settle(page, 120)
            tab_focus = page.evaluate("() => ({ aria: document.activeElement?.getAttribute('aria-label') || '', inDialog: Boolean(document.activeElement?.closest('[role=\"dialog\"]')), isBody: document.activeElement === document.body })")
            trigger.click()
            menu.wait_for(state="visible")
            settle(page, 160)
            page.keyboard.press("Shift+Tab")
            menu.wait_for(state="hidden")
            settle(page, 120)
            shifttab_focus = page.evaluate("() => ({ aria: document.activeElement?.getAttribute('aria-label') || '', inDialog: Boolean(document.activeElement?.closest('[role=\"dialog\"]')), isBody: document.activeElement === document.body })")
            steps["desktop_tab_stays_in_dialog"] = (
                bool(tab_focus["inDialog"]) and not tab_focus["isBody"] and tab_focus["aria"] == "Links and sharing"
                and bool(shifttab_focus["inDialog"]) and not shifttab_focus["isBody"] and shifttab_focus["aria"] == "4 more linked events"
            )
            if not steps["desktop_tab_stays_in_dialog"]:
                errors.append(f"Tab focus trap failed: tab={tab_focus}, shiftTab={shifttab_focus}")

            trigger.click()
            menu.wait_for(state="visible")
            menu.get_by_role("menuitem", name="QA Overflow Review 1").click()
            detail = page.get_by_role("dialog", name="Event details")
            detail.wait_for(state="visible")
            navigated_ok = detail.locator("text=QA Overflow Review 1").is_visible()
            # Pressing Escape immediately (50ms) while the menu exit animation plays must still close Event details.
            page.wait_for_timeout(50)
            page.keyboard.press("Escape")
            detail.wait_for(state="hidden")
            steps["desktop_menuitem_navigates_and_rapid_escape_closes"] = navigated_ok and detail.count() == 0
            if not steps["desktop_menuitem_navigates_and_rapid_escape_closes"]:
                errors.append("Clicking overflow menuitem or rapid Escape on Event details failed.")

        with open_context(browser, 420, 844, theme="light") as (ctx, page):
            err_log.attach(page, "overflow-menu-mobile")
            if persisted_ws:
                ctx.add_init_script(
                    f"try {{ window.localStorage.setItem({json.dumps(WORKSPACE_STORAGE_KEY)}, {json.dumps(persisted_ws)}); }} catch {{}}"
                )
            page.goto(f"{base_url}/", wait_until="networkidle")
            settle(page, 380)

            page.get_by_role("button", name="Open Graph Traversal Study Guide").click()
            reader = page.get_by_role("dialog", name="Graph Traversal Study Guide")
            reader.wait_for(state="visible")
            settle(page, 260)
            mobile_check = page.evaluate(
                """() => {
                  const overflowPx = Math.round(document.documentElement.scrollWidth - window.innerWidth);
                  const strip = Array.from(document.querySelectorAll('[role="dialog"] div.overflow-x-auto'))
                    .find((el) => getComputedStyle(el).display !== 'none');
                  const buttons = strip ? Array.from(strip.querySelectorAll('button')).map((b) => b.textContent?.trim() || '') : [];
                  const plusHidden = Array.from(document.querySelectorAll('[role="dialog"] button[aria-haspopup="menu"]'))
                    .every((b) => getComputedStyle(b).display === 'none' || b.offsetParent === null);
                  return { overflowPx, buttons, plusHidden };
                }"""
            )
            has_all_links = any("QA Overflow Review 3" in b for b in mobile_check["buttons"]) and len(mobile_check["buttons"]) >= 5
            steps["mobile_strip_shows_all_links_zero_overflow"] = (
                mobile_check["overflowPx"] <= 0 and bool(mobile_check["plusHidden"]) and has_all_links
            )
            if not steps["mobile_strip_shows_all_links_zero_overflow"]:
                errors.append(f"Mobile overflow strip check failed: {mobile_check}")
    except Exception as exc:  # noqa: BLE001
        errors.append(f"Overflow E2E exception: {exc}")

    return {"steps": steps, "errors": errors, "passed": len(errors) == 0 and all(steps.values())}


def run_wave12f_e2e(browser: Browser, base_url: str, err_log: NetworkAndErrorLog) -> dict[str, Any]:
    """Isolated Wave 12F E2E checks: wiki-link backlinks, folder-pack merge, IndexedDB PDF, .ics, and quota guard."""
    steps: dict[str, bool] = {}
    notes: list[str] = []
    errors: list[str] = []

    minimal_pdf_bytes = (
        b"%PDF-1.4\n"
        b"1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n"
        b"2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n"
        b"3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R >>\nendobj\n"
        b"4 0 obj\n<< /Length 49 >>\nstream\nBT (QA Local IndexedDB PDF Handout) Tj ET\nendstream\nendobj\n"
        b"trailer\n<< /Root 1 0 R >>\n%%EOF\n"
    )

    # 1) [[Wiki Link]] -> target -> Links menu "Referenced by" backlink -> source
    try:
        with open_context(browser, 1440, 900, theme="light") as (_ctx, page):
            err_log.attach(page, "wave12f-wikilinks")
            page.goto(f"{base_url}/", wait_until="networkidle")
            settle(page, 360)

            pantry_card = page.locator('article[data-resource-id="res-aid-checklist"]').first
            pantry_card.wait_for(state="visible")
            checklist_pill = pantry_card.locator('span[aria-label="2 of 5 items checked"]').first
            has_pill = (
                checklist_pill.count() > 0
                and checklist_pill.is_visible()
                and (checklist_pill.text_content() or "").strip() == "2/5"
            )
            steps["checklist_progress_pill_2_of_5"] = has_pill
            if not has_pill:
                errors.append("Expected '2/5' checklist progress pill on Saturday Pantry Shift Checklist card.")

            page.get_by_role("button", name="Open Graph Traversal Study Guide").click()
            src_reader = page.get_by_role("dialog", name="Graph Traversal Study Guide")
            src_reader.wait_for(state="visible")
            wiki_btn = src_reader.locator('button[title=\'Open "Priority Queues & Binary Heaps"\']').first
            wiki_btn.wait_for(state="visible")
            wiki_btn.click()

            tgt_reader = page.get_by_role("dialog", name="Priority Queues & Binary Heaps")
            tgt_reader.wait_for(state="visible")
            steps["wiki_link_opens_target"] = True

            tgt_reader.locator('button[aria-label="Links and sharing"]').click()
            links_dlg = page.get_by_role("dialog", name="Resource links and sharing")
            links_dlg.wait_for(state="visible")
            settle(page, 180)
            has_ref_heading = links_dlg.locator("text=Referenced by").count() > 0
            backlink_btn = links_dlg.locator('button:has-text("Graph Traversal Study Guide")').first
            has_backlink = has_ref_heading and backlink_btn.count() > 0 and backlink_btn.is_visible()
            steps["backlink_referenced_by_lists_source"] = has_backlink
            if not has_backlink:
                errors.append("Expected 'Referenced by' section listing 'Graph Traversal Study Guide' in Links menu.")
                steps["backlink_navigates_back"] = False
            else:
                backlink_btn.click()
                links_dlg.wait_for(state="hidden")
                src_reader.wait_for(state="visible")
                steps["backlink_navigates_back"] = True
                src_reader.locator('button[aria-label="Back to resources"]').click()
                src_reader.wait_for(state="hidden")
    except Exception as exc:  # noqa: BLE001
        steps.setdefault("checklist_progress_pill_2_of_5", False)
        steps.setdefault("wiki_link_opens_target", False)
        steps.setdefault("backlink_referenced_by_lists_source", False)
        steps.setdefault("backlink_navigates_back", False)
        errors.append(f"Wave 12F wiki-link/backlink exception: {exc}")

    # 2) Folder-pack import preserves existing event's local linkedResourceIds
    try:
        with open_context(browser, 1440, 900, theme="light") as (_ctx, page):
            err_log.attach(page, "wave12f-folder-pack")
            page.goto(f"{base_url}/", wait_until="networkidle")
            settle(page, 360)

            # Flush seeded state to localStorage cleanly via reader favorite toggle (no hover or toast).
            page.get_by_role("button", name="Open Graph Traversal Study Guide").first.click()
            flush_reader = page.get_by_role("dialog", name="Graph Traversal Study Guide")
            flush_reader.wait_for(state="visible")
            flush_reader.locator('button[aria-label="Remove from favorites"]').click()
            settle(page, 100)
            flush_reader.locator('button[aria-label="Add to favorites"]').click()
            settle(page, 100)
            flush_reader.locator('button[aria-label="Back to resources"]').click()
            flush_reader.wait_for(state="hidden")
            settle(page, 180)

            base_ev = page.evaluate(
                f"""() => {{
                  const raw = window.localStorage.getItem({json.dumps(WORKSPACE_STORAGE_KEY)});
                  if (!raw) return null;
                  const state = JSON.parse(raw);
                  return (state.events || []).find((e) => e.id === "evt-study-graphs") || null;
                }}"""
            )
            if not base_ev:
                raise RuntimeError("Seed event 'evt-study-graphs' missing from localStorage.")

            pack_ev = {
                k: v for k, v in base_ev.items() if k not in ("linkedResourceId", "linkedResourceIds")
            }
            pack_ev["title"] = "Graph Algorithms Study Block (Pack)"
            pack_ev["linkedResourceIds"] = []

            pack_payload = {
                "app": "Folio",
                "kind": "folder-pack",
                "version": 1,
                "folder": "QA Folder Pack",
                "exportedAt": "2026-12-20T00:00:00.000Z",
                "resources": [
                    {
                        "id": "res-qa-pack-note",
                        "title": "QA Pack Study Sheet",
                        "kind": "note",
                        "folder": "QA Folder Pack",
                        "tags": ["pack"],
                        "isFavorite": False,
                        "excerpt": "Pack note",
                        "content": "# Pack note",
                        "createdAt": "2026-12-20T00:00:00.000Z",
                        "updatedAt": "2026-12-20T00:00:00.000Z",
                    }
                ],
                "events": [pack_ev],
            }
            pack_bytes = json.dumps(pack_payload).encode("utf-8")

            page.locator('header button[aria-label="Settings"]').click()
            settings_dlg = page.get_by_role("dialog", name="Settings")
            settings_dlg.wait_for(state="visible")
            settle(page, 180)
            import_pack_btn = settings_dlg.locator("button", has_text="Import backup").first
            with page.expect_file_chooser() as fc_info:
                import_pack_btn.click()
            fc_info.value.set_files(
                {"name": "qa-folder-pack.json", "mimeType": "application/json", "buffer": pack_bytes}
            )
            try:
                page.wait_for_function(
                    f"""() => {{
                      const raw = window.localStorage.getItem({json.dumps(WORKSPACE_STORAGE_KEY)});
                      if (!raw) return false;
                      const state = JSON.parse(raw);
                      return (state.resources || []).some((r) => r.id === "res-qa-pack-note");
                    }}""",
                    timeout=3000,
                )
            except Exception:  # noqa: BLE001
                pass
            settle(page, 220)

            after_pack = page.evaluate(
                f"""() => {{
                  const raw = window.localStorage.getItem({json.dumps(WORKSPACE_STORAGE_KEY)});
                  if (!raw) return null;
                  const state = JSON.parse(raw);
                  const ev = (state.events || []).find((e) => e.id === "evt-study-graphs") || null;
                  const res = (state.resources || []).find((r) => r.id === "res-cs201-graphs") || null;
                  const packRes = (state.resources || []).find((r) => r.id === "res-qa-pack-note") || null;
                  return {{
                    evTitle: ev ? ev.title : null,
                    evLinks: ev ? (ev.linkedResourceIds || []) : [],
                    evPrimary: ev ? (ev.linkedResourceId || null) : null,
                    resEvents: res ? (res.linkedEventIds || []) : [],
                    hasPackRes: Boolean(packRes),
                  }};
                }}"""
            )
            links_preserved = bool(
                after_pack
                and after_pack["hasPackRes"]
                and after_pack["evTitle"] == "Graph Algorithms Study Block (Pack)"
                and "res-cs201-graphs" in after_pack["evLinks"]
                and "evt-study-graphs" in after_pack["resEvents"]
            )
            steps["folder_pack_import_preserves_event_links"] = links_preserved
            notes.append(f"folder_pack_after={after_pack}")
            if not links_preserved:
                errors.append(f"Folder-pack import did not preserve local linkedResourceIds: {after_pack}")
    except Exception as exc:  # noqa: BLE001
        steps["folder_pack_import_preserves_event_links"] = False
        errors.append(f"Wave 12F folder-pack exception: {exc}")

    # 2b) Folder-pack import via ResourcesFilterBar "Import pack" file input
    try:
        with open_context(browser, 1440, 900, theme="light") as (_ctx, page):
            err_log.attach(page, "wave12f-filterbar-pack")
            page.goto(f"{base_url}/", wait_until="networkidle")
            settle(page, 360)

            fb_pack_payload = {
                "app": "Folio",
                "kind": "folder-pack",
                "version": 1,
                "folder": "QA FilterBar Pack",
                "exportedAt": "2026-12-20T00:00:00.000Z",
                "resources": [
                    {
                        "id": "res-qa-filterbar-note",
                        "title": "QA FilterBar Note",
                        "kind": "note",
                        "folder": "QA FilterBar Pack",
                        "tags": ["pack"],
                        "isFavorite": False,
                        "excerpt": "Imported via ResourcesFilterBar",
                        "content": "# QA FilterBar Note\n- [x] Verified pack import",
                        "createdAt": "2026-12-20T00:00:00.000Z",
                        "updatedAt": "2026-12-20T00:00:00.000Z",
                    }
                ],
                "events": [],
            }
            fb_pack_bytes = json.dumps(fb_pack_payload).encode("utf-8")

            import_pack_btn = page.get_by_role("button", name="Import folder pack").first
            import_pack_btn.wait_for(state="visible")
            with page.expect_file_chooser() as fc_info:
                import_pack_btn.click()
            fc_info.value.set_files(
                {"name": "qa-filterbar-pack.json", "mimeType": "application/json", "buffer": fb_pack_bytes}
            )
            page.wait_for_function(
                f"""() => {{
                  const raw = window.localStorage.getItem({json.dumps(WORKSPACE_STORAGE_KEY)});
                  if (!raw) return false;
                  const state = JSON.parse(raw);
                  return (state.resources || []).some((r) => r.id === "res-qa-filterbar-note");
                }}""",
                timeout=3000,
            )
            page.locator('[role="tablist"][aria-label="Resource categories"] button[role="tab"]').filter(has_text="Notes").click()
            settle(page, 260)
            fb_card = page.get_by_role("button", name="Open QA FilterBar Note").first
            fb_card.wait_for(state="visible")
            steps["resources_import_pack_file_input"] = fb_card.is_visible()
            if not steps["resources_import_pack_file_input"]:
                errors.append("Folder pack imported via ResourcesFilterBar 'Import pack' was not visible under Notes.")
    except Exception as exc:  # noqa: BLE001
        steps["resources_import_pack_file_input"] = False
        errors.append(f"Wave 12F ResourcesFilterBar import pack exception: {exc}")

    # 3) IndexedDB PDF upload + reload persistence
    try:
        with open_context(browser, 1440, 900, theme="light") as (_ctx, page):
            err_log.attach(page, "wave12f-idb-pdf")
            page.goto(f"{base_url}/", wait_until="networkidle")
            settle(page, 360)

            page.locator('header button[aria-label="New resource"]').click()
            modal = page.get_by_role("dialog", name="New resource")
            modal.wait_for(state="visible")
            modal.locator('input[type="file"]').set_input_files(
                {"name": "QA Local Handout.pdf", "mimeType": "application/pdf", "buffer": minimal_pdf_bytes}
            )
            modal.locator("text=QA Local Handout.pdf").wait_for(state="visible")
            settle(page, 220)
            create_btn = modal.get_by_role("button", name="Create", exact=True)
            create_btn.click()
            modal.wait_for(state="hidden")

            pdf_reader = page.get_by_role("dialog", name="QA Local Handout")
            pdf_reader.wait_for(state="visible")
            open_pdf_link = pdf_reader.locator('a:has-text("Open PDF")').first
            open_pdf_link.wait_for(state="visible")
            href_before = open_pdf_link.get_attribute("href") or ""
            banner_before = pdf_reader.locator("text=Local PDF · 1 page").count() > 0
            has_flag = bool(
                page.evaluate(
                    f"""() => {{
                      const raw = window.localStorage.getItem({json.dumps(WORKSPACE_STORAGE_KEY)});
                      if (!raw) return false;
                      const state = JSON.parse(raw);
                      return (state.resources || []).some((r) => r.title === "QA Local Handout" && r.hasLocalPdfBlob === true);
                    }}"""
                )
            )
            uploaded_ok = has_flag and banner_before and href_before.startswith("blob:")
            steps["idb_pdf_upload_renders_blob"] = uploaded_ok
            if not uploaded_ok:
                errors.append(
                    f"IndexedDB PDF upload check failed: has_flag={has_flag}, banner={banner_before}, href={href_before!r}"
                )

            settle(page, 360)
            page.reload(wait_until="networkidle")
            settle(page, 460)

            page.get_by_role("button", name="Open QA Local Handout").first.click()
            pdf_reader_after = page.get_by_role("dialog", name="QA Local Handout")
            pdf_reader_after.wait_for(state="visible")
            open_pdf_after = pdf_reader_after.locator('a:has-text("Open PDF")').first
            open_pdf_after.wait_for(state="visible")
            href_after = open_pdf_after.get_attribute("href") or ""
            banner_after = pdf_reader_after.locator("text=Local PDF · 1 page").count() > 0
            persisted_ok = banner_after and href_after.startswith("blob:")
            steps["idb_pdf_persists_after_reload"] = persisted_ok
            if not persisted_ok:
                errors.append(f"IndexedDB PDF did not persist after reload: banner={banner_after}, href={href_after!r}")
            pdf_reader_after.locator('button[aria-label="Back to resources"]').click()
            pdf_reader_after.wait_for(state="hidden")
    except Exception as exc:  # noqa: BLE001
        steps.setdefault("idb_pdf_upload_renders_blob", False)
        steps.setdefault("idb_pdf_persists_after_reload", False)
        errors.append(f"Wave 12F IndexedDB PDF exception: {exc}")

    # 4) .ics import (adds VEVENT + handles STATUS:CANCELLED)
    try:
        with open_context(browser, 1440, 900, theme="light") as (_ctx, page):
            err_log.attach(page, "wave12f-ics")
            page.goto(f"{base_url}/", wait_until="networkidle")
            settle(page, 360)
            click_workspace_tab(page, "Calendar")

            dates = page.evaluate(
                """() => {
                  const fmt = (d) => `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, "0")}${String(d.getDate()).padStart(2, "0")}`;
                  const now = new Date();
                  const next = new Date(now);
                  next.setDate(next.getDate() + 1);
                  return { today: fmt(now), tomorrow: fmt(next) };
                }"""
            )
            ics_text = "\r\n".join([
                "BEGIN:VCALENDAR",
                "VERSION:2.0",
                "PRODID:-//FolioQA//Test//EN",
                "BEGIN:VEVENT",
                "UID:qa-ics-import-check@cosmofolio.local",
                "SUMMARY:QA Imported Seminar",
                f"DTSTART;VALUE=DATE:{dates['today']}",
                f"DTEND;VALUE=DATE:{dates['tomorrow']}",
                "CATEGORIES:COURSE",
                "STATUS:CONFIRMED",
                "END:VEVENT",
                "BEGIN:VEVENT",
                "UID:evt-mentor-coffee@cosmofolio.local",
                "SUMMARY:Peer Tutor Pairing Coffee",
                "STATUS:CANCELLED",
                "END:VEVENT",
                "END:VCALENDAR",
                "",
            ])

            page.get_by_role("button", name="Display", exact=True).click()
            cal_prefs = page.get_by_role("dialog", name="Calendar display preferences")
            cal_prefs.wait_for(state="visible")
            with page.expect_file_chooser() as fc_info:
                cal_prefs.get_by_role("button", name="Import .ics").click()
            fc_info.value.set_files(
                {"name": "qa-import.ics", "mimeType": "text/calendar", "buffer": ics_text.encode("utf-8")}
            )
            try:
                page.wait_for_function(
                    f"""() => {{
                      const raw = window.localStorage.getItem({json.dumps(WORKSPACE_STORAGE_KEY)});
                      if (!raw) return false;
                      const evs = JSON.parse(raw).events || [];
                      return evs.some((e) => e.id === "qa-ics-import-check");
                    }}""",
                    timeout=3000,
                )
            except Exception:  # noqa: BLE001
                pass
            settle(page, 240)

            ev_visible = page.locator("text=QA Imported Seminar").locator("visible=true").count() > 0
            if not ev_visible:
                click_calendar_view(page, "Agenda")
                ev_visible = page.locator("text=QA Imported Seminar").locator("visible=true").count() > 0
            ics_store = page.evaluate(
                f"""() => {{
                  const raw = window.localStorage.getItem({json.dumps(WORKSPACE_STORAGE_KEY)});
                  if (!raw) return {{ added: false, cancelledRemoved: false }};
                  const evs = JSON.parse(raw).events || [];
                  return {{
                    added: evs.some((e) => e.id === "qa-ics-import-check" && e.title === "QA Imported Seminar"),
                    cancelledRemoved: !evs.some((e) => e.id === "evt-mentor-coffee"),
                  }};
                }}"""
            )
            ics_ok = ev_visible and bool(ics_store["added"]) and bool(ics_store["cancelledRemoved"])
            steps["ics_import_adds_and_cancels"] = ics_ok
            notes.append(f"ics_store={ics_store}")
            if not ics_ok:
                errors.append(f".ics import check failed: visible={ev_visible}, store={ics_store}")
    except Exception as exc:  # noqa: BLE001
        steps["ics_import_adds_and_cancels"] = False
        errors.append(f"Wave 12F .ics exception: {exc}")

    # 5) QuotaExceededError keeps EventEditorModal open with edits intact
    try:
        with open_context(browser, 1440, 900, theme="light") as (_ctx, page):
            err_log.attach(page, "wave12f-quota")
            page.goto(f"{base_url}/", wait_until="networkidle")
            settle(page, 360)
            click_workspace_tab(page, "Calendar")

            page.locator('header button[aria-label="New event"]').click()
            ev_modal = page.get_by_role("dialog", name="New event")
            ev_modal.wait_for(state="visible")
            title_input = ev_modal.locator("#folio-ev-title")
            title_input.fill("QA Quota Blocked Event")

            try:
                page.evaluate(
                    """() => {
                      window.__qaOrigSetItem = Storage.prototype.setItem;
                      Storage.prototype.setItem = function() {
                        throw new DOMException("Storage quota exceeded", "QuotaExceededError");
                      };
                    }"""
                )
                ev_modal.get_by_role("button", name="Create", exact=True).click()
                settle(page, 320)
                still_open = ev_modal.is_visible()
                kept_title = title_input.input_value() == "QA Quota Blocked Event" if still_open else False
                toast_text = " ".join(page.locator('[role="status"]').all_text_contents())
                saw_error_toast = "storage full" in toast_text.lower() or "could not save" in toast_text.lower()
            finally:
                page.evaluate(
                    """() => {
                      if (window.__qaOrigSetItem) {
                        Storage.prototype.setItem = window.__qaOrigSetItem;
                        delete window.__qaOrigSetItem;
                      }
                    }"""
                )

            quota_ok = still_open and kept_title and saw_error_toast
            steps["quota_exceeded_keeps_modal_open"] = quota_ok
            notes.append(f"quota_toast={toast_text!r}")
            if not quota_ok:
                errors.append(
                    f"QuotaExceededError check failed: still_open={still_open}, kept_title={kept_title}, toast={toast_text!r}"
                )
            elif ev_modal.is_visible():
                ev_modal.get_by_role("button", name="Create", exact=True).click()
                ev_modal.wait_for(state="hidden")
                settle(page, 220)
    except Exception as exc:  # noqa: BLE001
        steps["quota_exceeded_keeps_modal_open"] = False
        errors.append(f"Wave 12F quota exception: {exc}")

    return {
        "steps": steps,
        "notes": notes,
        "errors": errors,
        "passed": len(errors) == 0 and len(steps) > 0 and all(steps.values()),
    }


def run_ai_workspace_e2e(browser: Browser, base_url: str, err_log: NetworkAndErrorLog) -> dict[str, Any]:
    """Verify WorkspaceSidebar, FolioAiDock floating/docked/retracted flows, and Fetch mail & PDFs -> Digest -> Schedule all -> Undo."""
    steps: dict[str, bool] = {}
    notes: list[str] = []
    errors: list[str] = []

    try:
        with open_context(browser, 1440, 900, theme="light") as (_ctx, page):
            err_log.attach(page, "ai-workspace-e2e")
            page.goto(f"{base_url}/", wait_until="networkidle")
            settle(page, 380)

            # 1) WorkspaceSidebar: open drawer -> pin inline -> close
            page.locator('header button[aria-label="Toggle sidebar"]').click()
            drawer = page.get_by_role("dialog", name="Workspace sidebar")
            drawer.wait_for(state="visible")
            settle(page, 220)
            steps["sidebar_opened_drawer"] = drawer.is_visible()

            page.locator('button[aria-label="Pin sidebar"]').click()
            pinned_aside = page.locator('aside[aria-label="Workspace sidebar"]').first
            pinned_aside.wait_for(state="visible")
            unpin_btn = pinned_aside.locator('button[aria-label="Unpin sidebar"]')
            unpin_btn.wait_for(state="visible")
            settle(page, 220)
            overflow_pinned = int(page.evaluate("() => Math.round(document.documentElement.scrollWidth - window.innerWidth)"))
            steps["sidebar_pinned_inline"] = (
                pinned_aside.is_visible()
                and unpin_btn.get_attribute("aria-pressed") == "true"
                and overflow_pinned <= 0
            )
            if not steps["sidebar_pinned_inline"]:
                errors.append(f"Sidebar pin check failed (overflow={overflow_pinned}).")

            pinned_aside.locator('button[aria-label="Close sidebar"]').click()
            pinned_aside.wait_for(state="hidden")
            settle(page, 220)
            steps["sidebar_closed_cleanly"] = pinned_aside.count() == 0 or not pinned_aside.is_visible()

            # 2) FolioAiDock: expand floating bar -> collapse via button -> re-expand -> dock right -> retract -> reopen
            dock_shell = page.locator('[data-dock-shell="true"]').first
            dock_shell.wait_for(state="visible")
            expand_pill = page.locator('button[aria-label="Expand AI panel"]')
            expand_pill.click()
            collapse_pill = page.locator('button[aria-label="Collapse to floating bar"]')
            collapse_pill.wait_for(state="visible")
            settle(page, 240)
            expanded_box = dock_shell.bounding_box() or {"height": 0}
            overflow_expanded = int(page.evaluate("() => Math.round(document.documentElement.scrollWidth - window.innerWidth)"))
            collapse_pill.click()
            expand_pill.wait_for(state="visible")
            settle(page, 120)
            collapsed_box = dock_shell.bounding_box() or {"height": 999}
            collapsed_via_button = (
                dock_shell.get_attribute("data-dock-placement") == "floating"
                and dock_shell.get_attribute("data-dock-expanded") == "false"
                and dock_shell.get_attribute("data-dock-size") == "pill"
                and collapse_pill.count() == 0
                and expand_pill.is_visible()
                and float(collapsed_box["height"]) < 80
                and float(expanded_box["height"]) > 240
            )
            expand_pill.click()
            collapse_pill.wait_for(state="visible")
            settle(page, 240)
            steps["dock_floating_expanded"] = (
                dock_shell.get_attribute("data-dock-placement") == "floating"
                and dock_shell.get_attribute("data-dock-expanded") == "true"
                and collapse_pill.is_visible()
                and page.locator('button:has-text("Fetch all emails & PDFs")').first.is_visible()
                and collapsed_via_button
                and overflow_expanded <= 0
            )
            if not steps["dock_floating_expanded"]:
                errors.append(
                    f"Floating AI dock expand/collapse check failed (collapsed_via_button={collapsed_via_button}, "
                    f"expanded_h={expanded_box['height']}, collapsed_h={collapsed_box['height']}, overflow={overflow_expanded})."
                )

            dock_shell.locator('button[data-dock-placement-toggle="true"]').click()
            retract_btn = dock_shell.locator('button[data-dock-retract="true"]')
            retract_btn.wait_for(state="visible")
            settle(page, 320)
            overflow_docked = int(page.evaluate("() => Math.round(document.documentElement.scrollWidth - window.innerWidth)"))
            steps["dock_switched_to_right_panel"] = (
                dock_shell.get_attribute("data-dock-placement") == "docked"
                and dock_shell.get_attribute("data-dock-collapsed") == "false"
                and retract_btn.is_visible()
                and overflow_docked <= 0
            )
            if not steps["dock_switched_to_right_panel"]:
                errors.append(f"Docked right side panel check failed (overflow={overflow_docked}).")

            retract_btn.click()
            edge_tab = page.locator('button[data-dock-retracted-tab="true"][data-open="true"]')
            edge_tab.wait_for(state="visible")
            settle(page, 360)
            steps["dock_retracted_to_edge_tab"] = (
                dock_shell.get_attribute("data-dock-collapsed") == "true"
                and edge_tab.is_visible()
            )
            if not steps["dock_retracted_to_edge_tab"]:
                errors.append("Docked AI panel did not retract to the right edge tab.")

            edge_tab.click()
            retract_btn.wait_for(state="visible")
            settle(page, 360)
            steps["dock_reopened_from_edge_tab"] = (
                dock_shell.get_attribute("data-dock-collapsed") == "false"
                and dock_shell.locator('textarea[aria-label="Ask Folio AI"]').is_visible()
            )
            if not steps["dock_reopened_from_edge_tab"]:
                errors.append("Docked AI panel did not reopen from the right edge tab.")

            # 3) Fetch mail & PDFs -> MailAiDigestView -> Schedule all -> Undo
            click_workspace_tab(page, "Mail")
            page.locator('button[aria-label="Fetch mail and PDFs"]').click()
            digest_section = page.locator('section[aria-label="AI Mail Digest"]')
            digest_section.wait_for(state="visible")
            digest_section.locator("text=AI Mail & PDF Digest").wait_for(state="visible")
            attachments_section = digest_section.locator('section[aria-label="Extracted PDFs and attachments"]')
            attachments_section.wait_for(state="visible")
            settle(page, 280)

            filed_check = page.evaluate(
                f"""() => {{
                  const raw = window.localStorage.getItem({json.dumps(WORKSPACE_STORAGE_KEY)});
                  if (!raw) return {{ ok: false, eventCount: 0, resourceCount: 0, hasDpPdf: false }};
                  const st = JSON.parse(raw);
                  const res = st.resources || [];
                  const evs = st.events || [];
                  return {{
                    ok: true,
                    eventCount: evs.length,
                    resourceCount: res.length,
                    hasDpPdf: res.some((r) => String(r.title || "").includes("Dynamic Programming") || String(r.sourceAttachmentId || "").length > 0),
                  }};
                }}"""
            )
            steps["fetch_mail_opens_digest_with_pdfs"] = (
                digest_section.is_visible()
                and attachments_section.is_visible()
                and bool(filed_check["ok"])
                and bool(filed_check["hasDpPdf"])
            )
            notes.append(f"after_fetch={filed_check}")
            if not steps["fetch_mail_opens_digest_with_pdfs"]:
                errors.append(f"Fetch mail & PDFs digest check failed: {filed_check}")

            dismiss_toasts(page)
            events_before = int(filed_check["eventCount"])
            schedule_all_btn = digest_section.locator('section[aria-label="Detected deadlines and events"] button:has-text("Schedule all")').first
            schedule_all_btn.wait_for(state="visible")
            schedule_all_btn.click()

            page.wait_for_function(
                f"""(beforeCount) => {{
                  const raw = window.localStorage.getItem({json.dumps(WORKSPACE_STORAGE_KEY)});
                  if (!raw) return false;
                  const evs = JSON.parse(raw).events || [];
                  return evs.length > beforeCount;
                }}""",
                arg=events_before,
                timeout=5000,
            )
            settle(page, 240)
            events_after = int(
                page.evaluate(
                    f"""() => {{
                      const raw = window.localStorage.getItem({json.dumps(WORKSPACE_STORAGE_KEY)});
                      return raw ? (JSON.parse(raw).events || []).length : 0;
                    }}"""
                )
            )
            undo_btn = page.locator('[role="status"] button:has-text("Undo")').first
            undo_btn.wait_for(state="visible")
            steps["digest_schedule_all_adds_events"] = (
                events_after > events_before
                and schedule_all_btn.count() == 0
                and undo_btn.is_visible()
            )
            notes.append(f"events_before={events_before} events_after={events_after}")
            if not steps["digest_schedule_all_adds_events"]:
                errors.append(f"Schedule all check failed: before={events_before}, after={events_after}")

            undo_btn.click()
            page.wait_for_function(
                f"""(expectedCount) => {{
                  const raw = window.localStorage.getItem({json.dumps(WORKSPACE_STORAGE_KEY)});
                  if (!raw) return false;
                  const evs = JSON.parse(raw).events || [];
                  return evs.length === expectedCount;
                }}""",
                arg=events_before,
                timeout=5000,
            )
            schedule_all_btn.wait_for(state="visible")
            settle(page, 220)
            events_undone = int(
                page.evaluate(
                    f"""() => {{
                      const raw = window.localStorage.getItem({json.dumps(WORKSPACE_STORAGE_KEY)});
                      return raw ? (JSON.parse(raw).events || []).length : 0;
                    }}"""
                )
            )
            steps["digest_schedule_all_undo_restores"] = (
                events_undone == events_before and schedule_all_btn.is_visible()
            )
            if not steps["digest_schedule_all_undo_restores"]:
                errors.append(f"Undo schedule all failed: expected={events_before}, got={events_undone}")

            # 4) Verify New badge on filed PDFs has zero overlap with card preview or sibling controls + opening Digest mail clears incompatible Starred filter
            new_badge_check = page.evaluate(
                """() => {
                  const sec = document.querySelector('section[aria-label="Extracted PDFs and attachments"]');
                  if (!sec) return { count: 0, overlaps: -1 };
                  let count = 0;
                  let overlaps = 0;
                  for (const card of sec.querySelectorAll('article')) {
                    const badge = card.querySelector('[data-digest-new-badge="true"]')
                      || Array.from(card.querySelectorAll('span')).find((s) => s.textContent?.trim() === 'New');
                    if (!badge) continue;
                    count += 1;
                    const br = badge.getBoundingClientRect();
                    const cr = card.getBoundingClientRect();
                    const preview = card.querySelector('button');
                    const mailBtn = card.querySelectorAll('button')[2];
                    if (preview) {
                      const pr = preview.getBoundingClientRect();
                      if (!(br.right <= pr.left || br.left >= pr.right || br.bottom <= pr.top || br.top >= pr.bottom)) overlaps += 1;
                    }
                    if (mailBtn) {
                      const mr = mailBtn.getBoundingClientRect();
                      if (!(br.right <= mr.left || br.left >= mr.right || br.bottom <= mr.top || br.top >= mr.bottom)) overlaps += 1;
                    }
                    if (br.right > cr.right + 0.5 || br.bottom > cr.bottom + 0.5) overlaps += 1;
                  }
                  return { count, overlaps };
                }"""
            )
            new_badge_count = int(new_badge_check["count"])
            new_badge_overlaps = int(new_badge_check["overlaps"])
            digest_section.locator('button:has-text("Back to inbox")').click()
            settle(page, 180)
            page.locator('button:has-text("Starred")').click()
            settle(page, 160)
            page.locator('button[aria-label="AI Mail Digest"]').click()
            digest_section.wait_for(state="visible")
            settle(page, 180)
            digest_section.locator('button:has-text("CS 201 Lecture 11")').first.click()
            settle(page, 220)
            reader_opened = page.locator('article h1:has-text("CS 201 Lecture 11")').count() > 0
            steps["digest_new_badge_and_filter_override"] = (
                new_badge_count > 0 and new_badge_overlaps == 0 and reader_opened
            )
            if not steps["digest_new_badge_and_filter_override"]:
                errors.append(
                    f"Digest New badge (count={new_badge_count}, overlaps={new_badge_overlaps}) or filter-override open ({reader_opened}) failed."
                )

        # 5) Mobile (420x844): Toggle AI assistant hides floating bar even when placement=docked, and expanded fetch toast clears MailHeader
        with open_context(browser, 420, 844, theme="light") as (_ctx, page):
            err_log.attach(page, "ai-workspace-e2e-mobile")
            page.goto(f"{base_url}/", wait_until="networkidle")
            page.evaluate("() => localStorage.setItem('cosmo-folio.ai-dock-placement', 'docked')")
            page.reload(wait_until="networkidle")
            settle(page, 260)
            toggle_btn = page.locator('header button[aria-label="Toggle AI assistant"]')
            dock_shell = page.locator('[data-dock-shell="true"]')
            toggle_btn.click()
            settle(page, 240)
            hid_on_mobile = (
                toggle_btn.get_attribute("aria-pressed") == "false"
                and dock_shell.get_attribute("aria-hidden") == "true"
            )
            toggle_btn.click()
            settle(page, 240)
            click_workspace_tab(page, "Mail")
            page.locator('button[aria-label="Expand AI panel"]').click()
            settle(page, 220)
            page.locator('button:has-text("Fetch all emails & PDFs")').click()
            settle(page, 420)
            mobile_check = page.evaluate(
                """() => {
                  const toast = document.querySelector('[role="status"] > div')?.getBoundingClientRect();
                  const hdrBtns = Array.from(document.querySelectorAll('main button')).filter((b) => {
                    const r = b.getBoundingClientRect();
                    return r.width > 0 && r.height > 0 && r.top >= 50 && r.bottom <= 145;
                  });
                  const overlaps = toast
                    ? hdrBtns.filter((b) => {
                        const r = b.getBoundingClientRect();
                        return !(toast.right <= r.left || toast.left >= r.right || toast.bottom <= r.top || toast.top >= r.bottom);
                      }).length
                    : 0;
                  const citedNew = Array.from(document.querySelectorAll('[data-dock-shell="true"] button')).some((b) =>
                    /Dynamic Programming|Problem Set 6|Grant|LiDAR/.test(b.textContent || "")
                  );
                  const collapseBtn = document.querySelector('button[aria-label="Collapse to floating bar"]');
                  const collapseRect = collapseBtn?.getBoundingClientRect();
                  const toastHitsCollapse = Boolean(
                    toast && collapseRect && !(toast.right <= collapseRect.left || toast.left >= collapseRect.right || toast.bottom <= collapseRect.top || toast.top >= collapseRect.bottom)
                  );
                  return { hasToast: Boolean(toast), overlaps, citedNew, toastHitsCollapse };
                }"""
            )
            page.locator('button[aria-label="Collapse to floating bar"]').click()
            settle(page, 120)
            mobile_collapsed = dock_shell.get_attribute("data-dock-expanded") == "false"
            steps["mobile_toggle_docked_and_toast_clear"] = (
                hid_on_mobile
                and bool(mobile_check["hasToast"])
                and int(mobile_check["overlaps"]) == 0
                and not bool(mobile_check["toastHitsCollapse"])
                and mobile_collapsed
                and bool(mobile_check["citedNew"])
            )
            notes.append(f"mobile_check={mobile_check} mobile_collapsed={mobile_collapsed}")
            if not steps["mobile_toggle_docked_and_toast_clear"]:
                errors.append(f"Mobile dock toggle/toast/citation check failed: hid={hid_on_mobile}, {mobile_check}")
    except Exception as exc:  # noqa: BLE001
        errors.append(f"AI workspace E2E exception: {exc}")

    return {
        "steps": steps,
        "notes": notes,
        "errors": errors,
        "passed": len(errors) == 0 and len(steps) == 12 and all(steps.values()),
    }


def run_reduced_motion(browser: Browser, base_url: str) -> dict[str, Any]:
    rm_log = NetworkAndErrorLog()
    overflows: dict[str, int] = {}
    with open_context(browser, 1440, 900, theme="light", reduced_motion=True) as (_ctx, page):
        rm_log.attach(page, "reduced-motion")
        page.goto(f"{base_url}/", wait_until="networkidle")
        settle(page, 320)

        for tab_id, tab_label in TABS:
            if tab_id != "resources":
                click_workspace_tab(page, tab_label)
            overflows[tab_id] = int(
                page.evaluate("() => Math.round(document.documentElement.scrollWidth - window.innerWidth)")
            )

        page.locator('header button[aria-label="Search (⌘K)"]').click()
        palette = page.get_by_role("dialog", name="Command palette")
        palette.wait_for(state="visible")
        settle(page, 220)
        overflows["palette"] = int(
            page.evaluate("() => Math.round(document.documentElement.scrollWidth - window.innerWidth)")
        )
        page.keyboard.press("Escape")
        palette.wait_for(state="hidden")

    max_overflow = max(overflows.values()) if overflows else 0
    return {
        "overflow_by_view": overflows,
        "max_overflow_px": max_overflow,
        "console_errors": rm_log.console_errors,
        "page_errors": rm_log.page_errors,
        "failed_requests": rm_log.failed_requests,
        "passed": (
            max_overflow <= 0
            and len(rm_log.console_errors) == 0
            and len(rm_log.page_errors) == 0
            and len(rm_log.failed_requests) == 0
        ),
    }


def reset_out_dir() -> None:
    if OUT.exists():
        shutil.rmtree(OUT)
    OUT.mkdir(parents=True, exist_ok=True)


def main() -> int:
    only_dynamic = "--only-dynamic" in sys.argv[1:]
    report_path = OUT / "report.json"
    if not only_dynamic:
        reset_out_dir()
    err_log = NetworkAndErrorLog()
    t0 = time.perf_counter()

    existing_report: dict[str, Any] = {}
    if only_dynamic and report_path.is_file():
        existing_report = json.loads(report_path.read_text(encoding="utf-8"))

    with VitePreviewServer() as server:
        with launch_browser() as browser:
            if only_dynamic and existing_report.get("matrix"):
                matrix_data = {
                    "matrix": existing_report["matrix"],
                    "blue_focus_issues": existing_report.get("structural_summary", {}).get("blue_focus_issues", []),
                    "screenshots": existing_report.get("screenshots", []),
                }
            else:
                matrix_data = run_matrix(browser, server.base_url, err_log)
            motion_data = run_month_cls_and_motion(browser, server.base_url, err_log)
            e2e_data = run_e2e_persistence(browser, server.base_url, err_log)
            overflow_e2e_data = run_overflow_menu_e2e(browser, server.base_url, err_log)
            wave12f_e2e_data = run_wave12f_e2e(browser, server.base_url, err_log)
            ai_workspace_e2e_data = run_ai_workspace_e2e(browser, server.base_url, err_log)
            reduced_data = run_reduced_motion(browser, server.base_url)

    matrix = matrix_data["matrix"]
    max_overflow = max((int(m["overflowPx"]) for m in matrix), default=0)
    total_native_selects = sum(int(m["nativeSelectCount"]) for m in matrix)
    total_native_dates = sum(int(m["nativeDateInputCount"]) for m in matrix)
    total_occlusion = sum(len(m["occlusionIssues"]) for m in matrix)

    under24_controls_all = [
        {"viewport": m["viewport"], "theme": m["theme"], "tab": m["tab"], **item}
        for m in matrix
        for item in m["under24Controls"]
    ]
    under24_cells_all = [
        {"viewport": m["viewport"], "theme": m["theme"], "tab": m["tab"], **item}
        for m in matrix
        for item in m["under24All"]
        if item.get("inCalendarCell")
    ]

    gates: dict[str, bool] = {
        "console_errors_zero": len(err_log.console_errors) == 0,
        "console_warnings_zero": len(err_log.console_warnings) == 0,
        "page_errors_zero": len(err_log.page_errors) == 0,
        "failed_requests_zero": len(err_log.failed_requests) == 0,
        "overflow_zero": max_overflow <= 0,
        "native_select_zero": total_native_selects == 0,
        "native_date_input_zero": total_native_dates == 0,
        "min_target_controls_24px": len(under24_controls_all) == 0,
        "blue_focus_zero": len(matrix_data["blue_focus_issues"]) == 0,
        "floating_occlusion_zero": total_occlusion == 0,
        "month_height_delta_zero": motion_data["month_height_invariance"]["month_height_delta_px"] == 0,
        "month_nav_three_distinct": motion_data["month_height_invariance"]["distinct_title_count"] >= 3,
        "cls_within_limit": motion_data["cls"]["total"] <= CLS_LIMIT and motion_data["cls"]["observer_error"] is None,
        "long_tasks_over_50ms_zero": motion_data["frame_timing"]["total_long_tasks_over_50ms"] == 0,
        "exit_animations_smooth": all(item["passed"] for item in motion_data["exit_animations"]),
        "e2e_persistence": bool(e2e_data["passed"]),
        "overflow_menu_e2e": bool(overflow_e2e_data["passed"]),
        "wave12f_e2e": bool(wave12f_e2e_data["passed"]),
        "ai_workspace_e2e": bool(ai_workspace_e2e_data["passed"]),
        "reduced_motion_pass": bool(reduced_data["passed"]),
    }
    all_passed = all(gates.values())

    actual_screenshots = sorted(p.name for p in OUT.glob("*.png"))
    report: dict[str, Any] = {
        "passed": all_passed,
        "elapsed_s": round(time.perf_counter() - t0, 2),
        "gates": gates,
        "errors": {
            "console_errors": err_log.console_errors,
            "console_warnings": err_log.console_warnings,
            "console_warnings_count": len(err_log.console_warnings),
            "page_errors": err_log.page_errors,
            "failed_requests": err_log.failed_requests,
        },
        "structural_summary": {
            "max_overflow_px": max_overflow,
            "native_select_count": total_native_selects,
            "native_date_input_count": total_native_dates,
            "blue_focus_issues": matrix_data["blue_focus_issues"],
            "floating_occlusion_count": total_occlusion,
            "under_24px_controls_count": len(under24_controls_all),
            "under_24px_controls": under24_controls_all,
            "under_24px_calendar_cells_count": len(under24_cells_all),
            "under_24px_calendar_cells_sample": under24_cells_all[:20],
        },
        "matrix": matrix,
        "screenshots_count": len(actual_screenshots),
        "screenshots": actual_screenshots,
        **motion_data,
        "e2e": e2e_data,
        "overflow_menu_e2e": overflow_e2e_data,
        "wave12f_e2e": wave12f_e2e_data,
        "ai_workspace_e2e": ai_workspace_e2e_data,
        "reduced_motion": reduced_data,
    }

    report_path = OUT / "report.json"
    report_path.write_text(json.dumps(report, indent=2), encoding="utf-8")

    summary = {
        "passed": all_passed,
        "only_dynamic": only_dynamic,
        "elapsed_s": report["elapsed_s"],
        "host_loadavg": motion_data["frame_timing"]["host_loadavg"],
        "screenshots": len(actual_screenshots),
        "failed_gates": [k for k, v in gates.items() if not v],
        "max_overflow_px": max_overflow,
        "shell_delta_px": motion_data["month_height_invariance"]["shell_delta_px"],
        "grid_delta_px": motion_data["month_height_invariance"]["grid_delta_px"],
        "month_height_delta_px": motion_data["month_height_invariance"]["month_height_delta_px"],
        "month_distinct_titles": motion_data["month_height_invariance"]["distinct_titles"],
        "cls_total": motion_data["cls"]["total"],
        "long_tasks_over_50ms": motion_data["frame_timing"]["total_long_tasks_over_50ms"],
        "cold_load_long_tasks_over_50ms": motion_data["frame_timing"]["cold_load_long_tasks_over_50ms"],
        "js_dispatch_ms": {
            k: v.get("js_dispatch_ms")
            for k, v in motion_data["frame_timing"]["interactions"].items()
        },
        "exit_animations": [
            {
                "name": e["name"],
                "samples": e.get("samples_count"),
                "opacity": e["mid_opacity"],
                "transform": e["mid_transform"],
                "passed": e["passed"],
            }
            for e in motion_data["exit_animations"]
        ],
        "under_24px_controls_count": len(under24_controls_all),
        "under_24px_calendar_cells_count": len(under24_cells_all),
        "console_errors": len(err_log.console_errors),
        "console_warnings": len(err_log.console_warnings),
        "page_errors": len(err_log.page_errors),
        "failed_requests": len(err_log.failed_requests),
        "overflow_menu_e2e": bool(overflow_e2e_data["passed"]),
        "wave12f_e2e": bool(wave12f_e2e_data["passed"]),
        "ai_workspace_e2e": bool(ai_workspace_e2e_data["passed"]),
        "report": str(report_path.relative_to(ROOT)),
    }
    print(json.dumps(summary, indent=2))
    return 0 if all_passed else 1


if __name__ == "__main__":
    sys.exit(main())
