import { useState } from "react";
import { Clock, Play } from "lucide-react";
import {
  formatHumanDuration,
  formatRoundDuration,
  formatRoundTimestamp,
  formatStudyHours,
  formatTodayHeader,
  shortWeekdayLabel,
} from "../lib/time";
import type { DailyReviewStats } from "../types/models";

interface ReviewScreenProps {
  stats: DailyReviewStats | null;
  onStartFocus: () => void;
}

export function ReviewScreen({ stats, onStartFocus }: ReviewScreenProps) {
  const [showAllRounds, setShowAllRounds] = useState(false);

  if (!stats) {
    return (
      <div className="mx-auto max-w-2xl py-12 text-center text-xs text-ink-faint">
        Loading review…
      </div>
    );
  }

  const maxDaySeconds = Math.max(
    1800, // minimum 30m scale so short sessions look balanced
    ...stats.last7Days.map((d) => d.focusSeconds)
  );
  const weekTotalSeconds = stats.last7Days.reduce(
    (sum, d) => sum + d.focusSeconds,
    0
  );

  return (
    <div className="mx-auto max-w-2xl space-y-8">
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-line pb-5">
        <div>
          <h1 className="text-xl font-semibold tracking-[-0.025em] text-ink">
            Review
          </h1>
          <p className="mt-0.5 text-xs text-ink-muted">
            {formatTodayHeader(stats.todayDate)}
          </p>
        </div>

        <button
          type="button"
          onClick={onStartFocus}
          className="inline-flex items-center gap-1.5 rounded-md bg-accent px-3.5 py-1.5 text-xs font-medium text-accent-ink transition hover:bg-accent-hover active:translate-y-px"
        >
          <Play className="h-3 w-3 fill-current" aria-hidden="true" />
          Start a session
        </button>
      </header>

      {/* Clean unified monochrome metrics strip */}
      <section className="grid grid-cols-2 divide-y divide-line overflow-hidden rounded-lg border border-line bg-surface sm:grid-cols-4 sm:divide-x sm:divide-y-0">
        <div className="col-span-2 p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs text-ink-muted">Total studied</span>
            <Clock className="h-3.5 w-3.5 text-ink-faint" aria-hidden="true" />
          </div>
          <p className="mt-2 font-mono text-2xl font-semibold tracking-tight text-ink tabular-nums">
            {formatStudyHours(stats.totalLifetimeFocusSeconds)}
          </p>
          <p className="mt-1 font-mono text-[11px] text-ink-faint tabular-nums">
            {formatHumanDuration(stats.totalLifetimeFocusSeconds)} all time ·{" "}
            {formatStudyHours(weekTotalSeconds)} last 7d
          </p>
        </div>

        <div className="p-4">
          <span className="text-xs text-ink-muted">Focus today</span>
          <p className="mt-2 font-mono text-2xl font-semibold tracking-tight text-ink tabular-nums">
            {formatHumanDuration(stats.todayFocusSeconds)}
          </p>
          <p className="mt-1 text-[11px] text-ink-faint">
            {stats.todayCompletedSessions} completed
          </p>
        </div>

        <div className="p-4">
          <span className="text-xs text-ink-muted">Tasks done</span>
          <p className="mt-2 font-mono text-2xl font-semibold tracking-tight text-ink tabular-nums">
            {stats.todayTasksDone}
          </p>
          <p className="mt-1 text-[11px] text-ink-faint">
            {stats.todayEarlyQuits} early stop
            {stats.todayEarlyQuits === 1 ? "" : "s"}
          </p>
        </div>
      </section>

      {/* Simple 7-day bar chart */}
      <section
        aria-labelledby="chart-heading"
        className="rounded-lg border border-line bg-surface p-5"
      >
        <div className="mb-5 flex items-baseline justify-between">
          <h2 id="chart-heading" className="text-xs font-medium text-ink">
            Last 7 days
          </h2>
          <span className="font-mono text-[11px] text-ink-faint tabular-nums">
            {formatHumanDuration(weekTotalSeconds)} total
          </span>
        </div>

        <div className="grid h-40 grid-cols-7 items-end gap-3 border-b border-line pb-2">
          {stats.last7Days.map((day) => {
            const isToday = day.date === stats.todayDate;
            const heightPct =
              day.focusSeconds === 0
                ? 2
                : Math.max(8, Math.round((day.focusSeconds / maxDaySeconds) * 100));
            return (
              <div
                key={day.date}
                className="flex h-full flex-col items-center justify-end gap-2"
                title={`${day.date}: ${formatHumanDuration(day.focusSeconds)} (${day.completedSessions} sessions)`}
              >
                <span className="font-mono text-[10px] text-ink-faint tabular-nums">
                  {day.focusSeconds > 0
                    ? formatStudyHours(day.focusSeconds)
                    : ""}
                </span>
                <div className="flex w-full flex-1 items-end justify-center">
                  <div
                    className={`w-full max-w-8 rounded-t transition-[height] duration-300 ${
                      day.focusSeconds === 0
                        ? "bg-line"
                        : isToday
                          ? "bg-ink"
                          : "bg-ink/30"
                    }`}
                    style={{ height: `${heightPct}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>

        <div className="mt-2 grid grid-cols-7 gap-3 text-center">
          {stats.last7Days.map((day) => {
            const isToday = day.date === stats.todayDate;
            return (
              <span
                key={day.date}
                className={`font-mono text-[11px] ${
                  isToday ? "font-semibold text-ink" : "text-ink-faint"
                }`}
              >
                {shortWeekdayLabel(day.date)}
              </span>
            );
          })}
        </div>
      </section>

      {/* Recent study rounds (compact log) */}
      <section aria-labelledby="recent-rounds-heading" className="space-y-2.5">
        <div className="flex items-baseline justify-between">
          <h2
            id="recent-rounds-heading"
            className="text-xs font-medium text-ink-muted"
          >
            Recent rounds
          </h2>
          <span className="font-mono text-[11px] text-ink-faint tabular-nums">
            {stats.recentRounds.length}
          </span>
        </div>

        {stats.recentRounds.length === 0 ? (
          <p className="border-y border-line py-5 text-xs text-ink-faint">
            No study rounds logged yet.
          </p>
        ) : (
          <>
            <ul className="divide-y divide-line border-y border-line">
              {(showAllRounds
                ? stats.recentRounds
                : stats.recentRounds.slice(0, 10)
              ).map((round) => {
                const isCompleted = round.status === "completed";
                return (
                  <li
                    key={round.id}
                    className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 py-2.5 text-xs"
                  >
                    <div className="flex min-w-0 flex-1 items-baseline gap-3">
                      <span className="w-36 shrink-0 font-mono text-[11px] text-ink-faint tabular-nums">
                        {formatRoundTimestamp(round.startedAt, stats.todayDate)}
                      </span>
                      <div className="flex min-w-0 flex-1 items-baseline gap-1.5">
                        <span className="truncate text-ink" title={round.taskTitle}>
                          {round.taskTitle}
                        </span>
                        {round.mode === "five_min" ? (
                          <span className="shrink-0 font-mono text-[10px] text-ink-faint">
                            5m
                          </span>
                        ) : null}
                      </div>
                    </div>

                    <div className="flex shrink-0 items-baseline gap-3">
                      <span className="font-mono text-[11px] text-ink-muted tabular-nums">
                        {formatRoundDuration(
                          round.actualSeconds,
                          round.plannedSeconds,
                          round.status
                        )}
                      </span>
                      <span
                        title={
                          !isCompleted && round.quitReason
                            ? `Stopped early: ${round.quitReason}`
                            : undefined
                        }
                        className={`max-w-44 truncate text-right text-[11px] ${
                          isCompleted ? "text-sage" : "text-ink-muted"
                        }`}
                      >
                        {isCompleted
                          ? "Completed"
                          : round.quitReason
                            ? `Stopped · ${round.quitReason}`
                            : "Stopped"}
                      </span>
                    </div>
                  </li>
                );
              })}
            </ul>

            {stats.recentRounds.length > 10 ? (
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => setShowAllRounds((v) => !v)}
                  className="text-xs text-ink-muted underline-offset-2 hover:text-ink hover:underline"
                >
                  {showAllRounds
                    ? "Show fewer"
                    : `Show all ${stats.recentRounds.length} rounds`}
                </button>
              </div>
            ) : null}
          </>
        )}
      </section>

      {/* Early stops & reasons (neutral, observation-only) */}
      <section aria-labelledby="early-stops-heading" className="space-y-2.5">
        <div className="flex items-baseline justify-between">
          <h2
            id="early-stops-heading"
            className="text-xs font-medium text-ink-muted"
          >
            Early stops today
          </h2>
          <span className="font-mono text-[11px] text-ink-faint">
            {stats.todayEarlyQuits}
          </span>
        </div>

        {stats.todayQuitReasons.length === 0 ? (
          <p className="border-y border-line py-5 text-xs text-ink-faint">
            No early stops logged today.
          </p>
        ) : (
          <ul className="divide-y divide-line border-y border-line">
            {stats.todayQuitReasons.map((item) => (
              <li
                key={item.reason}
                className="flex items-center justify-between py-3 text-xs"
              >
                <span className="text-ink">{item.reason}</span>
                <span className="font-mono text-ink-muted tabular-nums">
                  {item.count}×
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
