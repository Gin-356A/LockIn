import {
  Check,
  FileText,
  Pencil,
  Play,
  Plus,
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
  const emptySlotCount = Math.max(0, 3 - focusTasks.length);

  return (
    <div className="mx-auto max-w-2xl space-y-10">
      {/* Editorial header + one clear main button */}
      <header className="flex flex-wrap items-end justify-between gap-4 border-b border-line pb-6">
        <div>
          <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-ink-faint">
            {formatTodayHeader(todayDate)}
          </p>
          <h1
            className="mt-1.5 text-3xl font-normal tracking-[-0.02em] text-ink"
            style={{ fontFamily: "var(--font-serif-display)" }}
          >
            Today
          </h1>
        </div>

        <div className="flex items-center gap-2.5">
          {nextFocusTask ? (
            <>
              <button
                type="button"
                onClick={onNewTask}
                className="inline-flex items-center gap-1.5 rounded-lg border border-line-strong bg-surface px-3 py-2 text-xs font-medium text-ink-muted transition hover:border-ink-faint hover:text-ink active:translate-y-px"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                New task
                <kbd className="ml-1 rounded bg-desk px-1 py-0.5 font-mono text-[10px] text-ink-faint">
                  N
                </kbd>
              </button>
              <button
                type="button"
                onClick={() => onStartFocusWithTask(nextFocusTask.id)}
                className="inline-flex items-center gap-2 rounded-lg bg-accent px-4 py-2 text-xs font-semibold text-accent-ink transition hover:bg-accent-hover active:translate-y-px"
              >
                <Play className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                Start focus
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={onNewTask}
              className="inline-flex items-center gap-2 rounded-lg bg-accent px-4 py-2 text-xs font-semibold text-accent-ink transition hover:bg-accent-hover active:translate-y-px"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              Add first task
            </button>
          )}
        </div>
      </header>

      {errorMessage ? (
        <div
          role="alert"
          className="flex items-center justify-between gap-4 rounded-lg border border-accent/40 bg-accent/10 px-4 py-2.5 text-xs text-ink"
        >
          <span>{errorMessage}</span>
          <button
            type="button"
            onClick={onDismissError}
            className="font-medium text-accent underline underline-offset-2 hover:text-accent-hover"
          >
            Dismiss
          </button>
        </div>
      ) : null}

      {/* Today's 3 Focus Slots (desk index-card layout) */}
      <section aria-labelledby="focus-heading">
        <div className="mb-3 flex items-baseline justify-between">
          <h2
            id="focus-heading"
            className="text-xs font-semibold uppercase tracking-[0.12em] text-ink-muted"
          >
            Focus List
          </h2>
          <span className="font-mono text-[11px] text-ink-faint tabular-nums">
            {focusTasks.length} of 3 slots
          </span>
        </div>

        <div className="divide-y divide-line border-y border-line">
          {focusTasks.map((task, idx) => {
            const isDone = task.status === "done";
            const isActive = task.id === activeTaskId;
            return (
              <div
                key={task.id}
                className={`group flex items-start gap-4 py-4 transition ${
                  isActive ? "bg-accent/[0.04] -mx-3 px-3 rounded-lg" : ""
                }`}
              >
                <span className="mt-0.5 w-5 shrink-0 font-mono text-xs text-ink-faint tabular-nums">
                  0{idx + 1}
                </span>

                <button
                  type="button"
                  onClick={() => onToggleComplete(task.id)}
                  aria-label={
                    isDone
                      ? `Mark "${task.title}" as not done`
                      : `Complete "${task.title}"`
                  }
                  className={`mt-0.5 flex h-4.5 w-4.5 shrink-0 items-center justify-center rounded border transition ${
                    isDone
                      ? "border-sage bg-sage text-desk"
                      : "border-line-strong bg-transparent hover:border-accent"
                  }`}
                >
                  {isDone ? <Check className="h-3 w-3 stroke-[3]" /> : null}
                </button>

                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p
                      className={`text-[15px] font-medium leading-snug ${
                        isDone ? "text-ink-faint line-through" : "text-ink"
                      }`}
                    >
                      {task.title}
                    </p>
                    {isActive ? (
                      <span className="font-mono text-[10px] uppercase tracking-wider text-accent">
                        ● in session
                      </span>
                    ) : null}
                  </div>
                  <p className="mt-1 text-xs leading-relaxed text-ink-muted">
                    <span className="text-ink-faint">First step →</span>{" "}
                    {task.firstStep}
                  </p>

                  {task.resourceType === "pdf" && task.pdfPath ? (
                    <button
                      type="button"
                      onClick={() => onOpenStudyTask(task.id)}
                      className="mt-2 inline-flex items-center gap-1.5 rounded-md border border-line bg-surface px-2 py-1 text-[11px] text-ink-muted transition hover:border-line-strong hover:text-ink"
                    >
                      <FileText className="h-3 w-3 text-accent" />
                      <span className="max-w-56 truncate">
                        {extractFileName(task.pdfPath)}
                      </span>
                      <span className="font-mono text-ink-faint">
                        p.{task.pdfLastPage}
                      </span>
                    </button>
                  ) : task.resourceType === "youtube" && task.youtubeUrl ? (
                    <button
                      type="button"
                      onClick={() => onOpenStudyTask(task.id)}
                      className="mt-2 inline-flex items-center gap-1.5 rounded-md border border-line bg-surface px-2 py-1 text-[11px] text-ink-muted transition hover:border-line-strong hover:text-ink"
                    >
                      <Youtube className="h-3 w-3 text-accent" />
                      <span>
                        {task.youtubeIsPlaylist ? "Playlist" : "Lecture video"}
                      </span>
                      {task.youtubeLastSeconds > 0 ? (
                        <span className="font-mono text-ink-faint tabular-nums">
                          {formatCountdown(task.youtubeLastSeconds)}
                        </span>
                      ) : null}
                    </button>
                  ) : null}
                </div>

                <div className="flex shrink-0 items-center gap-1">
                  {!isDone ? (
                    <button
                      type="button"
                      onClick={() => onStartFocusWithTask(task.id)}
                      className="rounded-md border border-line-strong bg-surface px-2.5 py-1 text-[11px] font-medium text-ink transition hover:border-accent hover:text-accent"
                    >
                      Focus
                    </button>
                  ) : null}
                  <div className="flex items-center opacity-40 transition group-hover:opacity-100 group-focus-within:opacity-100">
                    <button
                      type="button"
                      onClick={() => onToggleFocus(task)}
                      title="Remove from Focus List"
                      aria-label={`Remove "${task.title}" from Focus List`}
                      className="rounded p-1.5 text-accent hover:bg-surface-2"
                    >
                      <Star className="h-3.5 w-3.5 fill-current" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onEditTask(task)}
                      title="Edit task"
                      aria-label={`Edit "${task.title}"`}
                      className="rounded p-1.5 text-ink-muted hover:bg-surface-2 hover:text-ink"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteTask(task.id)}
                      title="Delete task"
                      aria-label={`Delete "${task.title}"`}
                      className="rounded p-1.5 text-ink-muted hover:bg-surface-2 hover:text-red-400"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}

          {Array.from({ length: emptySlotCount }).map((_, i) => {
            const slotNumber = focusTasks.length + i + 1;
            return (
              <div
                key={`slot-${slotNumber}`}
                className="flex items-center gap-4 py-3.5 text-xs text-ink-faint"
              >
                <span className="w-5 font-mono tabular-nums">
                  0{slotNumber}
                </span>
                <button
                  type="button"
                  onClick={onNewTask}
                  className="text-left transition hover:text-ink-muted"
                >
                  Open slot — pick a task below or press N to add one
                </button>
              </div>
            );
          })}
        </div>
      </section>

      {/* Backlog / All other tasks */}
      <section aria-labelledby="all-tasks-heading">
        <div className="mb-3 flex items-baseline justify-between">
          <h2
            id="all-tasks-heading"
            className="text-xs font-semibold uppercase tracking-[0.12em] text-ink-faint"
          >
            Backlog
          </h2>
          <span className="font-mono text-[11px] text-ink-faint tabular-nums">
            {backlogTodo.length}
          </span>
        </div>

        {backlogTodo.length === 0 && completedTasks.length === 0 ? (
          <p className="py-4 text-xs text-ink-faint">
            Nothing waiting in your backlog.
          </p>
        ) : (
          <div className="divide-y divide-line/70">
            {backlogTodo.map((task) => (
              <div
                key={task.id}
                className="group flex items-start gap-3 py-3 transition"
              >
                <button
                  type="button"
                  onClick={() => onToggleComplete(task.id)}
                  aria-label={`Complete "${task.title}"`}
                  className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded border border-line-strong transition hover:border-accent"
                />

                <div className="min-w-0 flex-1">
                  <p className="text-sm text-ink">{task.title}</p>
                  <p className="mt-0.5 text-xs text-ink-faint">
                    First step → {task.firstStep}
                  </p>
                </div>

                <div className="flex shrink-0 items-center gap-1">
                  {task.resourceType !== "none" ? (
                    <button
                      type="button"
                      onClick={() => onOpenStudyTask(task.id)}
                      className="rounded px-2 py-1 text-[11px] text-ink-muted hover:bg-surface-2 hover:text-ink"
                    >
                      {task.resourceType === "pdf" ? "PDF" : "Video"}
                    </button>
                  ) : null}
                  <button
                    type="button"
                    onClick={() => onToggleFocus(task)}
                    title={
                      focusSlotsFull
                        ? "Focus list already has 3 tasks"
                        : "Move to Today's Focus"
                    }
                    className={`rounded px-2 py-1 text-[11px] font-medium transition ${
                      focusSlotsFull
                        ? "text-ink-faint hover:bg-surface-2"
                        : "text-ink-muted hover:bg-surface-2 hover:text-accent"
                    }`}
                  >
                    + Today
                  </button>
                  <div className="flex items-center opacity-0 transition group-hover:opacity-100 group-focus-within:opacity-100">
                    <button
                      type="button"
                      onClick={() => onEditTask(task)}
                      aria-label={`Edit "${task.title}"`}
                      className="rounded p-1 text-ink-faint hover:bg-surface-2 hover:text-ink"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteTask(task.id)}
                      aria-label={`Delete "${task.title}"`}
                      className="rounded p-1 text-ink-faint hover:bg-surface-2 hover:text-red-400"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            ))}

            {completedTasks.length > 0 ? (
              <details className="pt-4">
                <summary className="cursor-pointer select-none font-mono text-[11px] uppercase tracking-wider text-ink-faint hover:text-ink-muted">
                  Completed ({completedTasks.length})
                </summary>
                <div className="mt-2 divide-y divide-line/50">
                  {completedTasks.map((task) => (
                    <div
                      key={task.id}
                      className="group flex items-center gap-3 py-2.5"
                    >
                      <button
                        type="button"
                        onClick={() => onToggleComplete(task.id)}
                        aria-label={`Mark "${task.title}" as not done`}
                        className="flex h-4 w-4 shrink-0 items-center justify-center rounded border border-sage/60 bg-sage/20 text-sage"
                      >
                        <Check className="h-3 w-3 stroke-[3]" />
                      </button>
                      <span className="flex-1 text-xs text-ink-faint line-through">
                        {task.title}
                      </span>
                      <button
                        type="button"
                        onClick={() => onDeleteTask(task.id)}
                        aria-label={`Delete "${task.title}"`}
                        className="rounded p-1 text-ink-faint opacity-0 transition group-hover:opacity-100 hover:text-red-400"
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
