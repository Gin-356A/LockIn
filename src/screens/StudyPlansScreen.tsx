import { useMemo, useState, type FormEvent } from "react";
import {
  ArrowRight,
  CalendarDays,
  Check,
  ChevronLeft,
  ChevronRight,
  Pencil,
  Plus,
  Trash2,
} from "lucide-react";
import { ModalDialog } from "../components/ModalDialog";
import {
  buildMonthGrid,
  describeDeadline,
  describePlanPace,
  formatShortDate,
} from "../lib/plans";
import type {
  CreateStudyPlanInput,
  SendTopicResult,
  StudyPlanWithTopics,
  Task,
  UpdateStudyPlanInput,
} from "../types/models";

interface CalendarDeadlineEntry {
  key: string;
  kind: "plan" | "topic" | "task";
  title: string;
  subtitle: string;
  deadline: string;
  planId?: string;
}

function deadlineToneClass(
  tone: "overdue" | "today" | "soon" | "upcoming"
): string {
  if (tone === "overdue") return "text-danger";
  if (tone === "today") return "text-ink font-medium";
  if (tone === "soon") return "text-ink-muted";
  return "text-ink-faint";
}

interface StudyPlansScreenProps {
  todayDate: string;
  plans: StudyPlanWithTopics[];
  tasks: Task[];
  onCreatePlan: (input: CreateStudyPlanInput) => Promise<void>;
  onUpdatePlan: (input: UpdateStudyPlanInput) => Promise<void>;
  onDeletePlan: (planId: string) => Promise<void>;
  onAddTopics: (planId: string, titles: string[]) => Promise<void>;
  onToggleTopic: (topicId: string) => Promise<void>;
  onSetTopicDeadline: (
    topicId: string,
    deadline: string | null
  ) => Promise<void>;
  onDeleteTopic: (topicId: string) => Promise<void>;
  onSendTopicToToday: (
    topicId: string,
    firstStep: string
  ) => Promise<SendTopicResult>;
}

const WEEKDAYS = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"];

export function StudyPlansScreen({
  todayDate,
  plans,
  tasks,
  onCreatePlan,
  onUpdatePlan,
  onDeletePlan,
  onAddTopics,
  onToggleTopic,
  onSetTopicDeadline,
  onDeleteTopic,
  onSendTopicToToday,
}: StudyPlansScreenProps) {
  const [selectedPlanId, setSelectedPlanId] = useState<string | null>(
    plans[0]?.id ?? null
  );
  const [modalOpen, setModalOpen] = useState(false);
  const [editingPlan, setEditingPlan] = useState<StudyPlanWithTopics | null>(
    null
  );

  const [titleDraft, setTitleDraft] = useState("");
  const [deadlineDraft, setDeadlineDraft] = useState("");
  const [notesDraft, setNotesDraft] = useState("");
  const [initialTopicsDraft, setInitialTopicsDraft] = useState("");

  const [newTopicsText, setNewTopicsText] = useState("");
  const [sendingTopicId, setSendingTopicId] = useState<string | null>(null);
  const [firstStepDraft, setFirstStepDraft] = useState("");
  const [editingDeadlineTopicId, setEditingDeadlineTopicId] = useState<
    string | null
  >(null);
  const [topicDeadlineDraft, setTopicDeadlineDraft] = useState("");

  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // Calendar state
  const [todayY, todayM] = todayDate.split("-").map(Number);
  const [calYear, setCalYear] = useState(todayY || new Date().getFullYear());
  const [calMonth, setCalMonth] = useState(
    todayM ? todayM - 1 : new Date().getMonth()
  );
  const [selectedDate, setSelectedDate] = useState<string | null>(null);

  const activePlan =
    plans.find((p) => p.id === selectedPlanId) ?? plans[0] ?? null;

  const allDeadlineEntries = useMemo<CalendarDeadlineEntry[]>(() => {
    const entries: CalendarDeadlineEntry[] = [];

    for (const plan of plans) {
      const left = plan.topics.filter((t) => !t.completed).length;
      const isPlanFinished = plan.topics.length > 0 && left === 0;
      if (plan.deadline && !isPlanFinished) {
        entries.push({
          key: `plan:${plan.id}`,
          kind: "plan",
          title: plan.title,
          subtitle:
            plan.topics.length === 0
              ? "Study plan"
              : `${left} topic${left === 1 ? "" : "s"} left`,
          deadline: plan.deadline,
          planId: plan.id,
        });
      }
      for (const topic of plan.topics) {
        if (topic.deadline && !topic.completed) {
          entries.push({
            key: `topic:${topic.id}`,
            kind: "topic",
            title: topic.title,
            subtitle: plan.title,
            deadline: topic.deadline,
            planId: plan.id,
          });
        }
      }
    }

    for (const task of tasks) {
      if (task.deadline && task.status === "todo") {
        entries.push({
          key: `task:${task.id}`,
          kind: "task",
          title: task.title,
          subtitle: task.focusDate === todayDate ? "Today's Focus" : "Task",
          deadline: task.deadline,
        });
      }
    }

    return entries.sort((a, b) => a.deadline.localeCompare(b.deadline));
  }, [plans, tasks, todayDate]);

  const deadlineMap = useMemo(() => {
    const map = new Map<string, CalendarDeadlineEntry[]>();
    for (const entry of allDeadlineEntries) {
      const list = map.get(entry.deadline) ?? [];
      list.push(entry);
      map.set(entry.deadline, list);
    }
    return map;
  }, [allDeadlineEntries]);

  const monthCells = useMemo(
    () => buildMonthGrid(calYear, calMonth),
    [calYear, calMonth]
  );

  const monthLabel = new Date(calYear, calMonth, 1).toLocaleDateString(
    undefined,
    { month: "long", year: "numeric" }
  );

  const openNewPlanModal = () => {
    setEditingPlan(null);
    setTitleDraft("");
    setDeadlineDraft(selectedDate ?? "");
    setNotesDraft("");
    setInitialTopicsDraft("");
    setError(null);
    setModalOpen(true);
  };

  const openEditPlanModal = (plan: StudyPlanWithTopics) => {
    setEditingPlan(plan);
    setTitleDraft(plan.title);
    setDeadlineDraft(plan.deadline ?? "");
    setNotesDraft(plan.notes ?? "");
    setInitialTopicsDraft("");
    setError(null);
    setModalOpen(true);
  };

  const handleSavePlan = async (e: FormEvent) => {
    e.preventDefault();
    if (!titleDraft.trim()) {
      setError("Give your study plan a title.");
      return;
    }
    setSaving(true);
    setError(null);
    try {
      if (editingPlan) {
        await onUpdatePlan({
          id: editingPlan.id,
          title: titleDraft.trim(),
          deadline: deadlineDraft.trim() || null,
          notes: notesDraft.trim() || null,
        });
      } else {
        const lines = initialTopicsDraft
          .split(/\r?\n/)
          .map((l) => l.trim())
          .filter(Boolean);
        await onCreatePlan({
          title: titleDraft.trim(),
          deadline: deadlineDraft.trim() || null,
          notes: notesDraft.trim() || null,
          initialTopics: lines,
        });
      }
      setModalOpen(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setSaving(false);
    }
  };

  const handleAddTopics = async (e: FormEvent) => {
    e.preventDefault();
    if (!activePlan) return;
    const lines = newTopicsText
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    if (lines.length === 0) return;

    setSaving(true);
    setError(null);
    try {
      await onAddTopics(activePlan.id, lines);
      setNewTopicsText("");
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setSaving(false);
    }
  };

  const handleSaveTopicDeadline = async (
    e: FormEvent,
    topicId: string,
    overrideValue?: string | null
  ) => {
    e.preventDefault();
    setError(null);
    const nextVal =
      overrideValue !== undefined
        ? overrideValue
        : topicDeadlineDraft.trim() || null;
    try {
      await onSetTopicDeadline(topicId, nextVal);
      setEditingDeadlineTopicId(null);
      setTopicDeadlineDraft("");
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  };

  const handleSendTopic = async (e: FormEvent, topicId: string) => {
    e.preventDefault();
    const step = firstStepDraft.trim();
    if (!step) {
      setError("Enter a tiny 2-minute first step before sending to Today.");
      return;
    }
    try {
      const res = await onSendTopicToToday(topicId, step);
      setSendingTopicId(null);
      setFirstStepDraft("");
      setError(null);
      setFeedback(
        res.addedToToday
          ? `Added "${res.task.title}" to Today's Focus.`
          : `Added "${res.task.title}" to your task list (Today's 3 focus slots are full).`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  };

  const prevMonth = () => {
    if (calMonth === 0) {
      setCalMonth(11);
      setCalYear((y) => y - 1);
    } else {
      setCalMonth((m) => m - 1);
    }
  };

  const nextMonth = () => {
    if (calMonth === 11) {
      setCalMonth(0);
      setCalYear((y) => y + 1);
    } else {
      setCalMonth((m) => m + 1);
    }
  };

  const selectedDateEntries = selectedDate
    ? deadlineMap.get(selectedDate) ?? []
    : [];

  const displayedPlans = selectedDate
    ? plans.filter(
        (p) =>
          p.deadline === selectedDate ||
          p.topics.some((t) => !t.completed && t.deadline === selectedDate)
      )
    : plans;

  return (
    <div className="mx-auto max-w-5xl space-y-7">
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-line pb-5">
        <div>
          <h1 className="text-xl font-semibold tracking-[-0.025em] text-ink">
            Study Plans
          </h1>
          <p className="mt-0.5 text-xs text-ink-muted">
            Track syllabus topics, deadlines, and send any topic straight to Today.
          </p>
        </div>

        <button
          type="button"
          onClick={openNewPlanModal}
          className="inline-flex items-center gap-1.5 rounded-md bg-accent px-3.5 py-1.5 text-xs font-medium text-accent-ink transition hover:bg-accent-hover active:translate-y-px"
        >
          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
          New plan
        </button>
      </header>

      {feedback ? (
        <div
          role="status"
          className="flex items-center justify-between gap-3 rounded-lg border border-sage/35 bg-sage/10 px-4 py-2.5 text-xs text-ink"
        >
          <span>{feedback}</span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="text-ink-muted underline underline-offset-2 hover:text-ink"
          >
            Dismiss
          </button>
        </div>
      ) : null}

      {error ? (
        <div
          role="alert"
          className="rounded-lg border border-red-500/35 bg-red-500/10 px-4 py-2.5 text-xs text-danger"
        >
          {error}
        </div>
      ) : null}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1fr_18.5rem]">
        {/* Left: Plans + Active Plan Topics */}
        <div className="space-y-6">
          {plans.length === 0 ? (
            <div className="rounded-lg border border-dashed border-line-strong bg-surface/50 px-6 py-12 text-center">
              <CalendarDays className="mx-auto h-7 w-7 text-accent" />
              <p className="mt-3 text-sm font-medium text-ink">
                No study plans yet
              </p>
              <p className="mt-1 text-xs text-ink-muted">
                Create a plan for an exam, book, or course, paste your list of
                topics, and set a deadline.
              </p>
            </div>
          ) : (
            <>
              {/* Plan selector list */}
              <div className="space-y-2">
                {selectedDate ? (
                  <div className="flex items-center justify-between text-xs text-ink-muted">
                    <span>
                      Showing deadlines on{" "}
                      <strong className="text-ink">
                        {formatShortDate(selectedDate)}
                      </strong>
                    </span>
                    <button
                      type="button"
                      onClick={() => setSelectedDate(null)}
                      className="text-accent underline underline-offset-2"
                    >
                      Show all plans
                    </button>
                  </div>
                ) : null}

                {displayedPlans.length === 0 ? (
                  <p className="rounded-lg border border-line bg-surface p-4 text-xs text-ink-faint">
                    {selectedDateEntries.length > 0
                      ? "No study plans due on this date — see task deadlines on the right."
                      : "No study plan or topic deadlines on this date."}
                  </p>
                ) : (
                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                    {displayedPlans.map((plan) => {
                      const total = plan.topics.length;
                      const done = plan.topics.filter((t) => t.completed).length;
                      const remaining = total - done;
                      const pct =
                        total > 0 ? Math.round((done / total) * 100) : 0;
                      const selected = activePlan?.id === plan.id;

                      return (
                        <button
                          key={plan.id}
                          type="button"
                          onClick={() => setSelectedPlanId(plan.id)}
                          className={`rounded-lg border p-3.5 text-left transition ${
                            selected
                              ? "border-line-strong bg-surface-2"
                              : "border-line bg-surface hover:border-line-strong"
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <span className="text-sm font-semibold text-ink">
                              {plan.title}
                            </span>
                            {plan.deadline ? (
                              <span className="shrink-0 rounded bg-desk px-1.5 py-0.5 font-mono text-[10px] text-accent">
                                {formatShortDate(plan.deadline)}
                              </span>
                            ) : null}
                          </div>

                          <p className="mt-1.5 text-[11px] text-ink-muted">
                            {total === 0
                              ? "No topics added yet"
                              : describePlanPace(
                                  remaining,
                                  plan.deadline,
                                  todayDate
                                )}
                          </p>

                          <div className="mt-3 flex items-center gap-2">
                            <div className="h-1 flex-1 overflow-hidden rounded-full bg-line">
                              <div
                                className="h-full bg-sage transition-[width] duration-300"
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                            <span className="font-mono text-[10px] text-ink-faint tabular-nums">
                              {done}/{total}
                            </span>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Active Plan Topic Checklist */}
              {activePlan ? (
                <section className="rounded-lg border border-line bg-surface p-5 space-y-5">
                  <div className="flex flex-wrap items-start justify-between gap-3 border-b border-line pb-4">
                    <div>
                      <h2 className="text-base font-semibold tracking-[-0.015em] text-ink">
                        {activePlan.title}
                      </h2>
                      <p className="mt-1 text-xs text-ink-muted">
                        {describePlanPace(
                          activePlan.topics.filter((t) => !t.completed).length,
                          activePlan.deadline,
                          todayDate
                        )}
                      </p>
                      {activePlan.notes ? (
                        <p className="mt-1.5 text-xs text-ink-faint">
                          {activePlan.notes}
                        </p>
                      ) : null}
                    </div>

                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => openEditPlanModal(activePlan)}
                        aria-label="Edit study plan"
                        className="rounded-md p-1.5 text-ink-muted hover:bg-surface-2 hover:text-ink"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void onDeletePlan(activePlan.id)}
                        aria-label="Delete study plan"
                        className="rounded-md p-1.5 text-ink-muted hover:bg-surface-2 hover:text-danger"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Topic list */}
                  {activePlan.topics.length === 0 ? (
                    <p className="py-4 text-center text-xs text-ink-faint">
                      Add your topics or chapters below (one per line).
                    </p>
                  ) : (
                    <ul className="divide-y divide-line">
                      {activePlan.topics.map((topic, idx) => {
                        const isSending = sendingTopicId === topic.id;
                        const isEditingDeadline =
                          editingDeadlineTopicId === topic.id;
                        const deadlineInfo =
                          !topic.completed && topic.deadline
                            ? describeDeadline(topic.deadline, todayDate)
                            : null;
                        return (
                          <li key={topic.id} className="group py-3">
                            <div className="flex items-start gap-3">
                              <span className="mt-0.5 w-5 shrink-0 font-mono text-[11px] text-ink-faint tabular-nums">
                                {String(idx + 1).padStart(2, "0")}
                              </span>

                              <button
                                type="button"
                                onClick={() => void onToggleTopic(topic.id)}
                                aria-label={
                                  topic.completed
                                    ? `Mark "${topic.title}" uncovered`
                                    : `Mark "${topic.title}" covered`
                                }
                                className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded border transition ${
                                  topic.completed
                                    ? "border-sage bg-sage text-desk"
                                    : "border-line-strong hover:border-accent"
                                }`}
                              >
                                {topic.completed ? (
                                  <Check className="h-3 w-3 stroke-[3]" />
                                ) : null}
                              </button>

                              <div className="min-w-0 flex-1">
                                <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
                                  <p
                                    className={`text-sm ${
                                      topic.completed
                                        ? "text-ink-faint line-through"
                                        : "text-ink"
                                    }`}
                                  >
                                    {topic.title}
                                  </p>
                                  {deadlineInfo ? (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setSendingTopicId(null);
                                        setEditingDeadlineTopicId(topic.id);
                                        setTopicDeadlineDraft(
                                          topic.deadline ?? ""
                                        );
                                      }}
                                      title={`Deadline: ${formatShortDate(topic.deadline!)} — click to edit`}
                                      className={`font-mono text-[11px] tabular-nums transition hover:underline ${deadlineToneClass(deadlineInfo.tone)}`}
                                    >
                                      {deadlineInfo.label}
                                    </button>
                                  ) : topic.completed && topic.deadline ? (
                                    <span className="font-mono text-[11px] text-ink-faint tabular-nums">
                                      {formatShortDate(topic.deadline)}
                                    </span>
                                  ) : null}
                                </div>

                                {isEditingDeadline ? (
                                  <form
                                    onSubmit={(e) =>
                                      void handleSaveTopicDeadline(e, topic.id)
                                    }
                                    onKeyDown={(e) => {
                                      if (e.key === "Escape") {
                                        setEditingDeadlineTopicId(null);
                                      }
                                    }}
                                    className="mt-2 flex flex-wrap items-center gap-2 rounded-lg border border-line-strong bg-desk p-2"
                                  >
                                    <label
                                      htmlFor={`topic-deadline-${topic.id}`}
                                      className="text-[11px] text-ink-muted"
                                    >
                                      Deadline
                                    </label>
                                    <input
                                      id={`topic-deadline-${topic.id}`}
                                      type="date"
                                      autoFocus
                                      value={topicDeadlineDraft}
                                      onChange={(e) =>
                                        setTopicDeadlineDraft(e.target.value)
                                      }
                                      className="rounded border border-line bg-surface px-2 py-1 font-mono text-xs text-ink focus:border-accent focus:outline-none"
                                    />
                                    <button
                                      type="submit"
                                      className="rounded bg-accent px-2.5 py-1 text-[11px] font-semibold text-accent-ink"
                                    >
                                      Save
                                    </button>
                                    {topic.deadline ? (
                                      <button
                                        type="button"
                                        onClick={(e) =>
                                          void handleSaveTopicDeadline(
                                            e,
                                            topic.id,
                                            null
                                          )
                                        }
                                        className="rounded px-2 py-1 text-[11px] text-ink-muted hover:text-danger"
                                      >
                                        Clear
                                      </button>
                                    ) : null}
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setEditingDeadlineTopicId(null)
                                      }
                                      className="text-[11px] text-ink-muted"
                                    >
                                      Cancel
                                    </button>
                                  </form>
                                ) : null}

                                {isSending ? (
                                  <form
                                    onSubmit={(e) =>
                                      void handleSendTopic(e, topic.id)
                                    }
                                    className="mt-2 flex flex-wrap items-center gap-2 rounded-lg border border-line-strong bg-desk p-2"
                                  >
                                    <input
                                      type="text"
                                      autoFocus
                                      value={firstStepDraft}
                                      onChange={(e) =>
                                        setFirstStepDraft(e.target.value)
                                      }
                                      placeholder="Tiny 2-min first step…"
                                      className="min-w-0 flex-1 rounded border border-line bg-surface px-2.5 py-1 text-xs text-ink placeholder:text-ink-faint focus:border-accent focus:outline-none"
                                    />
                                    <button
                                      type="submit"
                                      className="rounded bg-accent px-2.5 py-1 text-[11px] font-semibold text-accent-ink"
                                    >
                                      Send
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setSendingTopicId(null)}
                                      className="text-[11px] text-ink-muted"
                                    >
                                      Cancel
                                    </button>
                                  </form>
                                ) : null}
                              </div>

                              <div className="flex shrink-0 items-center gap-1">
                                {!topic.completed ? (
                                  <>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setSendingTopicId(null);
                                        setEditingDeadlineTopicId(
                                          isEditingDeadline ? null : topic.id
                                        );
                                        setTopicDeadlineDraft(
                                          topic.deadline ??
                                            activePlan.deadline ??
                                            ""
                                        );
                                      }}
                                      aria-label={
                                        topic.deadline
                                          ? `Change deadline for "${topic.title}"`
                                          : `Set deadline for "${topic.title}"`
                                      }
                                      title={
                                        topic.deadline
                                          ? `Deadline: ${formatShortDate(topic.deadline)}`
                                          : "Set topic deadline"
                                      }
                                      className={`rounded p-1 transition hover:bg-surface-2 hover:text-ink ${
                                        topic.deadline
                                          ? "text-ink-muted"
                                          : "text-ink-faint opacity-0 group-hover:opacity-100 group-focus-within:opacity-100"
                                      }`}
                                    >
                                      <CalendarDays className="h-3.5 w-3.5" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setEditingDeadlineTopicId(null);
                                        setSendingTopicId(topic.id);
                                        setFirstStepDraft(
                                          `Open notes for ${topic.title}`
                                        );
                                      }}
                                      className="inline-flex items-center gap-1 rounded px-2 py-1 text-[11px] text-ink-muted transition hover:bg-surface-2 hover:text-accent"
                                    >
                                      Today
                                      <ArrowRight className="h-3 w-3" />
                                    </button>
                                  </>
                                ) : null}
                                <button
                                  type="button"
                                  onClick={() => void onDeleteTopic(topic.id)}
                                  aria-label={`Delete topic "${topic.title}"`}
                                  className="rounded p-1 text-ink-faint opacity-0 transition group-hover:opacity-100 group-focus-within:opacity-100 hover:text-danger"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            </div>
                          </li>
                        );
                      })}
                    </ul>
                  )}

                  {/* Quick single or multi-line topic add */}
                  <form
                    onSubmit={(e) => void handleAddTopics(e)}
                    className="space-y-2 border-t border-line pt-4"
                  >
                    <textarea
                      rows={2}
                      value={newTopicsText}
                      onChange={(e) => setNewTopicsText(e.target.value)}
                      placeholder="Add topics (one per line) — e.g.&#10;Ch 4: Deadlocks&#10;Ch 5: Virtual Memory"
                      className="w-full resize-none rounded-lg border border-line-strong bg-desk px-3 py-2 text-xs text-ink placeholder:text-ink-faint focus:border-accent focus:outline-none"
                    />
                    <div className="flex justify-end">
                      <button
                        type="submit"
                        disabled={saving || newTopicsText.trim().length === 0}
                        className="inline-flex items-center gap-1 rounded-md border border-line-strong bg-surface-2 px-3 py-1.5 text-xs font-medium text-ink transition hover:border-accent hover:text-accent disabled:opacity-40"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        Add topics
                      </button>
                    </div>
                  </form>
                </section>
              ) : null}
            </>
          )}
        </div>

        {/* Right: Minimal Deadline Calendar */}
        <aside className="space-y-4">
          <div className="rounded-lg border border-line bg-surface p-4">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-xs font-semibold text-ink">{monthLabel}</h2>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={prevMonth}
                  aria-label="Previous month"
                  className="rounded p-1 text-ink-muted hover:bg-surface-2 hover:text-ink"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={nextMonth}
                  aria-label="Next month"
                  className="rounded p-1 text-ink-muted hover:bg-surface-2 hover:text-ink"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="grid grid-cols-7 gap-1 text-center font-mono text-[10px] text-ink-faint">
              {WEEKDAYS.map((w) => (
                <span key={w} className="py-1">
                  {w}
                </span>
              ))}
            </div>

            <div className="mt-1 grid grid-cols-7 gap-1 text-center">
              {monthCells.map((iso, idx) => {
                if (!iso) {
                  return <span key={`empty-${idx}`} />;
                }
                const dayNum = Number(iso.slice(-2));
                const hasDeadline = deadlineMap.has(iso);
                const isToday = iso === todayDate;
                const isSelected = iso === selectedDate;

                return (
                  <button
                    key={iso}
                    type="button"
                    onClick={() =>
                      setSelectedDate((prev) => (prev === iso ? null : iso))
                    }
                    className={`relative flex h-8 flex-col items-center justify-center rounded-md font-mono text-[11px] transition ${
                      isSelected
                        ? "bg-accent font-semibold text-accent-ink"
                        : isToday
                          ? "border border-accent/60 text-ink"
                          : "text-ink-muted hover:bg-surface-2 hover:text-ink"
                    }`}
                  >
                    <span>{dayNum}</span>
                    {hasDeadline ? (
                      <span
                        className={`mt-0.5 h-1 w-1 rounded-full ${
                          isSelected ? "bg-accent-ink" : "bg-accent"
                        }`}
                      />
                    ) : null}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Selected Date Details OR Upcoming Deadlines */}
          {selectedDate ? (
            <div className="rounded-lg border border-line bg-surface p-4 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-xs font-medium text-ink">
                  Due {formatShortDate(selectedDate)}
                </h3>
                <button
                  type="button"
                  onClick={() => setSelectedDate(null)}
                  className="text-[11px] text-ink-faint hover:text-ink"
                >
                  Clear
                </button>
              </div>
              {selectedDateEntries.length === 0 ? (
                <p className="text-xs text-ink-faint">
                  Nothing due on this date.
                </p>
              ) : (
                <ul className="divide-y divide-line">
                  {selectedDateEntries.map((entry) => (
                    <li key={entry.key} className="py-2">
                      {entry.planId ? (
                        <button
                          type="button"
                          onClick={() => setSelectedPlanId(entry.planId!)}
                          className="w-full text-left hover:text-accent"
                        >
                          <p className="truncate text-xs font-medium text-ink">
                            {entry.title}
                          </p>
                          <p className="text-[11px] text-ink-faint">
                            {entry.kind === "topic" ? "Topic · " : ""}
                            {entry.subtitle}
                          </p>
                        </button>
                      ) : (
                        <div>
                          <p className="truncate text-xs font-medium text-ink">
                            {entry.title}
                          </p>
                          <p className="text-[11px] text-ink-faint">
                            {entry.subtitle}
                          </p>
                        </div>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          ) : null}

          <div className="rounded-lg border border-line bg-surface p-4 space-y-2.5">
            <h3 className="text-xs font-medium text-ink-muted">
              Upcoming deadlines
            </h3>
            {allDeadlineEntries.length === 0 ? (
              <p className="text-xs text-ink-faint">
                Set a deadline on any plan, topic, or task to see it here.
              </p>
            ) : (
              <ul className="divide-y divide-line">
                {allDeadlineEntries.slice(0, 8).map((entry) => {
                  const info = describeDeadline(entry.deadline, todayDate);
                  return (
                    <li key={entry.key} className="py-2">
                      <div className="flex items-baseline justify-between gap-2">
                        {entry.planId ? (
                          <button
                            type="button"
                            onClick={() => setSelectedPlanId(entry.planId!)}
                            className="min-w-0 flex-1 truncate text-left text-xs font-medium text-ink hover:text-accent"
                          >
                            {entry.title}
                          </button>
                        ) : (
                          <span className="min-w-0 flex-1 truncate text-xs font-medium text-ink">
                            {entry.title}
                          </span>
                        )}
                        <span
                          title={formatShortDate(entry.deadline)}
                          className={`shrink-0 font-mono text-[10px] tabular-nums ${deadlineToneClass(info.tone)}`}
                        >
                          {info.label}
                        </span>
                      </div>
                      <p className="text-[11px] text-ink-faint">
                        {entry.kind === "topic"
                          ? `Topic · ${entry.subtitle}`
                          : entry.subtitle}
                      </p>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </aside>
      </div>

      {/* Create / Edit Study Plan modal */}
      <ModalDialog
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingPlan ? "Edit study plan" : "New study plan"}
        description="Group the topics you need to cover toward a deadline."
      >
        <form onSubmit={(e) => void handleSavePlan(e)} className="space-y-4">
          <label className="block">
            <span className="text-xs font-medium text-ink-muted">
              Plan title
            </span>
            <input
              type="text"
              required
              autoFocus
              value={titleDraft}
              onChange={(e) => setTitleDraft(e.target.value)}
              placeholder="e.g., Operating Systems Midterm"
              className="mt-1 w-full rounded-lg border border-line-strong bg-desk px-3 py-2 text-sm text-ink placeholder:text-ink-faint focus:border-accent focus:outline-none"
            />
          </label>

          <label className="block">
            <span className="text-xs font-medium text-ink-muted">
              Deadline (optional)
            </span>
            <input
              type="date"
              value={deadlineDraft}
              onChange={(e) => setDeadlineDraft(e.target.value)}
              className="mt-1 w-full rounded-lg border border-line-strong bg-desk px-3 py-2 font-mono text-xs text-ink focus:border-accent focus:outline-none"
            />
          </label>

          <label className="block">
            <span className="text-xs font-medium text-ink-muted">
              Short note (optional)
            </span>
            <input
              type="text"
              value={notesDraft}
              onChange={(e) => setNotesDraft(e.target.value)}
              placeholder="e.g., Chapters 1–6 + past papers"
              className="mt-1 w-full rounded-lg border border-line-strong bg-desk px-3 py-2 text-xs text-ink placeholder:text-ink-faint focus:border-accent focus:outline-none"
            />
          </label>

          {!editingPlan ? (
            <label className="block">
              <span className="text-xs font-medium text-ink-muted">
                Topics to cover (one per line, optional)
              </span>
              <textarea
                rows={4}
                value={initialTopicsDraft}
                onChange={(e) => setInitialTopicsDraft(e.target.value)}
                placeholder={"Processes\nThreads\nCPU Scheduling\nDeadlocks"}
                className="mt-1 w-full resize-none rounded-lg border border-line-strong bg-desk px-3 py-2 text-xs text-ink placeholder:text-ink-faint focus:border-accent focus:outline-none"
              />
            </label>
          ) : null}

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="rounded-lg px-3.5 py-2 text-xs font-medium text-ink-muted hover:bg-surface-2 hover:text-ink"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-lg bg-accent px-4 py-2 text-xs font-semibold text-accent-ink hover:bg-accent-hover disabled:opacity-50"
            >
              {saving
                ? "Saving…"
                : editingPlan
                  ? "Save changes"
                  : "Create plan"}
            </button>
          </div>
        </form>
      </ModalDialog>
    </div>
  );
}
