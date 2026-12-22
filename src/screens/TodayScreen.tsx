import {
  CheckCircle2,
  Circle,
  FileText,
  Pencil,
  Play,
  Plus,
  Sparkles,
  Star,
  Trash2,
  Youtube,
} from "lucide-react";
import { formatCountdown, formatTodayHeader } from "../lib/time";
import { extractFileName } from "../lib/youtube";
import type { Task } from "../types/models";

interface TodayScreenProps {
  todayDate: string;
  tasks: Task[];
  activeTaskId: string | null;
  errorMessage: string | null;
  onDismissError: () => void;
  onNewTask: () => void;
  onEditTask: (task: Task) => void;
  onToggleComplete: (taskId: string) => void;
  onToggleFocus: (task: Task) => void;
  onDeleteTask: (taskId: string) => void;
  onStartFocusWithTask: (taskId: string) => void;
  onOpenStudyTask: (taskId: string) => void;
}

export function TodayScreen({
  todayDate,
  tasks,
  activeTaskId,
  errorMessage,
  onDismissError,
  onNewTask,
  onEditTask,
  onToggleComplete,
  onToggleFocus,
  onDeleteTask,
  onStartFocusWithTask,
  onOpenStudyTask,
}: TodayScreenProps) {
  const focusTasks = tasks.filter((t) => t.focusDate === todayDate);
  const nextFocusTask =
    focusTasks.find((t) => t.status === "todo") ??
    tasks.find((t) => t.status === "todo") ??
    null;

  const backlogTodo = tasks.filter(
    (t) => t.focusDate !== todayDate && t.status === "todo"
  );
  const completedTasks = tasks.filter(
    (t) => t.focusDate !== todayDate && t.status === "done"
  );

  const focusSlotsFull = focusTasks.length >= 3;

  return (
    <div className="mx-auto max-w-3xl space-y-8">
      {/* Header + single clear main button */}
      <header className="flex flex-wrap items-end justify-between gap-4 border-b border-zinc-800/80 pb-6">
        <div>
          <p className="text-xs font-medium uppercase tracking-wider text-zinc-400">
            {formatTodayHeader(todayDate)}
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-zinc-50">
            Today
          </h1>
          <p className="mt-1 text-sm text-zinc-400">
            Pick up to 3 focus tasks. Start with the smallest first step.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          {nextFocusTask ? (
            <>
              <button
                type="button"
                onClick={onNewTask}
                className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-800 bg-zinc-900 px-3.5 py-2.5 text-sm font-medium text-zinc-200 transition hover:border-zinc-700 hover:bg-zinc-800"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                Add task
              </button>
              <button
                type="button"
                onClick={() => onStartFocusWithTask(nextFocusTask.id)}
                className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-5 py-2.5 text-sm font-semibold text-zinc-950 shadow-lg shadow-emerald-500/15 transition hover:bg-emerald-400"
              >
                <Play className="h-4 w-4 fill-current" aria-hidden="true" />
                Start Focus
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={onNewTask}
              className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-5 py-2.5 text-sm font-semibold text-zinc-950 shadow-lg shadow-emerald-500/15 transition hover:bg-emerald-400"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              Add your first task
            </button>
          )}
        </div>
      </header>

      {errorMessage ? (
        <div
          role="alert"
          className="flex items-center justify-between gap-4 rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-sm text-amber-200"
        >
          <span>{errorMessage}</span>
          <button
            type="button"
            onClick={onDismissError}
            className="text-xs font-medium text-amber-300 underline hover:text-amber-100"
          >
            Dismiss
          </button>
        </div>
      ) : null}

      {/* Today's Focus (Max 3) */}
      <section aria-labelledby="focus-heading" className="space-y-3">
        <div className="flex items-center justify-between">
          <h2
            id="focus-heading"
            className="flex items-center gap-2 text-sm font-semibold uppercase tracking-wider text-zinc-300"
          >
            <Sparkles className="h-4 w-4 text-emerald-400" aria-hidden="true" />
            Today&apos;s Focus
          </h2>
          <span
            className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${
              focusSlotsFull
                ? "bg-emerald-500/15 text-emerald-300"
                : "bg-zinc-800 text-zinc-400"
            }`}
          >
            {focusTasks.length} / 3 picked
          </span>
        </div>

        {focusTasks.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-zinc-800 bg-zinc-900/40 px-6 py-8 text-center">
            <p className="text-sm text-zinc-300">
              No focus tasks picked for today yet.
            </p>
            <p className="mt-1 text-xs text-zinc-500">
              Add a new task or star up to 3 tasks below to keep your day light.
            </p>
          </div>
        ) : (
          <ul className="space-y-2.5">
            {focusTasks.map((task) => {
              const isDone = task.status === "done";
              const isActive = task.id === activeTaskId;
              return (
                <li
                  key={task.id}
                  className={`group rounded-2xl border p-4 transition ${
                    isActive
                      ? "border-emerald-500/50 bg-emerald-500/[0.06]"
                      : "border-zinc-800 bg-zinc-900/70 hover:border-zinc-700"
                  }`}
                >
                  <div className="flex items-start gap-3.5">
                    <button
                      type="button"
                      onClick={() => onToggleComplete(task.id)}
                      aria-label={
                        isDone
                          ? `Mark "${task.title}" as not done`
                          : `Complete "${task.title}"`
                      }
                      className="mt-0.5 text-zinc-400 transition hover:text-emerald-400"
                    >
                      {isDone ? (
                        <CheckCircle2 className="h-5 w-5 text-emerald-400" />
                      ) : (
                        <Circle className="h-5 w-5" />
                      )}
                    </button>

                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <p
                          className={`text-base font-medium ${
                            isDone
                              ? "text-zinc-500 line-through"
                              : "text-zinc-100"
                          }`}
                        >
                          {task.title}
                        </p>
                        {isActive ? (
                          <span className="rounded-full bg-emerald-500/20 px-2 py-0.5 text-[11px] font-medium text-emerald-300">
                            Active
                          </span>
                        ) : null}
                      </div>
                      <p className="mt-1 text-sm text-zinc-400">
                        <span className="text-zinc-500">First step:</span>{" "}
                        {task.firstStep}
                      </p>
                      {task.resourceType === "pdf" && task.pdfPath ? (
                        <button
                          type="button"
                          onClick={() => onOpenStudyTask(task.id)}
                          className="mt-2 inline-flex items-center gap-1.5 rounded-lg border border-zinc-800 bg-zinc-950 px-2.5 py-1 text-xs text-zinc-300 transition hover:border-emerald-500/50 hover:text-emerald-200"
                        >
                          <FileText className="h-3.5 w-3.5 text-emerald-400" />
                          <span className="max-w-52 truncate">
                            {extractFileName(task.pdfPath)}
                          </span>
                          <span className="text-zinc-500">
                            · p. {task.pdfLastPage}
                          </span>
                        </button>
                      ) : task.resourceType === "youtube" && task.youtubeUrl ? (
                        <button
                          type="button"
                          onClick={() => onOpenStudyTask(task.id)}
                          className="mt-2 inline-flex items-center gap-1.5 rounded-lg border border-zinc-800 bg-zinc-950 px-2.5 py-1 text-xs text-zinc-300 transition hover:border-emerald-500/50 hover:text-emerald-200"
                        >
                          <Youtube className="h-3.5 w-3.5 text-emerald-400" />
                          <span>
                            {task.youtubeIsPlaylist
                              ? "YouTube playlist"
                              : "YouTube video"}
                          </span>
                          {task.youtubeLastSeconds > 0 ? (
                            <span className="font-mono text-zinc-500">
                              · {formatCountdown(task.youtubeLastSeconds)}
                            </span>
                          ) : null}
                        </button>
                      ) : null}
                    </div>

                    <div className="flex items-center gap-1">
                      {!isDone ? (
                        <button
                          type="button"
                          onClick={() => onStartFocusWithTask(task.id)}
                          className="rounded-lg bg-zinc-800 px-3 py-1.5 text-xs font-medium text-emerald-300 transition hover:bg-emerald-500 hover:text-zinc-950"
                        >
                          Focus
                        </button>
                      ) : null}
                      <button
                        type="button"
                        onClick={() => onToggleFocus(task)}
                        title="Remove from Today's Focus"
                        aria-label={`Remove "${task.title}" from Today's Focus`}
                        className="rounded-lg p-1.5 text-emerald-400 transition hover:bg-zinc-800"
                      >
                        <Star className="h-4 w-4 fill-current" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onEditTask(task)}
                        title="Edit task"
                        aria-label={`Edit "${task.title}"`}
                        className="rounded-lg p-1.5 text-zinc-400 transition hover:bg-zinc-800 hover:text-zinc-100"
                      >
                        <Pencil className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteTask(task.id)}
                        title="Delete task"
                        aria-label={`Delete "${task.title}"`}
                        className="rounded-lg p-1.5 text-zinc-400 transition hover:bg-zinc-800 hover:text-red-400"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {/* Backlog / All other tasks */}
      <section aria-labelledby="all-tasks-heading" className="space-y-3">
        <div className="flex items-center justify-between">
          <h2
            id="all-tasks-heading"
            className="text-sm font-semibold uppercase tracking-wider text-zinc-400"
          >
            Task List
          </h2>
          <span className="text-xs text-zinc-500">
            {backlogTodo.length} remaining
          </span>
        </div>

        {backlogTodo.length === 0 && completedTasks.length === 0 ? (
          <p className="rounded-2xl border border-zinc-900 bg-zinc-900/30 px-5 py-6 text-sm text-zinc-500">
            No extra tasks in your list. Press{" "}
            <kbd className="rounded border border-zinc-700 bg-zinc-800 px-1.5 py-0.5 text-xs text-zinc-300">
              N
            </kbd>{" "}
            anytime to add one.
          </p>
        ) : (
          <div className="space-y-2">
            {backlogTodo.map((task) => (
              <div
                key={task.id}
                className="flex items-start gap-3.5 rounded-xl border border-zinc-800/80 bg-zinc-900/40 px-4 py-3.5 transition hover:border-zinc-700"
              >
                <button
                  type="button"
                  onClick={() => onToggleComplete(task.id)}
                  aria-label={`Complete "${task.title}"`}
                  className="mt-0.5 text-zinc-500 transition hover:text-emerald-400"
                >
                  <Circle className="h-4 w-4" />
                </button>

                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium text-zinc-200">
                    {task.title}
                  </p>
                  <p className="mt-0.5 text-xs text-zinc-400">
                    First step: {task.firstStep}
                  </p>
                </div>

                <div className="flex items-center gap-1">
                  {task.resourceType !== "none" ? (
                    <button
                      type="button"
                      onClick={() => onOpenStudyTask(task.id)}
                      className="rounded-lg px-2 py-1 text-xs font-medium text-emerald-300 transition hover:bg-zinc-800"
                    >
                      {task.resourceType === "pdf" ? "Open PDF" : "Watch"}
                    </button>
                  ) : null}
                  <button
                    type="button"
                    onClick={() => onToggleFocus(task)}
                    title={
                      focusSlotsFull
                        ? "Today already has 3 focus tasks"
                        : "Pick for Today's Focus"
                    }
                    aria-label={`Pick "${task.title}" for Today's Focus`}
                    className={`rounded-lg px-2.5 py-1 text-xs font-medium transition ${
                      focusSlotsFull
                        ? "text-zinc-600 hover:bg-zinc-800"
                        : "text-zinc-300 hover:bg-zinc-800 hover:text-emerald-300"
                    }`}
                  >
                    Pick for today
                  </button>
                  <button
                    type="button"
                    onClick={() => onEditTask(task)}
                    aria-label={`Edit "${task.title}"`}
                    className="rounded-lg p-1.5 text-zinc-500 transition hover:bg-zinc-800 hover:text-zinc-100"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteTask(task.id)}
                    aria-label={`Delete "${task.title}"`}
                    className="rounded-lg p-1.5 text-zinc-500 transition hover:bg-zinc-800 hover:text-red-400"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}

            {completedTasks.length > 0 ? (
              <details className="pt-3">
                <summary className="cursor-pointer select-none text-xs font-medium text-zinc-500 hover:text-zinc-300">
                  Completed ({completedTasks.length})
                </summary>
                <div className="mt-2 space-y-2">
                  {completedTasks.map((task) => (
                    <div
                      key={task.id}
                      className="flex items-center gap-3 rounded-xl border border-zinc-900 bg-zinc-900/25 px-4 py-2.5"
                    >
                      <button
                        type="button"
                        onClick={() => onToggleComplete(task.id)}
                        aria-label={`Mark "${task.title}" as not done`}
                        className="text-emerald-500/70 hover:text-emerald-400"
                      >
                        <CheckCircle2 className="h-4 w-4" />
                      </button>
                      <span className="flex-1 text-sm text-zinc-500 line-through">
                        {task.title}
                      </span>
                      <button
                        type="button"
                        onClick={() => onDeleteTask(task.id)}
                        aria-label={`Delete "${task.title}"`}
                        className="rounded-lg p-1 text-zinc-600 transition hover:text-red-400"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              </details>
            ) : null}
          </div>
        )}
      </section>
    </div>
  );
}
