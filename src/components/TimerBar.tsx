import { Pause, Play, SlidersHorizontal, Square } from "lucide-react";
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
}

export function TimerBar({
  task,
  timer,
  onStart,
  onPause,
  onResume,
  onRequestStopEarly,
  onOpenSettings,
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
    <div className="rounded-2xl border border-zinc-800 bg-zinc-900/90 px-4 py-2.5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <span
              className={`inline-block h-2 w-2 rounded-full ${
                isRunning
                  ? "bg-emerald-400"
                  : isPaused
                    ? "bg-amber-400"
                    : "bg-zinc-600"
              }`}
            />
            <p className="truncate text-sm font-semibold text-zinc-100">
              {task.title}
            </p>
          </div>
          <p className="truncate text-xs text-zinc-400">
            First step: {task.firstStep}
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <span className="rounded-full bg-zinc-800 px-2.5 py-0.5 text-[11px] font-medium text-zinc-300">
            {phaseLabel(timer.phase)} &middot; R{timer.roundNumber}/
            {timer.roundsBeforeLongBreak}
          </span>

          <span className="font-mono text-xl font-semibold text-zinc-50 tabular-nums">
            {formatCountdown(timer.remainingSeconds)}
          </span>

          <button
            type="button"
            onClick={handlePrimary}
            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-3.5 py-1.5 text-xs font-semibold text-zinc-950 transition hover:bg-emerald-400"
          >
            {isRunning ? (
              <>
                <Pause className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                Pause
              </>
            ) : (
              <>
                <Play className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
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
              className="rounded-lg border border-zinc-700 p-1.5 text-zinc-400 transition hover:bg-zinc-800 hover:text-zinc-100"
            >
              <Square className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          ) : null}

          <button
            type="button"
            onClick={onOpenSettings}
            title="Timer & sound settings"
            aria-label="Timer & sound settings"
            className="rounded-lg border border-zinc-800 p-1.5 text-zinc-400 transition hover:border-zinc-700 hover:text-zinc-100"
          >
            <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>

      <div className="mt-2 h-1 overflow-hidden rounded-full bg-zinc-800">
        <div
          className="h-full rounded-full bg-emerald-500 transition-[width] duration-300"
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
}
