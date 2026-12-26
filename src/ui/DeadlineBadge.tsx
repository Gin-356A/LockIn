import { describeDeadline } from "../lib/plans";

interface DeadlineBadgeProps {
  deadline: string | null;
  todayDate: string;
  compact?: boolean;
}

export function DeadlineBadge({
  deadline,
  todayDate,
  compact = false,
}: DeadlineBadgeProps) {
  if (!deadline) {
    return (
      <span className="text-[12px] text-ink-faint">
        {compact ? "—" : "No deadline"}
      </span>
    );
  }

  const info = describeDeadline(deadline, todayDate);
  const toneClass =
    info.tone === "overdue"
      ? "text-danger"
      : info.tone === "today"
        ? "text-amber font-medium"
        : info.tone === "soon"
          ? "text-ink"
          : "text-ink-muted";

  return (
    <span
      title={`Deadline: ${deadline}`}
      className={`inline-flex items-center whitespace-nowrap text-[12px] tabular-nums ${toneClass}`}
    >
      {info.label}
    </span>
  );
}
