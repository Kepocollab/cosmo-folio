import { useCallback, useEffect, useRef, useState } from "react";
import type { ToastItem } from "../types";

const TOAST_AUTO_DISMISS_MS = 4500;
const TOAST_ACTION_DISMISS_MS = 6500;
const MIN_RESUME_MS = 800;

export function useToast() {
  const [toast, setToast] = useState<ToastItem | null>(null);
  const timerRef = useRef<number | null>(null);
  const seqRef = useRef(0);
  const startedAtRef = useRef(0);
  const remainingMsRef = useRef(TOAST_AUTO_DISMISS_MS);
  const pausedRef = useRef(false);
  const activeRef = useRef(false);

  const clearTimer = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const scheduleDismiss = useCallback(
    (delayMs: number) => {
      clearTimer();
      startedAtRef.current = Date.now();
      remainingMsRef.current = delayMs;
      timerRef.current = window.setTimeout(() => {
        timerRef.current = null;
        activeRef.current = false;
        pausedRef.current = false;
        setToast(null);
      }, delayMs);
    },
    [clearTimer],
  );

  const dismissToast = useCallback(() => {
    clearTimer();
    activeRef.current = false;
    pausedRef.current = false;
    setToast(null);
  }, [clearTimer]);

  const showToast = useCallback(
    (message: string, options?: Pick<ToastItem, "tone" | "action">) => {
      seqRef.current += 1;
      activeRef.current = true;
      pausedRef.current = false;
      setToast({
        id: `toast-${seqRef.current}`,
        message,
        tone: options?.tone ?? "neutral",
        action: options?.action,
      });
      scheduleDismiss(options?.action ? TOAST_ACTION_DISMISS_MS : TOAST_AUTO_DISMISS_MS);
    },
    [scheduleDismiss],
  );

  const pauseToast = useCallback(() => {
    if (!activeRef.current || pausedRef.current) return;
    pausedRef.current = true;
    const elapsed = Date.now() - startedAtRef.current;
    remainingMsRef.current = Math.max(MIN_RESUME_MS, remainingMsRef.current - elapsed);
    clearTimer();
  }, [clearTimer]);

  const resumeToast = useCallback(() => {
    if (!activeRef.current || !pausedRef.current) return;
    pausedRef.current = false;
    scheduleDismiss(remainingMsRef.current);
  }, [scheduleDismiss]);

  useEffect(() => clearTimer, [clearTimer]);

  return { toast, showToast, dismissToast, pauseToast, resumeToast };
}
