import { Component } from "react";
import type { ErrorInfo, ReactNode } from "react";
import { AlertTriangle, Download, RefreshCw, RotateCcw, Trash2 } from "lucide-react";

const WORKSPACE_STORAGE_KEY = "cosmo-folio.workspace.v1";

export interface ErrorBoundaryProps {
  children: ReactNode;
  resetKey?: string;
  variant?: "panel" | "app";
  fallbackTitle?: string;
}

interface ErrorBoundaryState {
  hasError: boolean;
}

/**
 * Editorial error boundary providing calm recovery without technical jargon.
 * Automatically resets when `resetKey` changes.
 */
export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error("[Folio ErrorBoundary]", error, info.componentStack);
  }

  componentDidUpdate(prevProps: ErrorBoundaryProps) {
    if (this.state.hasError && prevProps.resetKey !== this.props.resetKey) {
      this.setState({ hasError: false });
    }
  }

  private handleReset = () => {
    this.setState({ hasError: false });
  };

  private handleReload = () => {
    window.location.reload();
  };

  private handleExportBackup = () => {
    try {
      const raw = window.localStorage.getItem(WORKSPACE_STORAGE_KEY) ?? "{}";
      const blob = new Blob([raw], { type: "application/json;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "folio-raw-backup.json";
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (err) {
      console.error("[Folio ErrorBoundary] backup export failed", err);
    }
  };

  private handleResetDemoData = () => {
    try {
      window.localStorage.removeItem(WORKSPACE_STORAGE_KEY);
    } catch (err) {
      console.error("[Folio ErrorBoundary] localStorage reset failed", err);
    }
    window.location.reload();
  };

  render() {
    if (!this.state.hasError) return this.props.children;
    const variant = this.props.variant ?? "app";
    const isApp = variant === "app";

    return (
      <div
        role="alert"
        className={`flex w-full items-center justify-center bg-[var(--bg)] px-6 py-10 text-[var(--fg)] ${
          isApp ? "min-h-screen" : "h-full min-h-[260px]"
        }`}
      >
        <div className="w-full max-w-md space-y-5 rounded-2xl border border-[var(--line)] bg-[var(--surface)] p-6 shadow-[var(--shadow-card)]">
          <div className="flex items-start gap-3.5">
            <span
              aria-hidden="true"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--warn-tint)] text-[var(--warn)]"
            >
              <AlertTriangle className="h-4 w-4" strokeWidth={1.8} />
            </span>
            <div className="min-w-0">
              <h2 className="font-display text-[17px] font-semibold tracking-[-0.015em] text-[var(--fg)]">
                {this.props.fallbackTitle ??
                  (isApp ? "Something interrupted this view" : "Couldn’t display this section")}
              </h2>
              <p className="mt-1 text-[13.5px] leading-relaxed text-[var(--muted)]">
                Your local notes, events, and mail are still safe.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2">
            {isApp && (
              <>
                <button
                  type="button"
                  onClick={this.handleExportBackup}
                  className="js-btn-subtle inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-3.5 py-2 text-[13px] font-medium"
                >
                  <Download className="h-3.5 w-3.5" aria-hidden="true" />
                  Export raw backup
                </button>
                <button
                  type="button"
                  onClick={this.handleResetDemoData}
                  className="js-btn-subtle inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-3.5 py-2 text-[13px] font-medium text-[var(--danger)]"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  Reset demo data
                </button>
                <button
                  type="button"
                  onClick={this.handleReload}
                  className="js-btn-subtle inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-3.5 py-2 text-[13px] font-medium"
                >
                  <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                  Reload page
                </button>
              </>
            )}
            <button
              type="button"
              onClick={this.handleReset}
              className="js-btn-primary inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-3.5 py-2 text-[13px] font-medium"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              Try again
            </button>
          </div>
        </div>
      </div>
    );
  }
}

export default ErrorBoundary;
