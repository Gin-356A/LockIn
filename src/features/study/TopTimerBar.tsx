import { useEffect, useState } from "react";
import {
  ArrowLeft,
  Eye,
  EyeOff,
  Inbox,
  Maximize2,
  Minimize2,
  Pause,
  Pin,
  PinOff,
  Play,
  SlidersHorizontal,
  Square,
} from "lucide-react";
import { formatCountdown, phaseLabel } from "../../lib/time";
import { useWorkspace } from "../../store/WorkspaceContext";
import type { Task } from "../../types/models";

interface TopTimerBarProps {
  task: Task;
  onBack: () => void;
}

export function TopTimerBar({ task, onBack }: TopTimerBarProps) {
  const {
    timer,
    startFocus,
    pauseTimer,
    resumeTimer,
    setQuitModalOpen,
    setParkingModalOpen,
    setTimerSettingsOpen,
    autoHideSidebar,
    toggleChromePin,
    isFullscreen,
    toggleFullscreen,
  } = useWorkspace();

  const [hideClock, setHideClock] = useState(false);

  const isIdle = timer.status === "idle";
  const isRunning = timer.status === "running";
  const isPaused = timer.status === "paused";

  useEffect(() => {
    if (isIdle) setHideClock(false);
  }, [isIdle]);

  return (
    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line bg-sidebar/95 px-3.5 py-2 backdrop-blur-sm">
      <div className="flex min-w-0 items-center gap-2">
        <button
          type="button"
          onClick={onBack}
          aria-label="Back to Study hub"
          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-ink-muted hover:bg-surface-hover hover:text-ink"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        </button>
        <span className="truncate text-[13.5px] font-medium text-ink">
          {task.title}
        </span>
      </div>

      <div className="flex flex-wrap items-center gap-1.5">
        {/* Live countdown or calm Focusing pill */}
        <div className="flex items-center gap-2 rounded-md border border-line bg-canvas px-2.5 py-1 text-[12.5px]">
          {!isIdle && hideClock ? (
            <span className="inline-flex items-center gap-1.5 text-ink-muted">
              <span
                aria-hidden="true"
                className={`h-2 w-2 rounded-full ${
                  isRunning ? "bg-accent focus-live-dot" : "bg-ink-faint"
                }`}
              />
              {isPaused ? "Paused" : "Focusing"}
            </span>
          ) : (
            <>
              <span className="text-ink-faint">{phaseLabel(timer.phase)}</span>
              <span className="font-mono font-semibold tabular-nums text-ink">
                {formatCountdown(timer.remainingSeconds)}
              </span>
            </>
          )}
        </div>

        {isIdle && (
          <button
            type="button"
            onClick={() => void startFocus(task.id)}
            className="inline-flex items-center gap-1 rounded-md bg-accent px-2.5 py-1 text-[12.5px] font-medium text-accent-ink hover:bg-accent-hover"
          >
            <Play className="h-3 w-3 fill-current" aria-hidden="true" />
            Start focus
          </button>
        )}

        {isRunning && (
          <>
            <button
              type="button"
              onClick={() => void pauseTimer()}
              className="inline-flex items-center gap-1 rounded-md border border-line bg-surface px-2.5 py-1 text-[12.5px] text-ink hover:bg-surface-hover"
            >
              <Pause className="h-3 w-3" aria-hidden="true" />
              Pause
            </button>
            <button
              type="button"
              onClick={() => setHideClock((prev) => !prev)}
              aria-label={hideClock ? "Show countdown" : "Hide countdown"}
              title={hideClock ? "Show countdown" : "Hide countdown"}
              className="flex h-7 w-7 items-center justify-center rounded-md text-ink-muted hover:bg-surface-hover hover:text-ink"
            >
              {hideClock ? (
                <Eye className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
              )}
            </button>
            <button
              type="button"
              onClick={() => setQuitModalOpen(true)}
              aria-label="Stop session early"
              title="Stop session early"
              className="flex h-7 w-7 items-center justify-center rounded-md text-ink-muted hover:bg-danger/15 hover:text-danger"
            >
              <Square className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </>
        )}

        {isPaused && (
          <>
            <button
              type="button"
              onClick={() => void resumeTimer()}
              className="inline-flex items-center gap-1 rounded-md bg-accent px-2.5 py-1 text-[12.5px] font-medium text-accent-ink hover:bg-accent-hover"
            >
              <Play className="h-3 w-3 fill-current" aria-hidden="true" />
              Resume
            </button>
            <button
              type="button"
              onClick={() => setQuitModalOpen(true)}
              aria-label="Stop session early"
              className="flex h-7 w-7 items-center justify-center rounded-md text-ink-muted hover:bg-danger/15 hover:text-danger"
            >
              <Square className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </>
        )}

        <span aria-hidden="true" className="mx-0.5 h-4 w-px bg-line" />

        <button
          type="button"
          onClick={() => setParkingModalOpen(true)}
          title="Park thought (P)"
          aria-label="Park thought"
          className="flex h-7 w-7 items-center justify-center rounded-md text-ink-muted hover:bg-surface-hover hover:text-ink"
        >
          <Inbox className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
        <button
          type="button"
          onClick={() => setTimerSettingsOpen(true)}
          title="Timer settings"
          aria-label="Timer settings"
          className="flex h-7 w-7 items-center justify-center rounded-md text-ink-muted hover:bg-surface-hover hover:text-ink"
        >
          <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
        <button
          type="button"
          onClick={toggleChromePin}
          title={
            autoHideSidebar
              ? "Pin toolbars visible (Ctrl+\\)"
              : "Auto-hide toolbars (Ctrl+\\)"
          }
          aria-label={
            autoHideSidebar ? "Pin toolbars visible" : "Auto-hide toolbars"
          }
          className="flex h-7 w-7 items-center justify-center rounded-md text-ink-muted hover:bg-surface-hover hover:text-ink"
        >
          {autoHideSidebar ? (
            <Pin className="h-3.5 w-3.5" aria-hidden="true" />
          ) : (
            <PinOff className="h-3.5 w-3.5" aria-hidden="true" />
          )}
        </button>
        <button
          type="button"
          onClick={() => void toggleFullscreen()}
          title={isFullscreen ? "Exit fullscreen (F11)" : "Fullscreen (F11)"}
          aria-label={isFullscreen ? "Exit fullscreen" : "Enter fullscreen"}
          className="flex h-7 w-7 items-center justify-center rounded-md text-ink-muted hover:bg-surface-hover hover:text-ink"
        >
          {isFullscreen ? (
            <Minimize2 className="h-3.5 w-3.5" aria-hidden="true" />
          ) : (
            <Maximize2 className="h-3.5 w-3.5" aria-hidden="true" />
          )}
        </button>
      </div>
    </div>
  );
}
