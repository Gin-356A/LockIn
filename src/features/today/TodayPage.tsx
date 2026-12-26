import { useState, type FormEvent } from "react";
import {
  ArrowUpRight,
  Calendar,
  Check,
  FileText,
  Pencil,
  Play,
  PlayCircle,
  Plus,
  Trash2,
  X,
} from "lucide-react";
import { formatTodayHeader } from "../../lib/time";
import { useWorkspace } from "../../store/WorkspaceContext";
import { DeadlineBadge } from "../../ui/DeadlineBadge";
import { PageShell } from "../../ui/PageShell";
import type { Task } from "../../types/models";

export function TodayPage() {
  const {
    todayDate,
    todayTasks,
    backlogTasks,
    completedTasks,
    openCreateTaskModal,
    openEditTaskModal,
    createTask,
    updateTask,
    setTaskFocus,
    toggleTaskComplete,
    deleteTask,
    openTaskInFocus,
    openTaskInStudy,
  } = useWorkspace();

  const [quickTitle, setQuickTitle] = useState("");
  const [quickStep, setQuickStep] = useState("");
  const [quickDeadline, setQuickDeadline] = useState("");
  const [editingDeadlineTaskId, setEditingDeadlineTaskId] = useState<
    string | null
  >(null);

  const canAddToday = todayTasks.length < 3;

  const handleQuickCreate = async (e: FormEvent) => {
    e.preventDefault();
    const title = quickTitle.trim();
    if (!title) return;
    const step = quickStep.trim() || `Open "${title}" and work for 5 minutes`;
    const created = await createTask({
      title,
      firstStep: step,
      focusToday: canAddToday,
      deadline: quickDeadline || null,
    });
    if (created) {
      setQuickTitle("");
      setQuickStep("");
      setQuickDeadline("");
    }
  };

  const handleInlineDeadlineChange = async (task: Task, value: string) => {
    await updateTask({
      id: task.id,
      title: task.title,
      firstStep: task.firstStep,
      deadline: value.trim() ? value.trim() : null,
      resourceType: task.resourceType,
      pdfPath: task.pdfPath,
      pdfPaths: task.resourceType === "pdf" ? task.pdfs.map((p) => p.path) : undefined,
      youtubeUrl: task.youtubeUrl,
    });
    setEditingDeadlineTaskId(null);
  };

  return (
    <PageShell
      title="Today"
      subtitle={`${formatTodayHeader(todayDate)} · ${todayTasks.length} of 3 focus slots`}
      actions={
        <button
          type="button"
          onClick={() => openCreateTaskModal(canAddToday)}
          className="inline-flex items-center gap-1.5 rounded-md bg-accent px-3 py-1.5 text-[13px] font-medium text-accent-ink transition-colors hover:bg-accent-hover"
        >
          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
          New task
        </button>
      }
    >
      {/* Section 1: Focus Today (Max 3) */}
      <section aria-labelledby="focus-today-heading" className="mb-9">
        <div className="mb-2.5 flex items-center justify-between">
          <h2
            id="focus-today-heading"
            className="text-[13px] font-semibold text-ink"
          >
            Focus today
          </h2>
          <span className="text-[12px] tabular-nums text-ink-faint">
            {todayTasks.length}/3
          </span>
        </div>

        {todayTasks.length === 0 ? (
          <div className="rounded-lg border border-dashed border-line px-5 py-7 text-center">
            <p className="text-[13.5px] text-ink-muted">
              Pick up to 3 tasks to protect your attention today.
            </p>
            <button
              type="button"
              onClick={() => openCreateTaskModal(true)}
              className="mt-3 inline-flex items-center gap-1.5 rounded-md border border-line bg-surface px-3 py-1.5 text-[13px] text-ink transition-colors hover:bg-surface-hover"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              Add focus task
            </button>
          </div>
        ) : (
          <ul className="divide-y divide-line border-y border-line">
            {todayTasks.map((task) => (
              <li
                key={task.id}
                className="group flex flex-wrap items-center justify-between gap-3 py-3 transition-colors hover:bg-surface/60 sm:flex-nowrap sm:px-2"
              >
                <div className="flex min-w-0 flex-1 items-start gap-3">
                  <button
                    type="button"
                    onClick={() => void toggleTaskComplete(task.id)}
                    aria-label={`Mark "${task.title}" complete`}
                    className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded border border-line-strong text-transparent transition-colors hover:border-accent"
                  >
                    <Check className="h-3 w-3" aria-hidden="true" />
                  </button>

                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="truncate text-[14.5px] font-medium text-ink">
                        {task.title}
                      </span>
                      {task.deadline && (
                        <DeadlineBadge
                          deadline={task.deadline}
                          todayDate={todayDate}
                          compact
                        />
                      )}
                    </div>
                    <p className="mt-0.5 truncate text-[12.5px] text-ink-muted">
                      First step: {task.firstStep}
                    </p>
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-1.5">
                  {task.resourceType !== "none" && (
                    <button
                      type="button"
                      onClick={() => openTaskInStudy(task)}
                      className="inline-flex items-center gap-1 rounded-md border border-line bg-surface px-2 py-1 text-[12px] text-ink-muted transition-colors hover:bg-surface-hover hover:text-ink"
                    >
                      {task.resourceType === "pdf" ? (
                        <FileText className="h-3.5 w-3.5" aria-hidden="true" />
                      ) : (
                        <PlayCircle className="h-3.5 w-3.5" aria-hidden="true" />
                      )}
                      <span>
                        {task.resourceType === "pdf"
                          ? task.pdfs.length > 1
                            ? `${task.pdfs.length} PDFs`
                            : "PDF"
                          : "Video"}
                      </span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => openTaskInFocus(task)}
                    className="inline-flex items-center gap-1 rounded-md bg-accent px-2.5 py-1 text-[12.5px] font-medium text-accent-ink transition-colors hover:bg-accent-hover"
                  >
                    <Play className="h-3 w-3 fill-current" aria-hidden="true" />
                    Focus
                  </button>

                  <button
                    type="button"
                    onClick={() => void setTaskFocus(task.id, false)}
                    title="Move back to backlog"
                    aria-label={`Remove "${task.title}" from Today`}
                    className="rounded-md p-1.5 text-ink-faint opacity-70 transition-opacity hover:bg-surface-hover hover:text-ink group-hover:opacity-100"
                  >
                    <X className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => openEditTaskModal(task)}
                    title="Edit task"
                    aria-label={`Edit "${task.title}"`}
                    className="rounded-md p-1.5 text-ink-faint opacity-70 transition-opacity hover:bg-surface-hover hover:text-ink group-hover:opacity-100"
                  >
                    <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => void deleteTask(task.id)}
                    title="Delete task"
                    aria-label={`Delete "${task.title}"`}
                    className="rounded-md p-1.5 text-ink-faint opacity-70 transition-opacity hover:bg-danger/15 hover:text-danger group-hover:opacity-100"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* Section 2: Structured Backlog Property Table (Notion-style) */}
      <section aria-labelledby="backlog-heading" className="mb-8">
        <div className="mb-2.5 flex items-center justify-between">
          <h2
            id="backlog-heading"
            className="text-[13px] font-semibold text-ink"
          >
            Task backlog
          </h2>
          <span className="text-[12px] tabular-nums text-ink-faint">
            {backlogTasks.length} waiting
          </span>
        </div>

        <div
          tabIndex={0}
          role="region"
          aria-labelledby="backlog-heading"
          className="notion-table-wrap rounded-lg border border-line"
        >
          <table className="w-full border-collapse text-left text-[13px]">
            <thead>
              <tr className="border-b border-line bg-surface/60 text-[12px] font-medium text-ink-muted">
                <th className="w-[30%] px-3 py-2 font-medium">Task</th>
                <th className="w-[28%] px-3 py-2 font-medium">First step</th>
                <th className="w-[16%] px-3 py-2 font-medium">Deadline</th>
                <th className="w-[10%] px-3 py-2 font-medium">Material</th>
                <th className="w-[16%] px-3 py-2 text-right font-medium">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {backlogTasks.length === 0 ? (
                <tr>
                  <td
                    colSpan={5}
                    className="px-3 py-5 text-center text-[13px] text-ink-faint"
                  >
                    Backlog is clear. Add tasks below whenever they come up.
                  </td>
                </tr>
              ) : (
                backlogTasks.map((task) => {
                  const isEditingDate = editingDeadlineTaskId === task.id;
                  return (
                    <tr
                      key={task.id}
                      className="group transition-colors hover:bg-surface/50"
                    >
                      <td className="px-3 py-2.5 align-middle">
                        <div className="flex items-center gap-2.5">
                          <button
                            type="button"
                            onClick={() => void toggleTaskComplete(task.id)}
                            aria-label={`Mark "${task.title}" complete`}
                            className="flex h-4 w-4 shrink-0 items-center justify-center rounded border border-line-strong text-transparent hover:border-accent"
                          >
                            <Check className="h-3 w-3" aria-hidden="true" />
                          </button>
                          <span className="truncate font-medium text-ink">
                            {task.title}
                          </span>
                        </div>
                      </td>
                      <td className="max-w-[240px] truncate px-3 py-2.5 align-middle text-ink-muted">
                        {task.firstStep}
                      </td>
                      <td className="px-3 py-2.5 align-middle">
                        {isEditingDate ? (
                          <div className="flex items-center gap-1">
                            <input
                              type="date"
                              defaultValue={task.deadline ?? ""}
                              autoFocus
                              aria-label={`Deadline for ${task.title}`}
                              onChange={(e) =>
                                void handleInlineDeadlineChange(
                                  task,
                                  e.target.value
                                )
                              }
                              onBlur={() => setEditingDeadlineTaskId(null)}
                              className="w-[132px] rounded border border-accent bg-canvas px-1.5 py-0.5 text-[12px] text-ink"
                            />
                            {task.deadline && (
                              <button
                                type="button"
                                onMouseDown={(e) => e.preventDefault()}
                                onClick={() =>
                                  void handleInlineDeadlineChange(task, "")
                                }
                                aria-label={`Clear deadline for ${task.title}`}
                                className="rounded p-0.5 text-ink-muted hover:text-ink"
                              >
                                <X className="h-3 w-3" aria-hidden="true" />
                              </button>
                            )}
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setEditingDeadlineTaskId(task.id)}
                            className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-left transition-colors hover:bg-surface-hover"
                          >
                            {task.deadline ? (
                              <DeadlineBadge
                                deadline={task.deadline}
                                todayDate={todayDate}
                                compact
                              />
                            ) : (
                              <span className="inline-flex items-center gap-1 text-[12px] text-ink-faint">
                                <Calendar
                                  className="h-3 w-3"
                                  aria-hidden="true"
                                />
                                Set date
                              </span>
                            )}
                          </button>
                        )}
                      </td>
                      <td className="px-3 py-2.5 align-middle">
                        {task.resourceType === "none" ? (
                          <span className="text-[12px] text-ink-faint">—</span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => openTaskInStudy(task)}
                            className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[12px] text-ink-muted hover:bg-surface-hover hover:text-ink"
                          >
                            {task.resourceType === "pdf"
                              ? task.pdfs.length > 1
                                ? `${task.pdfs.length} PDFs`
                                : "PDF"
                              : "YouTube"}
                            <ArrowUpRight
                              className="h-3 w-3"
                              aria-hidden="true"
                            />
                          </button>
                        )}
                      </td>
                      <td className="px-3 py-2.5 text-right align-middle">
                        <div className="inline-flex items-center justify-end gap-1">
                          <button
                            type="button"
                            disabled={!canAddToday}
                            onClick={() => void setTaskFocus(task.id, true)}
                            title={
                              canAddToday
                                ? "Pick for Today"
                                : "Today already has 3 focus tasks"
                            }
                            className="whitespace-nowrap rounded px-2 py-0.5 text-[12px] font-medium text-accent hover:bg-accent-subtle disabled:cursor-not-allowed disabled:opacity-40"
                          >
                            + Today
                          </button>
                          <button
                            type="button"
                            onClick={() => openEditTaskModal(task)}
                            aria-label={`Edit "${task.title}"`}
                            className="rounded p-1 text-ink-faint hover:bg-surface-hover hover:text-ink"
                          >
                            <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            onClick={() => void deleteTask(task.id)}
                            aria-label={`Delete "${task.title}"`}
                            className="rounded p-1 text-ink-faint hover:bg-danger/15 hover:text-danger"
                          >
                            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>

          {/* Notion-style inline quick-add footer row */}
          <form
            onSubmit={(e) => void handleQuickCreate(e)}
            className="flex flex-wrap items-center gap-2 border-t border-line bg-surface/35 px-3 py-2"
          >
            <Plus
              className="h-3.5 w-3.5 shrink-0 text-ink-faint"
              aria-hidden="true"
            />
            <input
              type="text"
              value={quickTitle}
              onChange={(e) => setQuickTitle(e.target.value)}
              placeholder="Quick add task..."
              aria-label="Quick add task title"
              className="min-w-[160px] flex-1 bg-transparent text-[13px] text-ink placeholder:text-ink-faint focus:outline-none"
            />
            <input
              type="text"
              value={quickStep}
              onChange={(e) => setQuickStep(e.target.value)}
              placeholder="First step (optional)"
              aria-label="Quick add first step"
              className="min-w-[150px] flex-1 bg-transparent text-[13px] text-ink-muted placeholder:text-ink-faint focus:outline-none"
            />
            <input
              type="date"
              value={quickDeadline}
              onChange={(e) => setQuickDeadline(e.target.value)}
              aria-label="Quick add deadline"
              className="rounded border border-line bg-canvas px-2 py-0.5 text-[12px] text-ink-muted"
            />
            <button
              type="submit"
              disabled={!quickTitle.trim()}
              className="rounded-md bg-surface-hover px-2.5 py-1 text-[12px] font-medium text-ink transition-colors hover:bg-line-strong disabled:opacity-40"
            >
              Add
            </button>
          </form>
        </div>
      </section>

      {/* Section 3: Completed Tasks Disclosure */}
      {completedTasks.length > 0 && (
        <details className="group border-t border-line pt-4">
          <summary className="cursor-pointer list-none text-[13px] font-medium text-ink-muted hover:text-ink">
            Completed ({completedTasks.length})
          </summary>
          <ul className="mt-2.5 divide-y divide-line">
            {completedTasks.map((task) => (
              <li
                key={task.id}
                className="flex items-center justify-between gap-3 py-2 text-[13px]"
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => void toggleTaskComplete(task.id)}
                    aria-label={`Mark "${task.title}" incomplete`}
                    className="flex h-4 w-4 shrink-0 items-center justify-center rounded border border-sage bg-sage text-white"
                  >
                    <Check className="h-3 w-3" aria-hidden="true" />
                  </button>
                  <span className="truncate text-ink-faint line-through">
                    {task.title}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => void deleteTask(task.id)}
                  aria-label={`Delete "${task.title}"`}
                  className="rounded p-1 text-ink-faint hover:bg-danger/15 hover:text-danger"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>
        </details>
      )}
    </PageShell>
  );
}
