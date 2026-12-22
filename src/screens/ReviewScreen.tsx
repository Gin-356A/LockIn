import { Clock, Play } from "lucide-react";
import {
  formatHumanDuration,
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
    <div className="mx-auto max-w-2xl space-y-9">
      <header className="flex flex-wrap items-end justify-between gap-4 border-b border-line pb-6">
        <div>
          <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-ink-faint">
            {formatTodayHeader(stats.todayDate)}
          </p>
          <h1
            className="mt-1.5 text-3xl font-normal tracking-[-0.02em] text-ink"
            style={{ fontFamily: "var(--font-serif-display)" }}
          >
            Daily Review
          </h1>
        </div>

        <button
          type="button"
          onClick={onStartFocus}
          className="inline-flex items-center gap-2 rounded-lg bg-accent px-4 py-2 text-xs font-semibold text-accent-ink transition hover:bg-accent-hover active:translate-y-px"
        >
          <Play className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
          Start a session
        </button>
      </header>

      {/* Lifetime total study hours + today's core numbers */}
      <section className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="col-span-2 rounded-xl border border-line-strong bg-surface p-4">
          <div className="flex items-center justify-between">
            <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-ink-faint">
              Total studied (all time)
            </span>
            <Clock className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
          </div>
          <p className="mt-2 font-mono text-3xl font-medium text-ink tabular-nums">
            {formatStudyHours(stats.totalLifetimeFocusSeconds)}
          </p>
          <p className="mt-1 font-mono text-[11px] text-ink-faint">
            {formatHumanDuration(stats.totalLifetimeFocusSeconds)} logged ·{" "}
            {formatStudyHours(weekTotalSeconds)} in last 7 days
          </p>
        </div>

        <div className="rounded-xl border border-line bg-surface p-4">
          <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-ink-faint">
            Focus today
          </span>
          <p className="mt-2 font-mono text-2xl font-medium text-ink tabular-nums">
            {formatHumanDuration(stats.todayFocusSeconds)}
          </p>
          <p className="mt-1 text-[11px] text-ink-faint">
            {stats.todayCompletedSessions} completed
          </p>
        </div>

        <div className="rounded-xl border border-line bg-surface p-4">
          <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-ink-faint">
            Tasks done
          </span>
          <p className="mt-2 font-mono text-2xl font-medium text-ink tabular-nums">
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
        className="rounded-xl border border-line bg-surface p-5"
      >
        <div className="mb-5 flex items-baseline justify-between">
          <h2
            id="chart-heading"
            className="text-xs font-semibold uppercase tracking-[0.12em] text-ink-muted"
          >
            Last 7 days
          </h2>
          <span className="font-mono text-[11px] text-ink-faint">
            {formatHumanDuration(weekTotalSeconds)} total
          </span>
        </div>

        <div className="grid h-44 grid-cols-7 items-end gap-3 border-b border-line pb-2">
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
                    className={`w-full max-w-9 rounded-t-md transition-[height] duration-300 ${
                      day.focusSeconds === 0
                        ? "bg-line"
                        : isToday
                          ? "bg-accent"
                          : "bg-accent/45"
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
                  isToday ? "font-semibold text-accent" : "text-ink-faint"
                }`}
              >
                {shortWeekdayLabel(day.date)}
              </span>
            );
          })}
        </div>
      </section>

      {/* Early stops & reasons (neutral, observation-only) */}
      <section aria-labelledby="early-stops-heading" className="space-y-3">
        <div className="flex items-baseline justify-between">
          <h2
            id="early-stops-heading"
            className="text-xs font-semibold uppercase tracking-[0.12em] text-ink-muted"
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
