import { useEffect, useState } from "react";
import {
  Eye,
  EyeOff,
  FileText,
  Inbox,
  Pause,
  Play,
  PlayCircle,
  Plus,
  SlidersHorizontal,
  Square,
  Zap,
} from "lucide-react";
import {
  formatCountdown,
  phaseLabel,
  progressPercent,
} from "../../lib/time";
import { useWorkspace } from "../../store/WorkspaceContext";
import { DeadlineBadge } from "../../ui/DeadlineBadge";
import type { TimerPhase } from "../../types/models";

const RING_RADIUS = 112;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;

const PHASES: { id: TimerPhase; label: string }[] = [
  { id: "work", label: "Focus" },
  { id: "short_break", label: "Short Break" },
  { id: "long_break", label: "Long Break" },
];

function isEditableElement(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName.toLowerCase();
  return (
    tag === "input" ||
    tag === "textarea" ||
    tag === "select" ||
    target.isContentEditable
  );
}

export function FocusPage() {
  const {
    todayDate,
    todoTasks,
    todayTasks,
    resolvedFocusTask,
    setSelectedTaskId,
    openCreateTaskModal,
    openTaskInStudy,
    timer,
    startFocus,
    startFiveMinuteFocus,
    pauseTimer,
    resumeTimer,
    setTimerPhase,
    setQuitModalOpen,
    setParkingModalOpen,
    setTimerSettingsOpen,
  } = useWorkspace();

  // Visible countdown by default when Focus starts (user preference)
  const [hideCountdown, setHideCountdown] = useState(false);
  const [peeking, setPeeking] = useState(false);

  const isIdle = timer.status === "idle";
  const isRunning = timer.status === "running";
  const isPaused = timer.status === "paused";
  const isActive = !isIdle;

  // Reset hidden state automatically when returning to idle
  useEffect(() => {
    if (isIdle) {
      setHideCountdown(false);
      setPeeking(false);
    }
  }, [isIdle]);

  // Local Focus shortcuts: T toggles countdown visibility during active session
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (isEditableElement(e.target)) return;
      if (e.key.toLowerCase() === "t" && isActive) {
        e.preventDefault();
        setHideCountdown((prev) => !prev);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isActive]);

  const pct = progressPercent(timer.elapsedSeconds, timer.plannedSeconds);
  const dashOffset = RING_CIRCUMFERENCE * (1 - pct / 100);
  const showingMasked = isActive && hideCountdown && !peeking;

  // Order tasks with Focus Today first for clean dropdown
  const orderedTasks = [
    ...todayTasks,
    ...todoTasks.filter((t) => t.focusDate !== todayDate),
  ];

  return (
    <div className="flex flex-1 flex-col overflow-y-auto px-6 py-8 sm:px-10">
      <div className="mx-auto flex w-full max-w-[680px] flex-1 flex-col justify-between">
        {/* Top bar: Phase switcher + Settings */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div
            role="tablist"
            aria-label="Timer phase"
            className="inline-flex rounded-lg border border-line bg-surface p-0.5"
          >
            {PHASES.map((phase) => {
              const selected = timer.phase === phase.id;
              return (
                <button
                  key={phase.id}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  disabled={!isIdle}
                  onClick={() => void setTimerPhase(phase.id)}
                  className={`rounded-md px-3 py-1 text-[12.5px] transition-colors disabled:cursor-not-allowed ${
                    selected
                      ? "bg-canvas font-medium text-ink shadow-xs"
                      : "text-ink-muted hover:text-ink disabled:opacity-50"
                  }`}
                >
                  {phase.label}
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-2">
            <span className="text-[12px] tabular-nums text-ink-muted">
              Round {timer.roundNumber} of {timer.roundsBeforeLongBreak}
            </span>
            <button
              type="button"
              onClick={() => setTimerSettingsOpen(true)}
              aria-label="Timer settings"
              title="Timer & chime settings"
              className="flex h-8 w-8 items-center justify-center rounded-md border border-line bg-surface text-ink-muted transition-colors hover:bg-surface-hover hover:text-ink"
            >
              <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Center Studio */}
        <div className="my-8 flex flex-col items-center text-center">
          {/* Task Selector / Active Task Header */}
          <div className="mb-8 w-full max-w-[460px]">
            {resolvedFocusTask ? (
              <div className="space-y-2">
                {isIdle && orderedTasks.length > 1 ? (
                  <div className="flex items-center justify-center gap-2">
                    <label htmlFor="focus-task-select" className="visually-hidden">
                      Select task to focus on
                    </label>
                    <select
                      id="focus-task-select"
                      value={resolvedFocusTask.id}
                      onChange={(e) => setSelectedTaskId(e.target.value)}
                      className="max-w-full truncate rounded-md border border-line bg-surface px-3 py-1.5 text-[14.5px] font-medium text-ink"
                    >
                      {orderedTasks.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.focusDate === todayDate ? "★ " : ""}
                          {t.title}
                        </option>
                      ))}
                    </select>
                  </div>
                ) : (
                  <h1 className="text-[20px] font-semibold tracking-tight text-ink">
                    {resolvedFocusTask.title}
                  </h1>
                )}

                <p className="text-[13px] text-ink-muted">
                  First step: {resolvedFocusTask.firstStep}
                </p>

                <div className="flex flex-wrap items-center justify-center gap-2 pt-0.5">
                  {resolvedFocusTask.deadline && (
                    <DeadlineBadge
                      deadline={resolvedFocusTask.deadline}
                      todayDate={todayDate}
                    />
                  )}
                  {resolvedFocusTask.resourceType !== "none" && (
                    <button
                      type="button"
                      onClick={() => openTaskInStudy(resolvedFocusTask)}
                      className="inline-flex items-center gap-1.5 rounded-md border border-line bg-surface px-2.5 py-1 text-[12px] text-ink transition-colors hover:bg-surface-hover"
                    >
                      {resolvedFocusTask.resourceType === "pdf" ? (
                        <FileText className="h-3.5 w-3.5" aria-hidden="true" />
                      ) : (
                        <PlayCircle className="h-3.5 w-3.5" aria-hidden="true" />
                      )}
                      Open{" "}
                      {resolvedFocusTask.resourceType === "pdf"
                        ? resolvedFocusTask.pdfs.length > 1
                          ? `PDFs (${resolvedFocusTask.pdfs.length})`
                          : "PDF"
                        : "Video"}
                    </button>
                  )}
                </div>
              </div>
            ) : (
              <div className="rounded-lg border border-dashed border-line px-5 py-5">
                <p className="text-[13.5px] text-ink-muted">
                  Add a task first so every focus round has a clear target.
                </p>
                <button
                  type="button"
                  onClick={() => openCreateTaskModal(true)}
                  className="mt-3 inline-flex items-center gap-1.5 rounded-md bg-accent px-3 py-1.5 text-[13px] font-medium text-accent-ink hover:bg-accent-hover"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  Create task
                </button>
              </div>
            )}
          </div>

          {/* Crisp Circular Timer Dial */}
          <div
            onMouseEnter={() => {
              if (hideCountdown && isActive) setPeeking(true);
            }}
            onMouseLeave={() => setPeeking(false)}
            className="relative flex h-[256px] w-[256px] items-center justify-center"
          >
            <svg
              className="h-full w-full -rotate-90"
              viewBox="0 0 256 256"
              aria-hidden="true"
            >
              <circle
                cx="128"
                cy="128"
                r={RING_RADIUS}
                fill="none"
                stroke="var(--color-line)"
                strokeWidth="4"
              />
              {!showingMasked && (
                <circle
                  cx="128"
                  cy="128"
                  r={RING_RADIUS}
                  fill="none"
                  stroke={
                    timer.phase === "work"
                      ? "var(--color-accent)"
                      : "var(--color-sage)"
                  }
                  strokeWidth="4"
                  strokeLinecap="round"
                  strokeDasharray={RING_CIRCUMFERENCE}
                  strokeDashoffset={dashOffset}
                  className="transition-[stroke-dashoffset] duration-500 ease-linear"
                />
              )}
            </svg>

            <div className="absolute inset-0 flex flex-col items-center justify-center px-6">
              {showingMasked ? (
                <>
                  <span
                    aria-hidden="true"
                    className={`mb-2 h-2.5 w-2.5 rounded-full ${
                      isRunning ? "bg-accent focus-live-dot" : "bg-ink-faint"
                    }`}
                  />
                  <span className="text-[16px] font-medium text-ink">
                    {isPaused ? "Paused" : "Focusing"}
                  </span>
                  <span className="mt-1 text-[12px] text-ink-faint">
                    Hover to peek · T to show
                  </span>
                </>
              ) : (
                <>
                  <span className="mb-1 text-[12px] font-medium text-ink-muted">
                    {isPaused
                      ? "Paused"
                      : timer.mode === "five_min" && isActive
                        ? "5-min start"
                        : phaseLabel(timer.phase)}
                  </span>
                  <span
                    data-testid="focus-countdown"
                    className="font-mono text-[52px] font-semibold leading-none tracking-[-0.03em] tabular-nums text-ink"
                  >
                    {formatCountdown(timer.remainingSeconds)}
                  </span>
                  {isActive && (
                    <span className="mt-2 text-[11.5px] tabular-nums text-ink-faint">
                      {Math.round(pct)}% complete
                    </span>
                  )}
                </>
              )}
            </div>
          </div>

          {/* Primary Action Controls */}
          <div className="mt-8 flex flex-wrap items-center justify-center gap-2.5">
            {isIdle && (
              <>
                <button
                  type="button"
                  disabled={!resolvedFocusTask}
                  onClick={() => void startFocus(resolvedFocusTask?.id)}
                  className="inline-flex items-center gap-2 rounded-lg bg-accent px-5 py-2.5 text-[14px] font-medium text-accent-ink transition-colors hover:bg-accent-hover disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <Play className="h-4 w-4 fill-current" aria-hidden="true" />
                  Start {phaseLabel(timer.phase).toLowerCase()}
                </button>

                {timer.phase === "work" && (
                  <button
                    type="button"
                    disabled={!resolvedFocusTask}
                    onClick={() =>
                      void startFiveMinuteFocus(resolvedFocusTask?.id)
                    }
                    className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-surface px-4 py-2.5 text-[13.5px] font-medium text-ink transition-colors hover:bg-surface-hover disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    <Zap className="h-3.5 w-3.5 text-amber" aria-hidden="true" />
                    Just 5 minutes
                  </button>
                )}
              </>
            )}

            {isRunning && (
              <>
                <button
                  type="button"
                  onClick={() => void pauseTimer()}
                  className="inline-flex items-center gap-2 rounded-lg border border-line bg-surface px-5 py-2.5 text-[14px] font-medium text-ink transition-colors hover:bg-surface-hover"
                >
                  <Pause className="h-4 w-4" aria-hidden="true" />
                  Pause
                </button>
                <button
                  type="button"
                  onClick={() => setHideCountdown((prev) => !prev)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-canvas px-3.5 py-2.5 text-[13px] text-ink-muted transition-colors hover:bg-surface-hover hover:text-ink"
                >
                  {hideCountdown ? (
                    <>
                      <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                      Show timer
                    </>
                  ) : (
                    <>
                      <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
                      Hide timer
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => setQuitModalOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2.5 text-[13px] text-ink-muted transition-colors hover:bg-danger/15 hover:text-danger"
                >
                  <Square className="h-3.5 w-3.5" aria-hidden="true" />
                  Stop early
                </button>
              </>
            )}

            {isPaused && (
              <>
                <button
                  type="button"
                  onClick={() => void resumeTimer()}
                  className="inline-flex items-center gap-2 rounded-lg bg-accent px-5 py-2.5 text-[14px] font-medium text-accent-ink transition-colors hover:bg-accent-hover"
                >
                  <Play className="h-4 w-4 fill-current" aria-hidden="true" />
                  Resume
                </button>
                <button
                  type="button"
                  onClick={() => setQuitModalOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2.5 text-[13px] text-ink-muted transition-colors hover:bg-danger/15 hover:text-danger"
                >
                  <Square className="h-3.5 w-3.5" aria-hidden="true" />
                  Stop early
                </button>
              </>
            )}
          </div>
        </div>

        {/* Bottom calm hint bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3 text-[12px] text-ink-faint">
          <span>
            Space start/pause · T hide timer · Ctrl+\ pin sidebar · F11 fullscreen
          </span>
          <button
            type="button"
            onClick={() => setParkingModalOpen(true)}
            className="inline-flex items-center gap-1.5 rounded px-2 py-1 text-ink-muted hover:bg-surface-hover hover:text-ink"
          >
            <Inbox className="h-3.5 w-3.5" aria-hidden="true" />
            Park thought (P)
          </button>
        </div>
      </div>
    </div>
  );
}
