import { useEffect, useState, type FormEvent } from "react";
import {
  ArrowRight,
  Calendar,
  Check,
  Pencil,
  Plus,
  Trash2,
  X,
} from "lucide-react";
import {
  describePlanPace,
  formatDateRange,
  formatShortDate,
} from "../../lib/plans";
import { useWorkspace } from "../../store/WorkspaceContext";
import { DeadlineBadge } from "../../ui/DeadlineBadge";
import { Dialog } from "../../ui/Dialog";
import { PageShell } from "../../ui/PageShell";
import { DeadlineCalendar } from "./DeadlineCalendar";
import type { StudyPlanWithTopics } from "../../types/models";

type EditingTopicField = { topicId: string; field: "start" | "deadline" } | null;

export function PlansPage() {
  const {
    todayDate,
    studyPlans,
    tasks,
    createStudyPlan,
    updateStudyPlan,
    deleteStudyPlan,
    addStudyTopics,
    toggleStudyTopic,
    setStudyTopicDates,
    deleteStudyTopic,
    sendTopicToToday,
  } = useWorkspace();

  const [selectedPlanId, setSelectedPlanId] = useState<string | null>(null);
  const [planModalOpen, setPlanModalOpen] = useState(false);
  const [editingPlan, setEditingPlan] = useState<StudyPlanWithTopics | null>(
    null
  );

  // Plan modal fields
  const [planTitle, setPlanTitle] = useState("");
  const [planStartDate, setPlanStartDate] = useState("");
  const [planDeadline, setPlanDeadline] = useState("");
  const [planNotes, setPlanNotes] = useState("");
  const [initialTopicsText, setInitialTopicsText] = useState("");
  const [planDateError, setPlanDateError] = useState<string | null>(null);

  // Quick topic add
  const [newTopicsText, setNewTopicsText] = useState("");
  const [editingTopicField, setEditingTopicField] =
    useState<EditingTopicField>(null);
  const [sendingTopicId, setSendingTopicId] = useState<string | null>(null);
  const [sendFirstStep, setSendFirstStep] = useState("");

  const activePlan =
    studyPlans.find((p) => p.id === selectedPlanId) ?? studyPlans[0] ?? null;

  useEffect(() => {
    if (!selectedPlanId && studyPlans[0]) {
      setSelectedPlanId(studyPlans[0].id);
    }
  }, [selectedPlanId, studyPlans]);

  const openCreatePlan = () => {
    setEditingPlan(null);
    setPlanTitle("");
    setPlanStartDate("");
    setPlanDeadline("");
    setPlanNotes("");
    setInitialTopicsText("");
    setPlanDateError(null);
    setPlanModalOpen(true);
  };

  const openEditPlan = (plan: StudyPlanWithTopics) => {
    setEditingPlan(plan);
    setPlanTitle(plan.title);
    setPlanStartDate(plan.startDate ?? "");
    setPlanDeadline(plan.deadline ?? "");
    setPlanNotes(plan.notes ?? "");
    setInitialTopicsText("");
    setPlanDateError(null);
    setPlanModalOpen(true);
  };

  const handleSavePlan = async (e: FormEvent) => {
    e.preventDefault();
    const title = planTitle.trim();
    if (!title) return;
    if (planStartDate && planDeadline && planStartDate > planDeadline) {
      setPlanDateError("Start date cannot be after the deadline.");
      return;
    }
    setPlanDateError(null);

    if (editingPlan) {
      await updateStudyPlan({
        id: editingPlan.id,
        title,
        startDate: planStartDate || null,
        deadline: planDeadline || null,
        notes: planNotes.trim() || null,
      });
    } else {
      const topics = initialTopicsText
        .split("\n")
        .map((l) => l.trim())
        .filter(Boolean);
      const created = await createStudyPlan({
        title,
        startDate: planStartDate || null,
        deadline: planDeadline || null,
        notes: planNotes.trim() || null,
        initialTopics: topics,
      });
      if (created) setSelectedPlanId(created.id);
    }
    setPlanModalOpen(false);
  };

  const handleAddTopics = async (e: FormEvent) => {
    e.preventDefault();
    if (!activePlan) return;
    const titles = newTopicsText
      .split("\n")
      .map((l) => l.trim())
      .filter(Boolean);
    if (titles.length === 0) return;
    await addStudyTopics(activePlan.id, titles);
    setNewTopicsText("");
  };

  const handleConfirmSendToToday = async (topicId: string) => {
    const step = sendFirstStep.trim();
    if (!step) return;
    const ok = await sendTopicToToday(topicId, step);
    if (ok) {
      setSendingTopicId(null);
      setSendFirstStep("");
    }
  };

  const completedCount = activePlan
    ? activePlan.topics.filter((t) => t.completed).length
    : 0;
  const totalCount = activePlan ? activePlan.topics.length : 0;
  const progressPct =
    totalCount > 0 ? Math.round((completedCount / totalCount) * 100) : 0;
  const planRangeLabel = activePlan
    ? formatDateRange(activePlan.startDate, activePlan.deadline)
    : null;

  return (
    <PageShell
      title="Study Plans"
      subtitle="Plan multi-day subjects with start dates, deadlines, and topic schedules."
      wide
      actions={
        <button
          type="button"
          onClick={openCreatePlan}
          className="inline-flex items-center gap-1.5 rounded-md bg-accent px-3 py-1.5 text-[13px] font-medium text-accent-ink hover:bg-accent-hover"
        >
          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
          New plan
        </button>
      }
    >
      <div className="grid grid-cols-1 gap-8 lg:grid-cols-[minmax(0,1fr)_276px]">
        {/* Left: Active Study Plan Workspace */}
        <div className="min-w-0">
          {studyPlans.length === 0 ? (
            <div className="rounded-lg border border-dashed border-line px-6 py-10 text-center">
              <p className="text-[14px] text-ink-muted">
                Create a study plan for an exam, course, or project to map out start dates, topics, and deadlines across days.
              </p>
              <button
                type="button"
                onClick={openCreatePlan}
                className="mt-4 inline-flex items-center gap-1.5 rounded-md bg-accent px-3.5 py-1.5 text-[13px] font-medium text-accent-ink hover:bg-accent-hover"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                Create your first plan
              </button>
            </div>
          ) : (
            <>
              {/* Plan switcher tabs */}
              <div
                role="tablist"
                aria-label="Study plans"
                className="mb-5 flex flex-wrap items-center gap-1 border-b border-line pb-2"
              >
                {studyPlans.map((plan) => {
                  const selected = plan.id === activePlan?.id;
                  return (
                    <button
                      key={plan.id}
                      type="button"
                      role="tab"
                      aria-selected={selected}
                      onClick={() => setSelectedPlanId(plan.id)}
                      className={`rounded-md px-3 py-1.5 text-[13px] ${
                        selected
                          ? "bg-surface-hover font-medium text-ink"
                          : "text-ink-muted hover:bg-surface/70 hover:text-ink"
                      }`}
                    >
                      {plan.title}
                    </button>
                  );
                })}
              </div>

              {activePlan && (
                <div>
                  {/* Active plan header */}
                  <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2.5">
                        <h2 className="text-[19px] font-semibold tracking-tight text-ink">
                          {activePlan.title}
                        </h2>
                        {planRangeLabel && (
                          <span className="rounded bg-surface px-2 py-0.5 text-[12px] tabular-nums text-ink-muted">
                            {planRangeLabel}
                          </span>
                        )}
                      </div>
                      <p className="mt-1 text-[12.5px] text-ink-muted">
                        {describePlanPace(
                          totalCount - completedCount,
                          activePlan.deadline,
                          todayDate,
                          activePlan.startDate
                        )}
                      </p>
                      {activePlan.notes && (
                        <p className="mt-2 text-[13px] text-ink-muted">
                          {activePlan.notes}
                        </p>
                      )}
                    </div>

                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => openEditPlan(activePlan)}
                        aria-label={`Edit plan "${activePlan.title}"`}
                        className="rounded-md p-1.5 text-ink-muted hover:bg-surface-hover hover:text-ink"
                      >
                        <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void deleteStudyPlan(activePlan.id)}
                        aria-label={`Delete plan "${activePlan.title}"`}
                        className="rounded-md p-1.5 text-ink-muted hover:bg-danger/15 hover:text-danger"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  </div>

                  {/* Calm minimal progress bar */}
                  <div className="mb-5 flex items-center gap-3">
                    <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-surface-hover">
                      <div
                        className="h-full rounded-full bg-sage transition-all"
                        style={{ width: `${progressPct}%` }}
                      />
                    </div>
                    <span className="text-[12px] tabular-nums text-ink-muted">
                      {completedCount}/{totalCount} topics
                    </span>
                  </div>

                  {/* Structured Topic Table */}
                  <div
                    tabIndex={0}
                    role="region"
                    aria-label={`${activePlan.title} topics`}
                    className="notion-table-wrap rounded-lg border border-line"
                  >
                    <table className="w-full border-collapse text-left text-[13px]">
                      <thead>
                        <tr className="border-b border-line bg-surface/60 text-[12px] text-ink-muted">
                          <th className="w-[44%] px-3 py-2 font-medium">
                            Topic
                          </th>
                          <th className="w-[18%] px-3 py-2 font-medium">
                            Start
                          </th>
                          <th className="w-[18%] px-3 py-2 font-medium">
                            Deadline
                          </th>
                          <th className="w-[20%] px-3 py-2 text-right font-medium">
                            Actions
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-line">
                        {activePlan.topics.length === 0 ? (
                          <tr>
                            <td
                              colSpan={4}
                              className="px-3 py-6 text-center text-[13px] text-ink-faint"
                            >
                              Add syllabus chapters or topics below.
                            </td>
                          </tr>
                        ) : (
                          activePlan.topics.map((topic) => {
                            const isEditingStart =
                              editingTopicField?.topicId === topic.id &&
                              editingTopicField.field === "start";
                            const isEditingDeadline =
                              editingTopicField?.topicId === topic.id &&
                              editingTopicField.field === "deadline";
                            const isSending = sendingTopicId === topic.id;

                            return (
                              <tr
                                key={topic.id}
                                className="group transition-colors hover:bg-surface/45"
                              >
                                <td className="px-3 py-2.5 align-top">
                                  <div className="flex items-start gap-2.5">
                                    <button
                                      type="button"
                                      onClick={() =>
                                        void toggleStudyTopic(topic.id)
                                      }
                                      aria-label={`Toggle "${topic.title}"`}
                                      className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded border transition-colors ${
                                        topic.completed
                                          ? "border-sage bg-sage text-white"
                                          : "border-line-strong text-transparent hover:border-accent"
                                      }`}
                                    >
                                      <Check
                                        className="h-3 w-3"
                                        aria-hidden="true"
                                      />
                                    </button>
                                    <div className="min-w-0 flex-1">
                                      <span
                                        className={
                                          topic.completed
                                            ? "text-ink-faint line-through"
                                            : "text-ink"
                                        }
                                      >
                                        {topic.title}
                                      </span>

                                      {isSending && (
                                        <form
                                          onSubmit={(e) => {
                                            e.preventDefault();
                                            void handleConfirmSendToToday(
                                              topic.id
                                            );
                                          }}
                                          className="mt-2 flex flex-wrap items-center gap-1.5"
                                        >
                                          <input
                                            type="text"
                                            value={sendFirstStep}
                                            onChange={(e) =>
                                              setSendFirstStep(e.target.value)
                                            }
                                            placeholder="First tiny step..."
                                            autoFocus
                                            className="min-w-[160px] flex-1 rounded border border-accent bg-canvas px-2 py-1 text-[12.5px] text-ink"
                                          />
                                          <button
                                            type="submit"
                                            disabled={!sendFirstStep.trim()}
                                            className="rounded bg-accent px-2.5 py-1 text-[12px] font-medium text-accent-ink hover:bg-accent-hover disabled:opacity-40"
                                          >
                                            Send
                                          </button>
                                          <button
                                            type="button"
                                            onClick={() => {
                                              setSendingTopicId(null);
                                              setSendFirstStep("");
                                            }}
                                            className="rounded px-2 py-1 text-[12px] text-ink-muted hover:bg-surface-hover"
                                          >
                                            Cancel
                                          </button>
                                        </form>
                                      )}
                                    </div>
                                  </div>
                                </td>

                                {/* Topic Start Date Cell */}
                                <td className="px-3 py-2.5 align-top">
                                  {isEditingStart ? (
                                    <div className="flex items-center gap-1">
                                      <input
                                        type="date"
                                        defaultValue={topic.startDate ?? ""}
                                        max={topic.deadline ?? undefined}
                                        autoFocus
                                        aria-label={`Start date for ${topic.title}`}
                                        onChange={(e) => {
                                          void setStudyTopicDates(
                                            topic.id,
                                            e.target.value || null,
                                            topic.deadline
                                          );
                                          setEditingTopicField(null);
                                        }}
                                        onBlur={() =>
                                          setEditingTopicField(null)
                                        }
                                        className="w-[126px] rounded border border-accent bg-canvas px-1.5 py-0.5 text-[12px] text-ink"
                                      />
                                      {topic.startDate && (
                                        <button
                                          type="button"
                                          onMouseDown={(e) => e.preventDefault()}
                                          onClick={() => {
                                            void setStudyTopicDates(
                                              topic.id,
                                              null,
                                              topic.deadline
                                            );
                                            setEditingTopicField(null);
                                          }}
                                          aria-label={`Clear start date for ${topic.title}`}
                                          className="rounded p-0.5 text-ink-muted hover:text-ink"
                                        >
                                          <X className="h-3 w-3" />
                                        </button>
                                      )}
                                    </div>
                                  ) : (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setEditingTopicField({
                                          topicId: topic.id,
                                          field: "start",
                                        })
                                      }
                                      className="inline-flex items-center gap-1 whitespace-nowrap rounded px-1.5 py-0.5 hover:bg-surface-hover"
                                    >
                                      {topic.startDate ? (
                                        <span className="text-[12px] tabular-nums text-ink-muted">
                                          {formatShortDate(topic.startDate)}
                                        </span>
                                      ) : (
                                        <span className="inline-flex items-center gap-1 text-[12px] text-ink-faint">
                                          <Calendar
                                            className="h-3 w-3"
                                            aria-hidden="true"
                                          />
                                          Start
                                        </span>
                                      )}
                                    </button>
                                  )}
                                </td>

                                {/* Topic Deadline Cell */}
                                <td className="px-3 py-2.5 align-top">
                                  {isEditingDeadline ? (
                                    <div className="flex items-center gap-1">
                                      <input
                                        type="date"
                                        defaultValue={topic.deadline ?? ""}
                                        min={topic.startDate ?? undefined}
                                        autoFocus
                                        aria-label={`Deadline for ${topic.title}`}
                                        onChange={(e) => {
                                          void setStudyTopicDates(
                                            topic.id,
                                            topic.startDate,
                                            e.target.value || null
                                          );
                                          setEditingTopicField(null);
                                        }}
                                        onBlur={() =>
                                          setEditingTopicField(null)
                                        }
                                        className="w-[126px] rounded border border-accent bg-canvas px-1.5 py-0.5 text-[12px] text-ink"
                                      />
                                      {topic.deadline && (
                                        <button
                                          type="button"
                                          onMouseDown={(e) => e.preventDefault()}
                                          onClick={() => {
                                            void setStudyTopicDates(
                                              topic.id,
                                              topic.startDate,
                                              null
                                            );
                                            setEditingTopicField(null);
                                          }}
                                          aria-label={`Clear deadline for ${topic.title}`}
                                          className="rounded p-0.5 text-ink-muted hover:text-ink"
                                        >
                                          <X className="h-3 w-3" />
                                        </button>
                                      )}
                                    </div>
                                  ) : (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setEditingTopicField({
                                          topicId: topic.id,
                                          field: "deadline",
                                        })
                                      }
                                      className="inline-flex items-center gap-1 whitespace-nowrap rounded px-1.5 py-0.5 hover:bg-surface-hover"
                                    >
                                      {topic.deadline ? (
                                        <DeadlineBadge
                                          deadline={topic.deadline}
                                          todayDate={todayDate}
                                          compact
                                        />
                                      ) : (
                                        <span className="inline-flex items-center gap-1 text-[12px] text-ink-faint">
                                          <Calendar
                                            className="h-3 w-3"
                                            aria-hidden="true"
                                          />
                                          Due
                                        </span>
                                      )}
                                    </button>
                                  )}
                                </td>

                                <td className="px-3 py-2.5 text-right align-top">
                                  <div className="inline-flex items-center justify-end gap-1">
                                    {!topic.completed && (
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setSendingTopicId(topic.id);
                                          setSendFirstStep(
                                            `Open notes for ${topic.title}`
                                          );
                                        }}
                                        className="inline-flex items-center gap-0.5 whitespace-nowrap rounded px-2 py-0.5 text-[12px] font-medium text-accent hover:bg-accent-subtle"
                                      >
                                        Today
                                        <ArrowRight
                                          className="h-3 w-3"
                                          aria-hidden="true"
                                        />
                                      </button>
                                    )}
                                    <button
                                      type="button"
                                      onClick={() =>
                                        void deleteStudyTopic(topic.id)
                                      }
                                      aria-label={`Delete topic "${topic.title}"`}
                                      className="rounded p-1 text-ink-faint hover:bg-danger/15 hover:text-danger"
                                    >
                                      <Trash2
                                        className="h-3.5 w-3.5"
                                        aria-hidden="true"
                                      />
                                    </button>
                                  </div>
                                </td>
                              </tr>
                            );
                          })
                        )}
                      </tbody>
                    </table>

                    {/* Add topics footer */}
                    <form
                      onSubmit={(e) => void handleAddTopics(e)}
                      className="flex items-start gap-2 border-t border-line bg-surface/35 px-3 py-2"
                    >
                      <Plus
                        className="mt-1 h-3.5 w-3.5 shrink-0 text-ink-faint"
                        aria-hidden="true"
                      />
                      <textarea
                        rows={1}
                        value={newTopicsText}
                        onChange={(e) => setNewTopicsText(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" && !e.shiftKey) {
                            e.preventDefault();
                            void handleAddTopics(e);
                          }
                        }}
                        placeholder="Add topic (Enter to add, Shift+Enter for multiple lines)..."
                        aria-label="Add study topics"
                        className="min-h-[26px] flex-1 resize-none bg-transparent text-[13px] text-ink placeholder:text-ink-faint focus:outline-none"
                      />
                      <button
                        type="submit"
                        disabled={!newTopicsText.trim()}
                        className="rounded-md bg-surface-hover px-2.5 py-1 text-[12px] font-medium text-ink hover:bg-line-strong disabled:opacity-40"
                      >
                        Add
                      </button>
                    </form>
                  </div>
                </div>
              )}
            </>
          )}
        </div>

        {/* Right: Minimal Calendar & Upcoming Schedule */}
        <DeadlineCalendar
          todayDate={todayDate}
          plans={studyPlans}
          tasks={tasks}
        />
      </div>

      {/* Create / Edit Plan Dialog */}
      <Dialog
        open={planModalOpen}
        onClose={() => setPlanModalOpen(false)}
        title={editingPlan ? "Edit study plan" : "New study plan"}
        maxWidthClass="max-w-md"
      >
        <form
          noValidate
          onSubmit={(e) => void handleSavePlan(e)}
          className="space-y-3.5"
        >
          {planDateError && (
            <p
              role="alert"
              className="rounded-md bg-danger/12 px-3 py-2 text-[12.5px] text-danger"
            >
              {planDateError}
            </p>
          )}

          <div>
            <label
              htmlFor="plan-title-input"
              className="mb-1 block text-[12.5px] font-medium text-ink-muted"
            >
              Plan title
            </label>
            <input
              id="plan-title-input"
              type="text"
              value={planTitle}
              onChange={(e) => setPlanTitle(e.target.value)}
              placeholder="e.g. Operating Systems Midterm"
              autoFocus
              className="w-full rounded-md border border-line bg-canvas px-3 py-2 text-[13.5px] text-ink placeholder:text-ink-faint"
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="plan-start-input"
                className="mb-1 block text-[12.5px] font-medium text-ink-muted"
              >
                Start date (optional)
              </label>
              <div className="flex items-center gap-1">
                <input
                  id="plan-start-input"
                  type="date"
                  value={planStartDate}
                  max={planDeadline || undefined}
                  onChange={(e) => {
                    setPlanStartDate(e.target.value);
                    setPlanDateError(null);
                  }}
                  className="w-full rounded-md border border-line bg-canvas px-2.5 py-1.5 text-[13px] text-ink"
                />
                {planStartDate && (
                  <button
                    type="button"
                    onClick={() => setPlanStartDate("")}
                    aria-label="Clear plan start date"
                    className="rounded p-1.5 text-ink-muted hover:bg-surface-hover"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            </div>

            <div>
              <label
                htmlFor="plan-deadline-input"
                className="mb-1 block text-[12.5px] font-medium text-ink-muted"
              >
                Deadline (optional)
              </label>
              <div className="flex items-center gap-1">
                <input
                  id="plan-deadline-input"
                  type="date"
                  value={planDeadline}
                  min={planStartDate || undefined}
                  onChange={(e) => {
                    setPlanDeadline(e.target.value);
                    setPlanDateError(null);
                  }}
                  className="w-full rounded-md border border-line bg-canvas px-2.5 py-1.5 text-[13px] text-ink"
                />
                {planDeadline && (
                  <button
                    type="button"
                    onClick={() => setPlanDeadline("")}
                    aria-label="Clear plan deadline"
                    className="rounded p-1.5 text-ink-muted hover:bg-surface-hover"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            </div>
          </div>

          <div>
            <label
              htmlFor="plan-notes-input"
              className="mb-1 block text-[12.5px] font-medium text-ink-muted"
            >
              Notes (optional)
            </label>
            <textarea
              id="plan-notes-input"
              rows={2}
              value={planNotes}
              onChange={(e) => setPlanNotes(e.target.value)}
              placeholder="Exam scope, textbook chapters, or goals..."
              className="w-full rounded-md border border-line bg-canvas px-3 py-2 text-[13px] text-ink placeholder:text-ink-faint"
            />
          </div>

          {!editingPlan && (
            <div>
              <label
                htmlFor="plan-topics-input"
                className="mb-1 block text-[12.5px] font-medium text-ink-muted"
              >
                Initial topics (one per line, optional)
              </label>
              <textarea
                id="plan-topics-input"
                rows={4}
                value={initialTopicsText}
                onChange={(e) => setInitialTopicsText(e.target.value)}
                placeholder={"Processes & Threads\nCPU Scheduling\nVirtual Memory"}
                className="w-full rounded-md border border-line bg-canvas px-3 py-2 text-[13px] text-ink placeholder:text-ink-faint"
              />
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setPlanModalOpen(false)}
              className="rounded-md px-3 py-1.5 text-[13px] text-ink-muted hover:bg-surface-hover hover:text-ink"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={!planTitle.trim()}
              className="rounded-md bg-accent px-4 py-1.5 text-[13px] font-medium text-accent-ink hover:bg-accent-hover disabled:opacity-40"
            >
              {editingPlan ? "Save" : "Create plan"}
            </button>
          </div>
        </form>
      </Dialog>
    </PageShell>
  );
}
