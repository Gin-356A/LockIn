export function daysBetweenIso(fromIso: string, toIso: string): number {
  const [fy, fm, fd] = fromIso.split("-").map(Number);
  const [ty, tm, td] = toIso.split("-").map(Number);
  const fromUtc = Date.UTC(fy, fm - 1, fd);
  const toUtc = Date.UTC(ty, tm - 1, td);
  return Math.round((toUtc - fromUtc) / 86_400_000);
}

export function formatShortDate(isoDate: string): string {
  const [y, m, d] = isoDate.split("-").map(Number);
  if (!y || !m || !d) return isoDate;
  return new Date(y, m - 1, d).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
  });
}

export function describePlanPace(
  remainingTopics: number,
  deadlineIso: string | null,
  todayIso: string,
  startDateIso?: string | null
): string {
  if (remainingTopics <= 0) {
    return "All topics covered";
  }

  const startsLater = Boolean(
    startDateIso && daysBetweenIso(todayIso, startDateIso) > 0
  );
  const startPrefix = startsLater
    ? `Starts ${formatShortDate(startDateIso!)} · `
    : "";

  if (!deadlineIso) {
    return `${startPrefix}${remainingTopics} topic${remainingTopics === 1 ? "" : "s"} left`;
  }

  const effectiveStart =
    startsLater && startDateIso ? startDateIso : todayIso;
  const daysLeft = daysBetweenIso(effectiveStart, deadlineIso);
  if (daysLeft < 0) {
    return `${remainingTopics} topic${remainingTopics === 1 ? "" : "s"} left · past ${formatShortDate(deadlineIso)}`;
  }
  if (daysLeft === 0) {
    return `${startPrefix}Due today · ${remainingTopics} topic${remainingTopics === 1 ? "" : "s"} left`;
  }
  if (daysLeft === 1) {
    return `${startPrefix}${startsLater ? "1 day window" : "Due tomorrow"} · ${remainingTopics} topic${remainingTopics === 1 ? "" : "s"} left`;
  }

  const perDay = remainingTopics / daysLeft;
  const windowLabel = startsLater ? `${daysLeft}d window` : `${daysLeft} days left`;
  if (perDay >= 1) {
    const rounded = Math.ceil(perDay);
    return `${startPrefix}${windowLabel} · ~${rounded} topic${rounded === 1 ? "" : "s"}/day`;
  }
  const everyDays = Math.max(2, Math.floor(daysLeft / remainingTopics));
  return `${startPrefix}${windowLabel} · ~1 topic every ${everyDays} days`;
}

export function formatDateRange(
  startDateIso: string | null,
  deadlineIso: string | null
): string | null {
  if (startDateIso && deadlineIso) {
    return `${formatShortDate(startDateIso)} → ${formatShortDate(deadlineIso)}`;
  }
  if (startDateIso) {
    return `Starts ${formatShortDate(startDateIso)}`;
  }
  if (deadlineIso) {
    return `Due ${formatShortDate(deadlineIso)}`;
  }
  return null;
}

export type DeadlineTone = "overdue" | "today" | "soon" | "upcoming";

export interface DeadlineInfo {
  label: string;
  tone: DeadlineTone;
  daysLeft: number;
}

export function describeDeadline(
  deadlineIso: string,
  todayIso: string
): DeadlineInfo {
  const daysLeft = daysBetweenIso(todayIso, deadlineIso);
  if (daysLeft < 0) {
    const overdueDays = Math.abs(daysLeft);
    return {
      label: `${overdueDays}d overdue`,
      tone: "overdue",
      daysLeft,
    };
  }
  if (daysLeft === 0) {
    return { label: "Due today", tone: "today", daysLeft };
  }
  if (daysLeft === 1) {
    return { label: "Due tomorrow", tone: "soon", daysLeft };
  }
  if (daysLeft <= 7) {
    return { label: `Due in ${daysLeft}d`, tone: "soon", daysLeft };
  }
  return {
    label: `Due ${formatShortDate(deadlineIso)}`,
    tone: "upcoming",
    daysLeft,
  };
}

export function buildMonthGrid(year: number, monthIndex: number): (string | null)[] {
  const firstDayOfWeek = new Date(year, monthIndex, 1).getDay(); // 0=Sun
  const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();
  const cells: (string | null)[] = [];

  for (let i = 0; i < firstDayOfWeek; i++) {
    cells.push(null);
  }
  const mm = String(monthIndex + 1).padStart(2, "0");
  for (let day = 1; day <= daysInMonth; day++) {
    cells.push(`${year}-${mm}-${String(day).padStart(2, "0")}`);
  }
  return cells;
}
