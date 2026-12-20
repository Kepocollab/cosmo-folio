// @vitest-environment happy-dom
import { act, type ReactElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { sanitizeSvgForDownload } from "../../lib/themedSvg";
import { AppSelect } from "./AppSelect";
import { DatePickerPopover } from "./DatePickerPopover";
import { ErrorBoundary } from "./ErrorBoundary";
import { ModalShell, isElementVisible } from "./ModalShell";

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean | undefined;
}

const SEARCHABLE_OPTIONS = [
  { value: "cs201", label: "CS 201 Algorithms" },
  { value: "math210", label: "MATH 210 Linear Algebra" },
  { value: "psyc105", label: "PSYC 105 Cognitive Psych" },
];

const MOCK_RECT = {
  x: 16, y: 16, left: 16, top: 16, right: 216, bottom: 52, width: 200, height: 36,
  toJSON: () => ({}),
} as DOMRect;

let container: HTMLDivElement;
let root: Root;
let origGetClientRects: (() => DOMRectList) | undefined;
let origMatchMedia: typeof window.matchMedia | undefined;
let origAnimate: typeof HTMLElement.prototype.animate | undefined;

function mount(element: ReactElement): void {
  act(() => { root.render(element); });
}
async function flushFrames(): Promise<void> {
  await act(async () => {
    await new Promise<void>((resolve) => window.requestAnimationFrame(() => window.requestAnimationFrame(() => resolve())));
  });
}
async function waitFor(predicate: () => boolean, timeoutMs = 500): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  while (!predicate()) {
    if (Date.now() >= deadline) throw new Error("Timed out waiting for condition");
    await act(async () => { await new Promise<void>((resolve) => window.setTimeout(resolve, 10)); });
  }
}

function keyDown(target: EventTarget, key: string, shiftKey = false): KeyboardEvent {
  const evt = new KeyboardEvent("keydown", { key, shiftKey, bubbles: true, cancelable: true });
  act(() => {
    target.dispatchEvent(evt);
  });
  return evt;
}

function ThrowingChild(): ReactElement {
  throw new Error("Simulated render interruption");
}

beforeEach(() => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);

  origGetClientRects = HTMLElement.prototype.getClientRects;
  HTMLElement.prototype.getClientRects = function mockGetClientRects(this: HTMLElement): DOMRectList {
    if (this.hidden || this.style.display === "none" || this.style.visibility === "hidden") {
      return [] as unknown as DOMRectList;
    }
    return [MOCK_RECT] as unknown as DOMRectList;
  };

  origMatchMedia = window.matchMedia;
  window.matchMedia = (query: string): MediaQueryList => ({
    matches: query.includes("prefers-reduced-motion"),
    media: query,
    onchange: null,
    addListener: () => {},
    removeListener: () => {},
    addEventListener: () => {},
    removeEventListener: () => {},
    dispatchEvent: () => false,
  });

  origAnimate = HTMLElement.prototype.animate;
  HTMLElement.prototype.animate = function mockAnimate(): Animation {
    return {
      finished: Promise.resolve(),
      playState: "finished",
      cancel: () => {},
      finish: () => {},
      pause: () => {},
      play: () => {},
      reverse: () => {},
      addEventListener: () => {},
      removeEventListener: () => {},
      dispatchEvent: () => false,
    } as unknown as Animation;
  };
});

afterEach(() => {
  act(() => {
    root.unmount();
  });
  container.remove();
  if (origGetClientRects) HTMLElement.prototype.getClientRects = origGetClientRects;
  if (origMatchMedia) window.matchMedia = origMatchMedia;
  if (origAnimate) HTMLElement.prototype.animate = origAnimate;
  vi.restoreAllMocks();
});

describe("shared accessibility & sanitization", () => {
  it("AppSelect searchable mode puts combobox and aria-activedescendant on focused input, selects via arrows+Enter, and closes on Tab", async () => {
    const onChange = vi.fn<(val: string) => void>();
    mount(
      <div>
        <AppSelect value="cs201" options={SEARCHABLE_OPTIONS} onChange={onChange} ariaLabel="Course" searchable />
        <button type="button">After select</button>
      </div>,
    );
    const trigger = container.querySelector<HTMLButtonElement>('button[aria-label="Course"]')!;
    const afterBtn = Array.from(container.querySelectorAll("button")).find((b) => b.textContent === "After select")!;
    expect(trigger.getAttribute("role")).toBeNull();

    act(() => trigger.click());
    await flushFrames();

    const searchInput = document.body.querySelector<HTMLInputElement>('input[type="search"]')!;
    expect(document.activeElement).toBe(searchInput);
    expect(searchInput.getAttribute("role")).toBe("combobox");
    expect(searchInput.getAttribute("aria-label")).toBe("Course");
    expect(searchInput.getAttribute("aria-expanded")).toBe("true");
    const firstActiveId = searchInput.getAttribute("aria-activedescendant");
    expect(firstActiveId).toBeTruthy();
    expect(document.getElementById(firstActiveId ?? "")?.textContent).toContain("CS 201");

    keyDown(searchInput, "ArrowDown");
    const secondActiveId = searchInput.getAttribute("aria-activedescendant");
    expect(secondActiveId).not.toBe(firstActiveId);
    expect(document.getElementById(secondActiveId ?? "")?.textContent).toContain("MATH 210");

    keyDown(searchInput, "Enter");
    expect(onChange).toHaveBeenCalledWith("math210");
    expect(trigger.getAttribute("aria-expanded")).toBe("false");
    await waitFor(() => document.body.querySelector('[data-select-popover="true"]') === null);

    act(() => trigger.click());
    await flushFrames();
    const reopenedInput = document.body.querySelector<HTMLInputElement>('input[type="search"]')!;
    expect(trigger.getAttribute("aria-expanded")).toBe("true");
    keyDown(reopenedInput, "Tab");
    expect(trigger.getAttribute("aria-expanded")).toBe("false");
    expect(document.activeElement).toBe(afterBtn);
  });

  it("AppSelect searchable mode gives ariaLabelledBy precedence over searchPlaceholder fallback", async () => {
    mount(
      <div>
        <span id="course-lbl">Course</span>
        <AppSelect value="cs201" options={SEARCHABLE_OPTIONS} onChange={vi.fn()} ariaLabelledBy="course-lbl" searchable />
      </div>,
    );
    const trigger = container.querySelector<HTMLButtonElement>('button[aria-labelledby="course-lbl"]')!;
    act(() => trigger.click());
    await flushFrames();
    const searchInput = document.body.querySelector<HTMLInputElement>('input[type="search"]')!;
    const listbox = document.body.querySelector<HTMLElement>('[role="listbox"]')!;
    expect(searchInput.getAttribute("aria-labelledby")).toBe("course-lbl");
    expect(searchInput.getAttribute("aria-label")).toBeNull();
    expect(listbox.getAttribute("aria-labelledby")).toBe("course-lbl");
  });

  it("DatePickerPopover renders a 42-cell grid without native date input and closes on Escape, Tab, and outside focusin", async () => {
    const onChange = vi.fn<(iso: string) => void>();
    mount(
      <div>
        <DatePickerPopover value="2026-12-20" onChange={onChange} ariaLabel="Start date" />
        <button type="button">After date</button>
      </div>,
    );

    expect(document.querySelector('input[type="date"]')).toBeNull();
    const trigger = container.querySelector<HTMLButtonElement>('button[aria-label="Start date"]')!;
    const afterBtn = Array.from(container.querySelectorAll("button")).find((b) => b.textContent === "After date")!;
    act(() => trigger.click());
    await flushFrames();

    expect(document.querySelector('input[type="date"]')).toBeNull();
    const dialog = document.body.querySelector('[role="dialog"][aria-label="Start date"]')!;
    expect(dialog).not.toBeNull();
    expect(dialog.querySelectorAll('[role="grid"] button[role="gridcell"]')).toHaveLength(42);

    keyDown(window, "Escape");
    expect(trigger.getAttribute("aria-expanded")).toBe("false");
    await waitFor(() => document.body.querySelector('[role="dialog"][aria-label="Start date"]') === null);
    expect(document.body.querySelector('[role="dialog"][aria-label="Start date"]')).toBeNull();

    act(() => trigger.click());
    await flushFrames();
    const tabDialog = document.body.querySelector('[role="dialog"][aria-label="Start date"]')!;
    const todayBtn = Array.from(tabDialog.querySelectorAll("button")).find((b) => b.textContent?.trim() === "Today")!;
    act(() => todayBtn.focus());
    keyDown(todayBtn, "Tab");
    expect(trigger.getAttribute("aria-expanded")).toBe("false");
    expect(document.activeElement).toBe(afterBtn);
    await waitFor(() => document.body.querySelector('[role="dialog"][aria-label="Start date"]') === null);

    act(() => trigger.click());
    await flushFrames();
    expect(trigger.getAttribute("aria-expanded")).toBe("true");
    act(() => {
      afterBtn.focus();
      afterBtn.dispatchEvent(new FocusEvent("focusin", { bubbles: true }));
    });
    expect(trigger.getAttribute("aria-expanded")).toBe("false");
    await waitFor(() => document.body.querySelector('[role="dialog"][aria-label="Start date"]') === null);
    expect(document.body.querySelector('[role="dialog"][aria-label="Start date"]')).toBeNull();
  });

  it("ModalShell handles fixed visibility, traps Tab/Shift+Tab inside the dialog, and calls onClose on Escape", async () => {
    const fixedEl = document.createElement("div");
    fixedEl.style.position = "fixed";
    document.body.appendChild(fixedEl);
    expect(fixedEl.offsetParent ?? null).toBeNull();
    expect(isElementVisible(fixedEl)).toBe(true);
    fixedEl.style.visibility = "hidden";
    expect(isElementVisible(fixedEl)).toBe(false);
    fixedEl.remove();

    const onClose = vi.fn<() => void>();
    mount(
      <div>
        <button type="button">Outside</button>
        <ModalShell open title="Modal Check" onClose={onClose}>
          <button type="button">First</button>
          <button type="button">Second</button>
        </ModalShell>
      </div>,
    );
    await flushFrames();

    const dialog = document.body.querySelector<HTMLElement>('[role="dialog"][aria-modal="true"]')!;
    const closeBtn = dialog.querySelector<HTMLButtonElement>('button[aria-label="Close dialog"]')!;
    const secondBtn = Array.from(dialog.querySelectorAll("button")).find((b) => b.textContent === "Second")!;

    closeBtn.focus();
    keyDown(window, "Tab", true);
    expect(document.activeElement).toBe(secondBtn);

    keyDown(window, "Tab", false);
    expect(document.activeElement).toBe(closeBtn);

    keyDown(window, "Escape");
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("ErrorBoundary app variant shows Export raw backup and Reset demo data recovery actions", () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    mount(
      <ErrorBoundary variant="app">
        <ThrowingChild />
      </ErrorBoundary>,
    );
    const alert = container.querySelector('[role="alert"]')!;
    expect(alert).not.toBeNull();
    const labels = Array.from(alert.querySelectorAll("button")).map((b) => b.textContent?.trim());
    expect(labels).toContain("Export raw backup");
    expect(labels).toContain("Reset demo data");
  });

  it("sanitizeSvgForDownload strips active elements, event handlers, and entity-encoded javascript URLs via DOMParser", () => {
    expect(typeof DOMParser).toBe("function");
    const dirtySvg = [
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" onload="alert(1)">',
      "<script>alert(1)</script>",
      "<style>.bad{fill:url(https://evil.example/x)}</style>",
      '<foreignObject width="10" height="10"><div onclick="alert(2)">x</div></foreignObject>',
      '<animate attributeName="href" values="&#x6a;avascript:alert(3)"/>',
      '<set attributeName="onmouseover" to="alert(4)"/>',
      '<use href="https://evil.example/sprite.svg#a"/>',
      '<defs><linearGradient id="ok-grad"><stop offset="0%" stop-color="#0066cc"/></linearGradient></defs>',
      '<rect width="10" height="10" fill="url(#ok-grad)" stroke="url(&#x6a;avascript:alert(5))" href="&#x6a;avascript:alert(6)"/>',
      '<text x="2" y="10">Safe</text>',
      "</svg>",
    ].join("");

    const clean = sanitizeSvgForDownload(dirtySvg);
    expect(clean).not.toMatch(/<script|<foreignObject|<style|<animate|<set|<use/i);
    expect(clean).not.toMatch(/\bon(?:load|click|mouseover)\s*=/i);
    expect(clean).not.toMatch(/javascript:/i);
    expect(clean).not.toContain("evil.example");
    expect(clean).toContain('fill="url(#ok-grad)"');
    expect(clean).not.toContain("stroke=");
    expect(clean).not.toContain("href=");
    expect(clean).toContain("Safe");
  });
});
