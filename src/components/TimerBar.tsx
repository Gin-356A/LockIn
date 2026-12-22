import {
  NotebookPen,
  Pause,
  Play,
  SlidersHorizontal,
  Square,
} from "lucide-react";
import { formatCountdown, phaseLabel, progressPercent } from "../lib/time";
import type { Task, TimerSnapshot } from "../types/models";

interface TimerBarProps {
  task: Task;
  timer: TimerSnapshot;
  onStart: () => void;
  onPause: () => void;
  onResume: () => void;
  onRequestStopEarly: () => void;
  onOpenSettings: () => void;
  onOpenParkingLot?: () => void;
}

export function TimerBar({
  task,
  timer,
  onStart,
  onPause,
  onResume,
  onRequestStopEarly,
  onOpenSettings,
  onOpenParkingLot,
}: TimerBarProps) {
  const isIdle = timer.status === "idle";
  const isRunning = timer.status === "running";
  const isPaused = timer.status === "paused";
  const pct = progressPercent(timer.elapsedSeconds, timer.plannedSeconds);

  const handlePrimary = () => {
    if (isIdle) onStart();
    else if (isRunning) onPause();
    else if (isPaused) onResume();
  };

  return (
    <div className="rounded-xl border border-line bg-surface px-4 py-2.5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <span
              className={`inline-block h-1.5 w-1.5 rounded-full ${
                isRunning
                  ? "bg-accent"
                  : isPaused
                    ? "bg-ink-muted"
                    : "bg-line-strong"
              }`}
            />
            <p className="truncate text-sm font-medium text-ink">
              {task.title}
            </p>
          </div>
          <p className="truncate text-[11px] text-ink-faint">
            First step → {task.firstStep}
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <span className="font-mono text-[11px] text-ink-faint">
            {phaseLabel(timer.phase)} · R{timer.roundNumber}/
            {timer.roundsBeforeLongBreak}
          </span>

          <span className="font-mono text-lg font-medium text-ink tabular-nums">
            {formatCountdown(timer.remainingSeconds)}
          </span>

          <button
            type="button"
            onClick={handlePrimary}
            className="inline-flex items-center gap-1.5 rounded-lg bg-accent px-3 py-1.5 text-xs font-semibold text-accent-ink transition hover:bg-accent-hover active:translate-y-px"
          >
            {isRunning ? (
              <>
                <Pause className="h-3 w-3 fill-current" aria-hidden="true" />
                Pause
              </>
            ) : (
              <>
                <Play className="h-3 w-3 fill-current" aria-hidden="true" />
                {isPaused ? "Resume" : "Start"}
              </>
            )}
          </button>

          {!isIdle ? (
            <button
              type="button"
              onClick={onRequestStopEarly}
              title="Stop session early"
              aria-label="Stop session early"
              className="rounded-md border border-line-strong p-1.5 text-ink-muted transition hover:bg-surface-2 hover:text-ink"
            >
              <Square className="h-3 w-3" aria-hidden="true" />
            </button>
          ) : null}

          {onOpenParkingLot ? (
            <button
              type="button"
              onClick={onOpenParkingLot}
              title="Park a distracting thought (Ctrl+Shift+P)"
              aria-label="Park a distracting thought"
              className="inline-flex items-center gap-1 rounded-md border border-line px-2 py-1 text-[11px] text-ink-muted transition hover:border-line-strong hover:text-ink"
            >
              <NotebookPen className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
              Park
            </button>
          ) : null}

          <button
            type="button"
            onClick={onOpenSettings}
            title="Timer & sound settings"
            aria-label="Timer & sound settings"
            className="rounded-md border border-line p-1.5 text-ink-muted transition hover:border-line-strong hover:text-ink"
          >
            <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>

      <div className="mt-2 h-0.5 overflow-hidden rounded-full bg-line">
        <div
          className="h-full bg-accent transition-[width] duration-300"
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
}
