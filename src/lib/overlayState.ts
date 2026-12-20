const OVERLAY_SELECTOR = '[data-modal-overlay="true"], [data-floating-overlay="true"]';

export function hasFloatingOverlay(): boolean {
  return typeof document !== "undefined" && Boolean(document.querySelector(OVERLAY_SELECTOR));
}
