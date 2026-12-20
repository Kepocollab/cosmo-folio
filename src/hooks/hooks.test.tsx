// @vitest-environment happy-dom
import { act, type ReactElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useMediaQuery } from "./useMediaQuery";
import { THEME_STORAGE_KEY, useTheme } from "./useTheme";
import { useToast } from "./useToast";

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean | undefined;
}

type ToastApi = ReturnType<typeof useToast>;
type ThemeApi = ReturnType<typeof useTheme>;

let container: HTMLDivElement;
let root: Root;
let origMatchMedia: typeof window.matchMedia | undefined;
function renderHook<T>(useFn: () => T): { current: () => T } {
  let latest: T;
  function Probe(): ReactElement | null {
    latest = useFn();
    return null;
  }
  act(() => root.render(<Probe />));
  return { current: () => latest };
}

function makeMediaQueryList(query: string, matches: boolean): MediaQueryList {
  return {
    matches, media: query, onchange: null,
    addListener: () => {}, removeListener: () => {},
    addEventListener: () => {}, removeEventListener: () => {},
    dispatchEvent: () => false,
  };
}

function createMemoryStorage(): Storage {
  const store = new Map<string, string>();
  return {
    get length() { return store.size; },
    clear: () => store.clear(),
    getItem: (key: string) => store.get(key) ?? null,
    key: (index: number) => Array.from(store.keys())[index] ?? null,
    removeItem: (key: string) => { store.delete(key); },
    setItem: (key: string, value: string) => { store.set(key, String(value)); },
  };
}

beforeEach(() => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  if (!window.localStorage || typeof window.localStorage.clear !== "function") {
    const mem = createMemoryStorage();
    Object.defineProperty(window, "localStorage", { value: mem, configurable: true });
    Object.defineProperty(globalThis, "localStorage", { value: mem, configurable: true });
  }
  window.localStorage.clear();
  document.documentElement.removeAttribute("data-theme");
  document.head.querySelectorAll('meta[name="theme-color"]').forEach((el) => el.remove());
  const meta = document.createElement("meta");
  meta.setAttribute("name", "theme-color");
  meta.setAttribute("content", "#f5f5f7");
  document.head.appendChild(meta);
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  origMatchMedia = window.matchMedia;
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.useRealTimers();
  if (origMatchMedia) window.matchMedia = origMatchMedia;
  vi.restoreAllMocks();
});

describe("hooks", () => {
  it("useToast uses 4500ms default, 6500ms with action, and supports pause/resume", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-20T12:00:00Z"));
    const hook = renderHook<ToastApi>(useToast);

    act(() => hook.current().showToast("Saved"));
    expect(hook.current().toast?.message).toBe("Saved");
    act(() => vi.advanceTimersByTime(4499));
    expect(hook.current().toast).not.toBeNull();
    act(() => vi.advanceTimersByTime(1));
    expect(hook.current().toast).toBeNull();

    act(() => hook.current().showToast("Deleted", { tone: "neutral", action: { label: "Undo", onClick: vi.fn<() => void>() } }));
    act(() => vi.advanceTimersByTime(4600));
    expect(hook.current().toast?.action?.label).toBe("Undo");
    act(() => vi.advanceTimersByTime(1899));
    expect(hook.current().toast).not.toBeNull();
    act(() => vi.advanceTimersByTime(1));
    expect(hook.current().toast).toBeNull();

    act(() => hook.current().showToast("Hold me"));
    act(() => vi.advanceTimersByTime(3000));
    act(() => hook.current().pauseToast());
    act(() => vi.advanceTimersByTime(10000));
    expect(hook.current().toast?.message).toBe("Hold me");
    act(() => hook.current().resumeToast());
    act(() => vi.advanceTimersByTime(1499));
    expect(hook.current().toast).not.toBeNull();
    act(() => vi.advanceTimersByTime(1));
    expect(hook.current().toast).toBeNull();

    act(() => hook.current().showToast("Almost gone"));
    act(() => vi.advanceTimersByTime(4400));
    act(() => hook.current().pauseToast());
    act(() => hook.current().resumeToast());
    act(() => vi.advanceTimersByTime(799));
    expect(hook.current().toast).not.toBeNull();
    act(() => vi.advanceTimersByTime(1));
    expect(hook.current().toast).toBeNull();
  });

  it("useTheme toggles data-theme, meta theme-color, localStorage, and reacts to storage events", () => {
    window.matchMedia = (query: string) => makeMediaQueryList(query, false);
    const hook = renderHook<ThemeApi>(useTheme);
    const meta = document.querySelector('meta[name="theme-color"]')!;

    expect(hook.current().theme).toBe("light");
    expect(document.documentElement.getAttribute("data-theme")).toBe("light");

    act(() => hook.current().toggleTheme());
    expect(hook.current().theme).toBe("dark");
    expect(document.documentElement.getAttribute("data-theme")).toBe("dark");
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe("dark");
    expect(meta.getAttribute("content")).toBe("#000000");

    act(() => hook.current().toggleTheme());
    expect(hook.current().theme).toBe("light");
    expect(document.documentElement.getAttribute("data-theme")).toBe("light");
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe("light");
    expect(meta.getAttribute("content")).toBe("#f5f5f7");

    act(() => {
      window.dispatchEvent(new StorageEvent("storage", { key: THEME_STORAGE_KEY, newValue: "dark" }));
    });
    expect(hook.current().theme).toBe("dark");
    expect(document.documentElement.getAttribute("data-theme")).toBe("dark");
  });

  it("useMediaQuery reads initial match state and updates on change events", () => {
    let currentMatches = false;
    const listeners = new Set<(event: MediaQueryListEvent) => void>();
    window.matchMedia = (query: string): MediaQueryList => ({
      ...makeMediaQueryList(query, currentMatches),
      get matches() { return currentMatches; },
      addEventListener: (_t: string, fn: EventListenerOrEventListenerObject) => {
        if (typeof fn === "function") listeners.add(fn as (event: MediaQueryListEvent) => void);
      },
      removeEventListener: (_t: string, fn: EventListenerOrEventListenerObject) => {
        if (typeof fn === "function") listeners.delete(fn as (event: MediaQueryListEvent) => void);
      },
    });
    const emitChange = (next: boolean) => {
      currentMatches = next;
      const evt = { matches: next, media: "(max-width: 767px)" } as MediaQueryListEvent;
      act(() => { for (const fn of listeners) fn(evt); });
    };

    const hook = renderHook<boolean>(() => useMediaQuery("(max-width: 767px)"));
    expect(hook.current()).toBe(false);
    expect(listeners.size).toBe(1);
    emitChange(true);
    expect(hook.current()).toBe(true);
    emitChange(false);
    expect(hook.current()).toBe(false);
    act(() => root.render(null));
    expect(listeners.size).toBe(0);
  });
});
