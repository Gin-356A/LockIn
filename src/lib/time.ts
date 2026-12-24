import type { TimerPhase } from "../types/models";

export function formatCountdown(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const hours = Math.floor(safe / 3600);
  const minutes = Math.floor((safe % 3600) / 60);
  const seconds = safe % 60;

  const mm = String(minutes).padStart(2, "0");
  const ss = String(seconds).padStart(2, "0");

  if (hours > 0) {
    return `${hours}:${mm}:${ss}`;
  }
  return `${mm}:${ss}`;
}

export function formatHumanDuration(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  if (safe < 60) {
    return `${safe}s`;
  }
  const minutes = Math.floor(safe / 60);
  const seconds = safe % 60;
  if (minutes < 60) {
    return seconds > 0 ? `${minutes}m ${seconds}s` : `${minutes}m`;
  }
  const hours = Math.floor(minutes / 60);
  const remMinutes = minutes % 60;
  return remMinutes > 0 ? `${hours}h ${remMinutes}m` : `${hours}h`;
}

export function phaseLabel(phase: TimerPhase): string {
  switch (phase) {
    case "work":
      return "Focus";
    case "short_break":
      return "Short Break";
    case "long_break":
      return "Long Break";
  }
}

export function formatTodayHeader(isoDate: string): string {
  const parts = isoDate.split("-").map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) {
    return isoDate;
  }
  const date = new Date(parts[0], parts[1] - 1, parts[2]);
  return date.toLocaleDateString(undefined, {
    weekday: "long",
    month: "short",
    day: "numeric",
  });
}

export function progressPercent(elapsedSeconds: number, plannedSeconds: number): number {
  if (plannedSeconds <= 0) return 0;
  return Math.min(100, Math.max(0, (elapsedSeconds / plannedSeconds) * 100));
}

export function formatStudyHours(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const hours = safe / 3600;
  if (hours < 0.1 && safe > 0) {
    return `${Math.max(1, Math.round(safe / 60))}m`;
  }
  if (hours < 1) {
    return `${Math.round(safe / 60)}m`;
  }
  return `${hours.toFixed(1)} hrs`;
}

export function shortWeekdayLabel(isoDate: string): string {
  const parts = isoDate.split("-").map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return isoDate;
  const date = new Date(parts[0], parts[1] - 1, parts[2]);
  return date.toLocaleDateString(undefined, { weekday: "short" });
}

function localIsoFromDate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function formatRoundTimestamp(
  timestampMs: number,
  todayIso: string
): string {
  const date = new Date(timestampMs);
  if (Number.isNaN(date.getTime())) return "";

  const timeText = date.toLocaleTimeString(undefined, {
    hour: "2-digit",
    minute: "2-digit",
  });
  const dateIso = localIsoFromDate(date);
  if (dateIso === todayIso) {
    return `Today, ${timeText}`;
  }

  const [ty, tm, td] = todayIso.split("-").map(Number);
  if (ty && tm && td) {
    const yesterday = new Date(ty, tm - 1, td - 1);
    if (dateIso === localIsoFromDate(yesterday)) {
      return `Yesterday, ${timeText}`;
    }
  }

  const shortDate = date.toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
  });
  return `${shortDate}, ${timeText}`;
}

export function formatRoundDuration(
  actualSeconds: number,
  plannedSeconds: number,
  status: "completed" | "quit_early"
): string {
  const actual = formatHumanDuration(actualSeconds);
  if (status === "quit_early" && plannedSeconds > 0) {
    return `${actual} / ${formatHumanDuration(plannedSeconds)}`;
  }
  return actual;
}
