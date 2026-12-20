import { useSyncExternalStore } from "react";

const OVERLAY_SELECTOR = '[data-modal-overlay="true"], [data-floating-overlay="true"]';

let modalOverlayCount = 0;
const modalListeners = new Set<() => void>();

function emitModalChange(): void {
  for (const listener of modalListeners) listener();
}

export function acquireModalOverlay(): () => void {
  modalOverlayCount += 1;
  emitModalChange();
  let released = false;
  return () => {
    if (released) return;
    released = true;
    modalOverlayCount = Math.max(0, modalOverlayCount - 1);
    emitModalChange();
  };
}

function subscribeModalOverlay(listener: () => void): () => void {
  modalListeners.add(listener);
  return () => {
    modalListeners.delete(listener);
  };
}

function getModalOverlaySnapshot(): boolean {
  return modalOverlayCount > 0;
}

export function useHasModalOverlay(): boolean {
  return useSyncExternalStore(subscribeModalOverlay, getModalOverlaySnapshot, () => false);
}

export function hasFloatingOverlay(): boolean {
  return typeof document !== "undefined" && Boolean(document.querySelector(OVERLAY_SELECTOR));
}
