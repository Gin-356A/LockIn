import {
  CheckCircle2,
  FileText,
  NotebookPen,
  Pause,
  Play,
  SlidersHorizontal,
  Square,
  Youtube,
  Zap,
} from "lucide-react";
import {
  formatCountdown,
  formatHumanDuration,
  phaseLabel,
  progressPercent,
} from "../lib/time";
import type {
  FocusSession,
  Task,
  TimerPhase,
  TimerSettings,
  TimerSnapshot,
} from "../types/models";

interface FocusScreenProps {
  tasks: Task[];
  selectedTaskId: string | null;
  onSelectTask: (taskId: string) => void;
  timer: TimerSnapshot;
  settings: TimerSettings;
  recentSessions: FocusSession[];
  completionBanner: string | null;
  onDismissBanner: () => void;
  onStart: () => void;
  onStartFiveMin: () => void;
  onPause: () => void;
  onResume: () => void;
  onRequestStopEarly: () => void;
  onChangePhase: (phase: TimerPhase) => void;
  onOpenTimerSettings: () => void;
  onOpenParkingLotQuick: () => void;
  onGoToParkingLot: () => void;
  unreviewedParkingCount: number;
  onGoToToday: () => void;
  onOpenStudyTask: (taskId: string) => void;
}

const PHASES: TimerPhase[] = ["work", "short_break", "long_break"];

export function FocusScreen({
  tasks,
  selectedTaskId,
  onSelectTask,
  timer,
  settings,
  recentSessions,
  completionBanner,
  onDismissBanner,
  onStart,
  onStartFiveMin,
  onPause,
  onResume,
  onRequestStopEarly,
  onChangePhase,
  onOpenTimerSettings,
  onOpenParkingLotQuick,
  onGoToParkingLot,
  unreviewedParkingCount,
  onGoToToday,
  onOpenStudyTask,
}: FocusScreenProps) {
  const isIdle = timer.status === "idle";
  const isRunning = timer.status === "running";
  const isPaused = timer.status === "paused";
  const isActive = !isIdle;

  const activeTaskId = timer.taskId ?? selectedTaskId;
  const currentTask = tasks.find((t) => t.id === activeTaskId) ?? null;
  const todoTasks = tasks.filter((t) => t.status === "todo");
  const pct = progressPercent(timer.elapsedSeconds, timer.plannedSeconds);

  // Subtle radial hairline dial geometry
  const radius = 122;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - pct / 100);

  const handlePrimaryAction = () => {
    if (isIdle) onStart();
    else if (isRunning) onPause();
    else if (isPaused) onResume();
  };

  const primaryLabel = isIdle
    ? timer.phase === "work"
      ? "Start focus"
      : `Start ${phaseLabel(timer.phase).toLowerCase()}`
    : isRunning
      ? "Pause"
      : "Resume";

  return (
    <div className="mx-auto max-w-xl space-y-8">
      {completionBanner ? (
        <div
          role="status"
          className="flex items-center justify-between gap-4 rounded-lg border border-sage/35 bg-sage/10 px-4 py-2.5 text-xs text-ink"
        >
          <span className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 text-sage" />
            {completionBanner}
          </span>
          <button
            type="button"
            onClick={onDismissBanner}
            className="text-ink-muted underline underline-offset-2 hover:text-ink"
          >
            Dismiss
          </button>
        </div>
      ) : null}

      {/* Quiet linked task strip */}
      <section className="border-b border-line pb-5">
        {currentTask ? (
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-mono text-[11px] uppercase tracking-[0.12em] text-ink-faint">
                Working on
              </span>
              <div className="flex items-center gap-2">
                {isIdle && todoTasks.length > 1 ? (
                  <select
                    aria-label="Choose task for this session"
                    value={currentTask.id}
                    onChange={(e) => onSelectTask(e.target.value)}
                    className="rounded-md border border-line-strong bg-surface px-2 py-1 text-xs text-ink focus:border-accent focus:outline-none"
                  >
                    {todoTasks.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.title}
                      </option>
                    ))}
                  </select>
                ) : null}
                <button
                  type="button"
                  onClick={() => onOpenStudyTask(currentTask.id)}
                  className="inline-flex items-center gap-1.5 rounded-md border border-line bg-surface px-2.5 py-1 text-[11px] font-medium text-ink-muted transition hover:border-line-strong hover:text-ink"
                >
                  {currentTask.resourceType === "youtube" ? (
                    <>
                      <Youtube className="h-3.5 w-3.5 text-accent" />
                      Study video
                    </>
                  ) : currentTask.resourceType === "pdf" ? (
                    <>
                      <FileText className="h-3.5 w-3.5 text-accent" />
                      Study PDF · p.{currentTask.pdfLastPage}
                    </>
                  ) : (
                    <>
                      <FileText className="h-3.5 w-3.5 text-ink-faint" />
                      Attach PDF / Video
                    </>
                  )}
                </button>
              </div>
            </div>

            <h1
              className="text-2xl font-normal tracking-[-0.015em] text-ink"
              style={{ fontFamily: "var(--font-serif-display)" }}
            >
              {currentTask.title}
            </h1>
            <p className="text-xs leading-relaxed text-ink-muted">
              <span className="text-accent">First step →</span>{" "}
              {currentTask.firstStep}
            </p>
          </div>
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h1
                className="text-xl font-normal text-ink"
                style={{ fontFamily: "var(--font-serif-display)" }}
              >
                No task selected
              </h1>
              <p className="mt-1 text-xs text-ink-muted">
                Pick a task on Today so every focus session has a clear first
                step.
              </p>
            </div>
            <button
              type="button"
              onClick={onGoToToday}
              className="rounded-lg bg-accent px-4 py-2 text-xs font-semibold text-accent-ink transition hover:bg-accent-hover"
            >
              Go to Today
            </button>
          </div>
        )}
      </section>

      {/* Tactile minimalist dial */}
      <section className="flex flex-col items-center py-2 text-center">
        {/* Phase selector row */}
        <div className="flex items-center gap-1 rounded-lg border border-line bg-surface p-1">
          {PHASES.map((phase) => {
            const active = timer.phase === phase;
            return (
              <button
                key={phase}
                type="button"
                disabled={!isIdle}
                onClick={() => onChangePhase(phase)}
                className={`rounded-md px-3 py-1 text-xs font-medium transition ${
                  active
                    ? "bg-surface-2 text-ink"
                    : "text-ink-faint hover:text-ink-muted disabled:opacity-40"
                }`}
              >
                {phaseLabel(phase)}
              </button>
            );
          })}
          <button
            type="button"
            onClick={onOpenTimerSettings}
            title="Timer & sound settings"
            aria-label="Timer & sound settings"
            className="ml-0.5 rounded-md p-1.5 text-ink-muted transition hover:bg-surface-2 hover:text-ink"
          >
            <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>

        {/* Hairline analog progress ring + serene timer digits */}
        <div className="relative mt-7 flex h-64 w-64 items-center justify-center">
          <svg
            viewBox="0 0 264 264"
            className="absolute inset-0 h-full w-full -rotate-90"
            aria-hidden="true"
          >
            <circle
              cx="132"
              cy="132"
              r={radius}
              fill="none"
              stroke="var(--color-line)"
              strokeWidth="2"
            />
            <circle
              cx="132"
              cy="132"
              r={radius}
              fill="none"
              stroke={timer.phase === "work" ? "var(--color-accent)" : "var(--color-sage)"}
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeDasharray={circumference}
              strokeDashoffset={dashOffset}
              className="transition-[stroke-dashoffset] duration-300"
            />
          </svg>

          <div className="relative flex flex-col items-center">
            <span className="font-mono text-[11px] uppercase tracking-[0.14em] text-ink-faint">
              Round {timer.roundNumber} / {timer.roundsBeforeLongBreak}
            </span>
            <div
              aria-live="off"
              className="mt-1 font-mono text-6xl font-medium tracking-[-0.03em] text-ink tabular-nums"
            >
              {formatCountdown(timer.remainingSeconds)}
            </div>
            <span className="mt-2 font-mono text-[11px] text-ink-faint">
              {settings.workMinutes} · {settings.shortBreakMinutes} ·{" "}
              {settings.longBreakMinutes} min
            </span>
          </div>
        </div>

        {/* Single clear primary action + Just 5 minutes / Park thought */}
        <div className="mt-7 flex flex-col items-center gap-2.5">
          <button
            type="button"
            disabled={!currentTask && isIdle}
            onClick={handlePrimaryAction}
            className="inline-flex min-w-44 items-center justify-center gap-2 rounded-lg bg-accent px-6 py-2.5 text-sm font-semibold text-accent-ink transition hover:bg-accent-hover active:translate-y-px disabled:cursor-not-allowed disabled:opacity-40"
          >
            {isRunning ? (
              <Pause className="h-4 w-4 fill-current" aria-hidden="true" />
            ) : (
              <Play className="h-4 w-4 fill-current" aria-hidden="true" />
            )}
            {primaryLabel}
          </button>

          {isIdle && timer.phase === "work" && currentTask ? (
            <button
              type="button"
              onClick={onStartFiveMin}
              className="inline-flex items-center gap-1.5 rounded-lg border border-line-strong bg-surface px-4 py-1.5 text-xs font-medium text-ink-muted transition hover:border-accent hover:text-ink"
            >
              <Zap className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
              Just 5 minutes
            </button>
          ) : null}

          {isActive ? (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onOpenParkingLotQuick}
                className="inline-flex items-center gap-1.5 rounded-md border border-line bg-surface px-3 py-1.5 text-xs text-ink-muted transition hover:border-line-strong hover:text-ink"
              >
                <NotebookPen className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
                Park thought
                <kbd className="font-mono text-[10px] text-ink-faint">P</kbd>
              </button>
              <button
                type="button"
                onClick={onRequestStopEarly}
                className="inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs text-ink-muted transition hover:bg-surface hover:text-ink"
              >
                <Square className="h-3 w-3" aria-hidden="true" />
                Stop early
              </button>
            </div>
          ) : (
            <p className="text-[11px] text-ink-faint">
              Press{" "}
              <kbd className="rounded border border-line bg-surface px-1.5 py-0.5 font-mono text-[10px] text-ink-muted">
                Space
              </kbd>{" "}
              to begin
            </p>
          )}

          {(timer.phase === "short_break" || timer.phase === "long_break") &&
          unreviewedParkingCount > 0 ? (
            <button
              type="button"
              onClick={onGoToParkingLot}
              className="mt-2 rounded-lg border border-sage/35 bg-sage/10 px-3.5 py-1.5 text-xs text-ink transition hover:bg-sage/20"
            >
              Review {unreviewedParkingCount} parked thought
              {unreviewedParkingCount === 1 ? "" : "s"} during break →
            </button>
          ) : null}
        </div>
      </section>

      {/* Quiet session log */}
      {recentSessions.length > 0 ? (
        <section
          aria-labelledby="recent-sessions-heading"
          className="border-t border-line pt-6"
        >
          <h2
            id="recent-sessions-heading"
            className="mb-3 text-xs font-semibold uppercase tracking-[0.12em] text-ink-faint"
          >
            Recent log
          </h2>
          <ul className="divide-y divide-line/70">
            {recentSessions.slice(0, 5).map((s) => {
              const linked = tasks.find((t) => t.id === s.taskId);
              return (
                <li
                  key={s.id}
                  className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-xs"
                >
                  <div className="min-w-0">
                    <span className="font-medium text-ink">
                      {linked ? linked.title : "Task"}
                    </span>
                    <span className="ml-2 text-ink-faint">
                      {phaseLabel(s.phase)} ·{" "}
                      {formatHumanDuration(s.actualSeconds)}
                      {s.quitReason ? ` — ${s.quitReason}` : ""}
                    </span>
                  </div>
                  <span
                    className={`font-mono text-[11px] ${
                      s.status === "completed"
                        ? "text-sage"
                        : "text-ink-faint"
                    }`}
                  >
                    {s.status === "completed"
                      ? "done"
                      : s.status === "quit_early"
                        ? "stopped"
                        : s.status}
                  </span>
                </li>
              );
            })}
          </ul>
        </section>
      ) : null}
    </div>
  );
}
