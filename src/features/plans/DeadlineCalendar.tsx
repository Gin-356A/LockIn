import { useMemo, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { buildMonthGrid, formatShortDate } from "../../lib/plans";
import { DeadlineBadge } from "../../ui/DeadlineBadge";
import type { StudyPlanWithTopics, Task } from "../../types/models";

export interface CalendarDeadlineItem {
  id: string;
  title: string;
  date: string;
  kind: "plan" | "topic" | "task";
  parentLabel?: string;
}

const WEEKDAYS = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"];

interface DeadlineCalendarProps {
  todayDate: string;
  plans: StudyPlanWithTopics[];
  tasks: Task[];
}

export function DeadlineCalendar({
  todayDate,
  plans,
  tasks,
}: DeadlineCalendarProps) {
  const [ty, tm] = todayDate.split("-").map(Number);
  const [viewYear, setViewYear] = useState(() => ty || new Date().getFullYear());
  const [viewMonth, setViewMonth] = useState(() =>
    tm ? tm - 1 : new Date().getMonth()
  );
  const [selectedDate, setSelectedDate] = useState<string | null>(null);

  const items = useMemo<CalendarDeadlineItem[]>(() => {
    const out: CalendarDeadlineItem[] = [];
    for (const plan of plans) {
      if (plan.deadline) {
        out.push({
          id: `plan-${plan.id}`,
          title: plan.title,
          date: plan.deadline,
          kind: "plan",
        });
      }
      for (const topic of plan.topics) {
        if (!topic.completed && topic.deadline) {
          out.push({
            id: `topic-${topic.id}`,
            title: topic.title,
            date: topic.deadline,
            kind: "topic",
            parentLabel: plan.title,
          });
        }
      }
    }
    for (const task of tasks) {
      if (task.status === "todo" && task.deadline) {
        out.push({
          id: `task-${task.id}`,
          title: task.title,
          date: task.deadline,
          kind: "task",
        });
      }
    }
    return out.sort((a, b) => a.date.localeCompare(b.date));
  }, [plans, tasks]);

  const byDate = useMemo(() => {
    const map = new Map<string, CalendarDeadlineItem[]>();
    for (const item of items) {
      const list = map.get(item.date) ?? [];
      list.push(item);
      map.set(item.date, list);
    }
    return map;
  }, [items]);

  const cells = useMemo(
    () => buildMonthGrid(viewYear, viewMonth),
    [viewYear, viewMonth]
  );

  const monthLabel = new Date(viewYear, viewMonth, 1).toLocaleDateString(
    undefined,
    { month: "long", year: "numeric" }
  );

  const shiftMonth = (delta: number) => {
    const next = new Date(viewYear, viewMonth + delta, 1);
    setViewYear(next.getFullYear());
    setViewMonth(next.getMonth());
  };

  const selectedItems = selectedDate ? byDate.get(selectedDate) ?? [] : [];

  return (
    <aside className="space-y-5">
      {/* Mini Calendar */}
      <div className="rounded-lg border border-line bg-surface/40 p-3.5">
        <div className="mb-3 flex items-center justify-between">
          <span className="text-[13px] font-medium text-ink">{monthLabel}</span>
          <div className="flex items-center gap-0.5">
            <button
              type="button"
              onClick={() => shiftMonth(-1)}
              aria-label="Previous month"
              className="rounded p-1 text-ink-muted hover:bg-surface-hover hover:text-ink"
            >
              <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => shiftMonth(1)}
              aria-label="Next month"
              className="rounded p-1 text-ink-muted hover:bg-surface-hover hover:text-ink"
            >
              <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>

        <div className="grid grid-cols-7 gap-0.5 text-center text-[11px] text-ink-faint">
          {WEEKDAYS.map((day) => (
            <div key={day} className="py-1">
              {day}
            </div>
          ))}
        </div>

        <div className="mt-1 grid grid-cols-7 gap-0.5">
          {cells.map((iso, idx) => {
            if (!iso) {
              return <div key={`empty-${idx}`} className="h-8" />;
            }
            const dayNum = Number(iso.slice(8, 10));
            const hasDeadlines = (byDate.get(iso)?.length ?? 0) > 0;
            const isToday = iso === todayDate;
            const isSelected = iso === selectedDate;
            const isOverdue = hasDeadlines && iso < todayDate;

            return (
              <button
                key={iso}
                type="button"
                onClick={() =>
                  setSelectedDate((prev) => (prev === iso ? null : iso))
                }
                aria-label={`${iso}${hasDeadlines ? `, ${byDate.get(iso)?.length} due` : ""}`}
                className={`relative flex h-8 flex-col items-center justify-center rounded-md text-[12px] tabular-nums transition-colors ${
                  isSelected
                    ? "bg-accent font-medium text-accent-ink"
                    : isToday
                      ? "bg-surface-hover font-medium text-ink"
                      : "text-ink-muted hover:bg-surface-hover hover:text-ink"
                }`}
              >
                <span>{dayNum}</span>
                {hasDeadlines && (
                  <span
                    aria-hidden="true"
                    className={`mt-0.5 h-1 w-1 rounded-full ${
                      isSelected
                        ? "bg-white"
                        : isOverdue
                          ? "bg-danger"
                          : "bg-accent"
                    }`}
                  />
                )}
              </button>
            );
          })}
        </div>

        {selectedDate && (
          <div className="mt-3 border-t border-line pt-2.5">
            <div className="mb-1.5 flex items-center justify-between text-[12px]">
              <span className="font-medium text-ink">
                Due {formatShortDate(selectedDate)}
              </span>
              <button
                type="button"
                onClick={() => setSelectedDate(null)}
                className="text-ink-faint hover:text-ink"
              >
                Clear
              </button>
            </div>
            {selectedItems.length === 0 ? (
              <p className="text-[12px] text-ink-faint">Nothing due this day.</p>
            ) : (
              <ul className="space-y-1.5">
                {selectedItems.map((item) => (
                  <li
                    key={item.id}
                    className="flex items-center justify-between gap-2 text-[12px]"
                  >
                    <span className="truncate text-ink">{item.title}</span>
                    <span className="shrink-0 capitalize text-ink-faint">
                      {item.kind}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </div>

      {/* Upcoming Deadlines List */}
      <div>
        <h3 className="mb-2 text-[12.5px] font-semibold text-ink">
          Upcoming deadlines
        </h3>
        {items.length === 0 ? (
          <p className="text-[12.5px] text-ink-faint">
            No deadlines set on plans, topics, or tasks yet.
          </p>
        ) : (
          <ul className="divide-y divide-line border-y border-line">
            {items.slice(0, 10).map((item) => (
              <li
                key={item.id}
                className="flex items-center justify-between gap-2 py-2 text-[12.5px]"
              >
                <div className="min-w-0">
                  <div className="truncate text-ink">{item.title}</div>
                  <div className="truncate text-[11.5px] text-ink-faint">
                    {item.kind === "topic" && item.parentLabel
                      ? `${item.parentLabel} · Topic`
                      : item.kind === "plan"
                        ? "Study plan"
                        : "Task"}
                  </div>
                </div>
                <DeadlineBadge
                  deadline={item.date}
                  todayDate={todayDate}
                  compact
                />
              </li>
            ))}
          </ul>
        )}
      </div>
    </aside>
  );
}
