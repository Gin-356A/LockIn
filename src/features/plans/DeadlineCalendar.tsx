import { useMemo, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { buildMonthGrid, formatShortDate } from "../../lib/plans";
import { DeadlineBadge } from "../../ui/DeadlineBadge";
import type { StudyPlanWithTopics, Task } from "../../types/models";

export interface CalendarEventItem {
  id: string;
  title: string;
  date: string;
  eventType: "start" | "deadline";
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

  const events = useMemo<CalendarEventItem[]>(() => {
    const out: CalendarEventItem[] = [];
    for (const plan of plans) {
      if (plan.startDate) {
        out.push({
          id: `plan-start-${plan.id}`,
          title: plan.title,
          date: plan.startDate,
          eventType: "start",
          kind: "plan",
        });
      }
      if (plan.deadline) {
        out.push({
          id: `plan-due-${plan.id}`,
          title: plan.title,
          date: plan.deadline,
          eventType: "deadline",
          kind: "plan",
        });
      }
      for (const topic of plan.topics) {
        if (topic.completed) continue;
        if (topic.startDate) {
          out.push({
            id: `topic-start-${topic.id}`,
            title: topic.title,
            date: topic.startDate,
            eventType: "start",
            kind: "topic",
            parentLabel: plan.title,
          });
        }
        if (topic.deadline) {
          out.push({
            id: `topic-due-${topic.id}`,
            title: topic.title,
            date: topic.deadline,
            eventType: "deadline",
            kind: "topic",
            parentLabel: plan.title,
          });
        }
      }
    }
    for (const task of tasks) {
      if (task.status === "todo" && task.deadline) {
        out.push({
          id: `task-due-${task.id}`,
          title: task.title,
          date: task.deadline,
          eventType: "deadline",
          kind: "task",
        });
      }
    }
    return out.sort((a, b) => a.date.localeCompare(b.date));
  }, [plans, tasks]);

  const byDate = useMemo(() => {
    const map = new Map<string, CalendarEventItem[]>();
    for (const item of events) {
      const list = map.get(item.date) ?? [];
      list.push(item);
      map.set(item.date, list);
    }
    return map;
  }, [events]);

  const upcomingDeadlines = useMemo(
    () => events.filter((e) => e.eventType === "deadline"),
    [events]
  );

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
            const dayEvents = byDate.get(iso) ?? [];
            const hasDeadline = dayEvents.some(
              (e) => e.eventType === "deadline"
            );
            const hasStart = dayEvents.some((e) => e.eventType === "start");
            const isToday = iso === todayDate;
            const isSelected = iso === selectedDate;
            const isOverdue = hasDeadline && iso < todayDate;

            return (
              <button
                key={iso}
                type="button"
                onClick={() =>
                  setSelectedDate((prev) => (prev === iso ? null : iso))
                }
                aria-label={`${iso}${dayEvents.length > 0 ? `, ${dayEvents.length} scheduled` : ""}`}
                className={`relative flex h-8 flex-col items-center justify-center rounded-md text-[12px] tabular-nums ${
                  isSelected
                    ? "bg-accent font-medium text-accent-ink"
                    : isToday
                      ? "bg-surface-hover font-medium text-ink"
                      : "text-ink-muted hover:bg-surface-hover hover:text-ink"
                }`}
              >
                <span>{dayNum}</span>
                {(hasStart || hasDeadline) && (
                  <span
                    aria-hidden="true"
                    className="mt-0.5 flex items-center gap-0.5"
                  >
                    {hasStart && (
                      <span
                        className={`h-1 w-1 rounded-full ${
                          isSelected ? "bg-white/80" : "bg-sage"
                        }`}
                      />
                    )}
                    {hasDeadline && (
                      <span
                        className={`h-1 w-1 rounded-full ${
                          isSelected
                            ? "bg-white"
                            : isOverdue
                              ? "bg-danger"
                              : "bg-accent"
                        }`}
                      />
                    )}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        <div className="mt-2.5 flex items-center gap-3 text-[11px] text-ink-faint">
          <span className="inline-flex items-center gap-1">
            <span className="h-1.5 w-1.5 rounded-full bg-sage" />
            Starts
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="h-1.5 w-1.5 rounded-full bg-accent" />
            Due
          </span>
        </div>

        {selectedDate && (
          <div className="mt-3 border-t border-line pt-2.5">
            <div className="mb-1.5 flex items-center justify-between text-[12px]">
              <span className="font-medium text-ink">
                {formatShortDate(selectedDate)}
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
              <p className="text-[12px] text-ink-faint">
                Nothing scheduled on this day.
              </p>
            ) : (
              <ul className="space-y-1.5">
                {selectedItems.map((item) => (
                  <li
                    key={item.id}
                    className="flex items-center justify-between gap-2 text-[12px]"
                  >
                    <span className="truncate text-ink">{item.title}</span>
                    <span
                      className={`shrink-0 ${
                        item.eventType === "start"
                          ? "text-sage"
                          : "text-ink-faint"
                      }`}
                    >
                      {item.eventType === "start" ? "Starts" : "Due"}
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
        {upcomingDeadlines.length === 0 ? (
          <p className="text-[12.5px] text-ink-faint">
            No deadlines set on plans, topics, or tasks yet.
          </p>
        ) : (
          <ul className="divide-y divide-line border-y border-line">
            {upcomingDeadlines.slice(0, 10).map((item) => (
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
