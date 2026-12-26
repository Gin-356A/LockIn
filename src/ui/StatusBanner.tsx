import { AlertCircle, CheckCircle2, Download, ShieldAlert, Sparkles, X } from "lucide-react";
import { useWorkspace } from "../store/WorkspaceContext";

export function StatusBanner() {
  const {
    errorMessage,
    clearError,
    statusMessage,
    clearStatus,
    nudge,
    dismissNudge,
    startFiveMinuteFocus,
    guardWarning,
    dismissGuardWarning,
    snoozeBlockedApps,
    updateAvailable,
    dismissUpdateBanner,
    setActiveTab,
  } = useWorkspace();

  if (
    !errorMessage &&
    !statusMessage &&
    !nudge &&
    !guardWarning &&
    !updateAvailable
  ) {
    return null;
  }

  return (
    <div className="shrink-0 space-y-0 border-b border-line bg-sidebar">
      {errorMessage && (
        <div
          role="alert"
          className="flex items-center justify-between gap-3 bg-danger/12 px-4 py-2 text-[13px] text-danger"
        >
          <div className="flex min-w-0 items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span className="truncate">{errorMessage}</span>
          </div>
          <button
            type="button"
            onClick={clearError}
            aria-label="Dismiss error"
            className="rounded p-1 text-danger/80 hover:bg-danger/15 hover:text-danger"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      )}

      {statusMessage && (
        <div
          role="status"
          className="flex items-center justify-between gap-3 bg-sage/12 px-4 py-2 text-[13px] text-sage"
        >
          <div className="flex min-w-0 items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span className="truncate">{statusMessage}</span>
          </div>
          <button
            type="button"
            onClick={clearStatus}
            aria-label="Dismiss notice"
            className="rounded p-1 text-sage/80 hover:bg-sage/15 hover:text-sage"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      )}

      {nudge && (
        <div className="flex flex-wrap items-center justify-between gap-3 bg-accent-subtle px-4 py-2 text-[13px] text-ink">
          <div className="flex min-w-0 items-center gap-2">
            <Sparkles className="h-4 w-4 shrink-0 text-accent" aria-hidden="true" />
            <span className="truncate">
              Ready to start <strong className="font-medium">{nudge.taskTitle}</strong>?{" "}
              <span className="text-ink-muted">First step: {nudge.firstStep}</span>
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                const taskId = nudge.taskId;
                dismissNudge();
                void startFiveMinuteFocus(taskId);
              }}
              className="rounded-md bg-accent px-2.5 py-1 text-[12px] font-medium text-accent-ink hover:bg-accent-hover"
            >
              Start 5 min
            </button>
            <button
              type="button"
              onClick={dismissNudge}
              className="rounded-md px-2 py-1 text-[12px] text-ink-muted hover:bg-surface-hover hover:text-ink"
            >
              Later
            </button>
          </div>
        </div>
      )}

      {guardWarning && guardWarning.apps.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 bg-amber/12 px-4 py-2 text-[13px] text-ink">
          <div className="flex min-w-0 items-center gap-2">
            <ShieldAlert className="h-4 w-4 shrink-0 text-amber" aria-hidden="true" />
            <span className="truncate">
              Distracting app open during focus:{" "}
              <strong className="font-medium">
                {guardWarning.apps.join(", ")}
              </strong>
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void snoozeBlockedApps(guardWarning.apps)}
              className="rounded-md border border-line bg-surface px-2.5 py-1 text-[12px] text-ink hover:bg-surface-hover"
            >
              Snooze 10m
            </button>
            <button
              type="button"
              onClick={dismissGuardWarning}
              aria-label="Dismiss warning"
              className="rounded p-1 text-ink-muted hover:bg-surface-hover hover:text-ink"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>
      )}

      {updateAvailable && (
        <div className="flex items-center justify-between gap-3 bg-surface px-4 py-2 text-[13px] text-ink">
          <div className="flex items-center gap-2">
            <Download className="h-4 w-4 text-accent" aria-hidden="true" />
            <span>
              LockIn <strong>v{updateAvailable.version}</strong> is available.
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setActiveTab("settings")}
              className="rounded-md bg-accent px-2.5 py-1 text-[12px] font-medium text-accent-ink hover:bg-accent-hover"
            >
              View update
            </button>
            <button
              type="button"
              onClick={dismissUpdateBanner}
              aria-label="Dismiss update banner"
              className="rounded p-1 text-ink-muted hover:bg-surface-hover hover:text-ink"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
