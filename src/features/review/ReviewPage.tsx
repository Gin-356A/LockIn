import {
  formatHumanDuration,
  formatRoundDuration,
  formatRoundTimestamp,
  formatStudyHours,
  shortWeekdayLabel,
} from "../../lib/time";
import { useWorkspace } from "../../store/WorkspaceContext";
import { PageShell } from "../../ui/PageShell";

export function ReviewPage() {
  const { reviewStats, todayDate } = useWorkspace();

  const stats = reviewStats;
  const maxDaySeconds = Math.max(
    1800,
    ...(stats?.last7Days.map((d) => d.focusSeconds) ?? [1800])
  );

  return (
    <PageShell
      title="Review"
      subtitle="A calm, honest record of your study time and individual focus rounds."
    >
      {/* Flat Notion-style summary metrics strip */}
      <section
        aria-label="Study summary"
        className="mb-9 grid grid-cols-1 gap-4 border-b border-line pb-7 sm:grid-cols-3"
      >
        <div>
          <div className="text-[12px] text-ink-muted">Total studied</div>
          <div className="mt-1 text-[26px] font-semibold tracking-tight tabular-nums text-ink">
            {formatStudyHours(stats?.totalLifetimeFocusSeconds ?? 0)}
          </div>
        </div>

        <div>
          <div className="text-[12px] text-ink-muted">Focused today</div>
          <div className="mt-1 text-[26px] font-semibold tracking-tight tabular-nums text-ink">
            {formatHumanDuration(stats?.todayFocusSeconds ?? 0)}
          </div>
          <div className="mt-0.5 text-[12px] text-ink-faint tabular-nums">
            {stats?.todayCompletedSessions ?? 0} completed round
            {(stats?.todayCompletedSessions ?? 0) === 1 ? "" : "s"}
          </div>
        </div>

        <div>
          <div className="text-[12px] text-ink-muted">Tasks completed today</div>
          <div className="mt-1 text-[26px] font-semibold tracking-tight tabular-nums text-ink">
            {stats?.todayTasksDone ?? 0}
          </div>
          {(stats?.todayEarlyQuits ?? 0) > 0 && (
            <div className="mt-0.5 text-[12px] text-ink-faint tabular-nums">
              {stats?.todayEarlyQuits} early stop
              {stats?.todayEarlyQuits === 1 ? "" : "s"}
            </div>
          )}
        </div>
      </section>

      {/* Last 7 Days Calm Bar Chart */}
      <section aria-labelledby="last-7-days-heading" className="mb-9">
        <h2
          id="last-7-days-heading"
          className="mb-4 text-[13px] font-semibold text-ink"
        >
          Last 7 days
        </h2>

        <div className="grid h-36 grid-cols-7 items-end gap-3 rounded-lg border border-line bg-surface/40 px-4 pt-5 pb-3">
          {(stats?.last7Days ?? []).map((day) => {
            const pct =
              day.focusSeconds > 0
                ? Math.max(8, Math.round((day.focusSeconds / maxDaySeconds) * 100))
                : 3;
            const isToday = day.date === todayDate;
            return (
              <div
                key={day.date}
                title={`${day.date}: ${formatHumanDuration(day.focusSeconds)}`}
                className="flex h-full flex-col items-center justify-end gap-2"
              >
                <div className="flex w-full flex-1 items-end justify-center">
                  <div
                    className={`w-full max-w-[36px] rounded-t transition-all ${
                      day.focusSeconds === 0
                        ? "bg-line"
                        : isToday
                          ? "bg-accent"
                          : "bg-ink-faint/60"
                    }`}
                    style={{ height: `${pct}%` }}
                  />
                </div>
                <span
                  className={`text-[11.5px] ${
                    isToday ? "font-medium text-ink" : "text-ink-faint"
                  }`}
                >
                  {shortWeekdayLabel(day.date)}
                </span>
              </div>
            );
          })}
        </div>
      </section>

      {/* Per-Round Session Log Table */}
      <section aria-labelledby="recent-rounds-heading" className="mb-8">
        <div className="mb-2.5 flex items-center justify-between">
          <h2
            id="recent-rounds-heading"
            className="text-[13px] font-semibold text-ink"
          >
            Recent study rounds
          </h2>
          <span className="text-[12px] tabular-nums text-ink-faint">
            {stats?.recentRounds.length ?? 0} logged
          </span>
        </div>

        <div
          tabIndex={0}
          role="region"
          aria-labelledby="recent-rounds-heading"
          className="notion-table-wrap rounded-lg border border-line"
        >
          <table className="w-full border-collapse text-left text-[13px]">
            <thead>
              <tr className="border-b border-line bg-surface/60 text-[12px] text-ink-muted">
                <th className="w-[22%] px-3 py-2 font-medium">When</th>
                <th className="w-[38%] px-3 py-2 font-medium">Task</th>
                <th className="w-[18%] px-3 py-2 font-medium">Duration</th>
                <th className="w-[22%] px-3 py-2 font-medium">Outcome</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {!stats || stats.recentRounds.length === 0 ? (
                <tr>
                  <td
                    colSpan={4}
                    className="px-3 py-6 text-center text-[13px] text-ink-faint"
                  >
                    Completed and early-stopped focus rounds will appear here.
                  </td>
                </tr>
              ) : (
                stats.recentRounds.map((round) => (
                  <tr key={round.id} className="hover:bg-surface/45">
                    <td className="whitespace-nowrap px-3 py-2.5 text-[12.5px] tabular-nums text-ink-muted">
                      {formatRoundTimestamp(round.startedAt, todayDate)}
                    </td>
                    <td className="max-w-[260px] truncate px-3 py-2.5 font-medium text-ink">
                      {round.taskTitle}
                    </td>
                    <td className="whitespace-nowrap px-3 py-2.5 tabular-nums text-ink-muted">
                      {formatRoundDuration(
                        round.actualSeconds,
                        round.plannedSeconds,
                        round.status
                      )}
                    </td>
                    <td className="px-3 py-2.5">
                      {round.status === "completed" ? (
                        <span className="text-[12.5px] text-sage">
                          Completed
                        </span>
                      ) : (
                        <span className="block text-[12.5px] text-amber">
                          Stopped
                          {round.quitReason && (
                            <span className="ml-1.5 text-ink-faint">
                              · {round.quitReason}
                            </span>
                          )}
                        </span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Early Stops Summary (only when present today) */}
      {stats && stats.todayQuitReasons.length > 0 && (
        <section className="border-t border-line pt-5">
          <h2 className="mb-2.5 text-[13px] font-semibold text-ink">
            Early stop reasons today
          </h2>
          <ul className="flex flex-wrap gap-2">
            {stats.todayQuitReasons.map((item) => (
              <li
                key={item.reason}
                className="rounded-md border border-line bg-surface px-2.5 py-1 text-[12.5px] text-ink-muted"
              >
                {item.reason}{" "}
                <span className="tabular-nums text-ink-faint">
                  ×{item.count}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </PageShell>
  );
}
