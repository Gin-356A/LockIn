import {
  CheckCircle2,
  FileText,
  Pause,
  Play,
  SlidersHorizontal,
  Square,
  Youtube,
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
  onPause: () => void;
  onResume: () => void;
  onRequestStopEarly: () => void;
  onChangePhase: (phase: TimerPhase) => void;
  onOpenTimerSettings: () => void;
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
  onPause,
  onResume,
  onRequestStopEarly,
  onChangePhase,
  onOpenTimerSettings,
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

  const handlePrimaryAction = () => {
    if (isIdle) {
      onStart();
    } else if (isRunning) {
      onPause();
    } else if (isPaused) {
      onResume();
    }
  };

  const primaryLabel = isIdle
    ? timer.phase === "work"
      ? "Start Focus"
      : `Start ${phaseLabel(timer.phase)}`
    : isRunning
      ? "Pause"
      : "Resume";

  return (
    <div className="mx-auto max-w-2xl space-y-8">
      {completionBanner ? (
        <div
          role="status"
          className="flex items-center justify-between gap-4 rounded-2xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-200"
        >
          <span className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 text-emerald-400" />
            {completionBanner}
          </span>
          <button
            type="button"
            onClick={onDismissBanner}
            className="text-xs font-medium text-emerald-300 underline hover:text-emerald-100"
          >
            Dismiss
          </button>
        </div>
      ) : null}

      {/* Linked task card */}
      <section className="rounded-2xl border border-zinc-800 bg-zinc-900/70 p-5">
        {currentTask ? (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <span className="text-xs font-medium uppercase tracking-wider text-zinc-400">
                Linked task
              </span>
              {isIdle && todoTasks.length > 1 ? (
                <select
                  aria-label="Choose task for this session"
                  value={currentTask.id}
                  onChange={(e) => onSelectTask(e.target.value)}
                  className="rounded-lg border border-zinc-700 bg-zinc-950 px-2.5 py-1 text-xs text-zinc-200 focus:border-emerald-500 focus:outline-none"
                >
                  {todoTasks.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.title}
                    </option>
                  ))}
                </select>
              ) : null}
            </div>
            <div>
              <h1 className="text-lg font-semibold text-zinc-50">
                {currentTask.title}
              </h1>
              <p className="mt-1.5 rounded-xl border border-emerald-500/20 bg-emerald-500/[0.06] px-3.5 py-2.5 text-sm text-emerald-200">
                <span className="font-medium text-emerald-400">
                  Small first step:
                </span>{" "}
                {currentTask.firstStep}
              </p>
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => onOpenStudyTask(currentTask.id)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-1.5 text-xs font-medium text-zinc-200 transition hover:border-emerald-500/50 hover:text-emerald-200"
                >
                  {currentTask.resourceType === "youtube" ? (
                    <>
                      <Youtube className="h-3.5 w-3.5 text-emerald-400" />
                      Open YouTube Study Player
                    </>
                  ) : currentTask.resourceType === "pdf" ? (
                    <>
                      <FileText className="h-3.5 w-3.5 text-emerald-400" />
                      Open PDF Reader (p. {currentTask.pdfLastPage})
                    </>
                  ) : (
                    <>
                      <FileText className="h-3.5 w-3.5 text-zinc-400" />
                      Attach PDF or YouTube to study
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h1 className="text-base font-semibold text-zinc-100">
                Pick a task to focus on
              </h1>
              <p className="mt-0.5 text-sm text-zinc-400">
                Every session is linked to a task so you always know your first
                step.
              </p>
            </div>
            <button
              type="button"
              onClick={onGoToToday}
              className="rounded-xl bg-emerald-500 px-4 py-2 text-sm font-semibold text-zinc-950 transition hover:bg-emerald-400"
            >
              Go to Today
            </button>
          </div>
        )}
      </section>

      {/* Main timer card */}
      <section className="rounded-3xl border border-zinc-800 bg-zinc-900/60 px-6 py-9 text-center">
        {/* Phase selector & settings */}
        <div className="flex flex-wrap items-center justify-center gap-2">
          {PHASES.map((phase) => {
            const active = timer.phase === phase;
            return (
              <button
                key={phase}
                type="button"
                disabled={!isIdle}
                onClick={() => onChangePhase(phase)}
                className={`rounded-full px-3.5 py-1.5 text-xs font-medium transition ${
                  active
                    ? "bg-zinc-100 text-zinc-950"
                    : "bg-zinc-950/80 text-zinc-400 hover:text-zinc-200 disabled:opacity-40"
                }`}
              >
                {phaseLabel(phase)}
              </button>
            );
          })}
          <button
            type="button"
            onClick={onOpenTimerSettings}
            title="Edit Pomodoro lengths"
            aria-label="Edit Pomodoro lengths"
            className="ml-1 rounded-full border border-zinc-800 bg-zinc-950/80 p-1.5 text-zinc-400 transition hover:border-zinc-700 hover:text-zinc-100"
          >
            <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>

        <p className="mt-4 text-xs font-medium text-zinc-400">
          Round {timer.roundNumber} of {timer.roundsBeforeLongBreak} &middot;{" "}
          {settings.workMinutes}m / {settings.shortBreakMinutes}m /{" "}
          {settings.longBreakMinutes}m
        </p>

        {/* Big calm countdown */}
        <div
          aria-live="off"
          className="mt-4 font-mono text-7xl font-semibold tracking-tight text-zinc-50 tabular-nums sm:text-8xl"
        >
          {formatCountdown(timer.remainingSeconds)}
        </div>

        {/* Subtle progress bar */}
        <div className="mx-auto mt-6 h-1.5 max-w-sm overflow-hidden rounded-full bg-zinc-800">
          <div
            className="h-full rounded-full bg-emerald-500 transition-[width] duration-300"
            style={{ width: `${pct}%` }}
          />
        </div>

        {/* One clear primary button + secondary stop early */}
        <div className="mt-8 flex flex-col items-center gap-3">
          <button
            type="button"
            disabled={!currentTask && isIdle}
            onClick={handlePrimaryAction}
            className="inline-flex min-w-44 items-center justify-center gap-2 rounded-2xl bg-emerald-500 px-8 py-3.5 text-base font-semibold text-zinc-950 shadow-lg shadow-emerald-500/20 transition hover:bg-emerald-400 disabled:cursor-not-allowed disabled:opacity-40"
          >
            {isRunning ? (
              <Pause className="h-5 w-5 fill-current" aria-hidden="true" />
            ) : (
              <Play className="h-5 w-5 fill-current" aria-hidden="true" />
            )}
            {primaryLabel}
          </button>

          {isActive ? (
            <button
              type="button"
              onClick={onRequestStopEarly}
              className="inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-medium text-zinc-400 transition hover:bg-zinc-800 hover:text-zinc-200"
            >
              <Square className="h-3.5 w-3.5" aria-hidden="true" />
              Stop early
            </button>
          ) : (
            <p className="text-xs text-zinc-500">
              Press{" "}
              <kbd className="rounded border border-zinc-700 bg-zinc-800 px-1.5 py-0.5 text-[11px] text-zinc-300">
                Space
              </kbd>{" "}
              to start or pause
            </p>
          )}
        </div>
      </section>

      {/* Recent sessions log */}
      {recentSessions.length > 0 ? (
        <section aria-labelledby="recent-sessions-heading" className="space-y-2.5">
          <h2
            id="recent-sessions-heading"
            className="text-xs font-semibold uppercase tracking-wider text-zinc-400"
          >
            Recent sessions
          </h2>
          <ul className="divide-y divide-zinc-800/80 overflow-hidden rounded-2xl border border-zinc-800/80 bg-zinc-900/40">
            {recentSessions.slice(0, 5).map((s) => {
              const linked = tasks.find((t) => t.id === s.taskId);
              return (
                <li
                  key={s.id}
                  className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-sm"
                >
                  <div className="min-w-0">
                    <p className="truncate font-medium text-zinc-200">
                      {linked ? linked.title : "Task"}
                    </p>
                    <p className="text-xs text-zinc-500">
                      {phaseLabel(s.phase)} &middot;{" "}
                      {formatHumanDuration(s.actualSeconds)}
                      {s.quitReason ? ` · Stopped: ${s.quitReason}` : ""}
                    </p>
                  </div>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${
                      s.status === "completed"
                        ? "bg-emerald-500/15 text-emerald-300"
                        : s.status === "quit_early"
                          ? "bg-zinc-800 text-zinc-300"
                          : "bg-amber-500/15 text-amber-300"
                    }`}
                  >
                    {s.status === "completed"
                      ? "Completed"
                      : s.status === "quit_early"
                        ? "Stopped early"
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
