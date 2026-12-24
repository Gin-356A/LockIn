import { describe, expect, it } from "vitest";
import {
  formatCountdown,
  formatHumanDuration,
  formatRoundDuration,
  formatRoundTimestamp,
  formatStudyHours,
  phaseLabel,
  progressPercent,
} from "./time";

describe("time helpers", () => {
  it("formats countdown cleanly in MM:SS and H:MM:SS", () => {
    expect(formatCountdown(0)).toBe("00:00");
    expect(formatCountdown(5)).toBe("00:05");
    expect(formatCountdown(1500)).toBe("25:00");
    expect(formatCountdown(3661)).toBe("1:01:01");
    expect(formatCountdown(-10)).toBe("00:00");
  });

  it("formats human-readable durations and study hours", () => {
    expect(formatHumanDuration(45)).toBe("45s");
    expect(formatHumanDuration(300)).toBe("5m");
    expect(formatHumanDuration(325)).toBe("5m 25s");
    expect(formatHumanDuration(3900)).toBe("1h 5m");
    expect(formatStudyHours(0)).toBe("0m");
    expect(formatStudyHours(1800)).toBe("30m");
    expect(formatStudyHours(5400)).toBe("1.5 hrs");
    expect(formatStudyHours(36000)).toBe("10.0 hrs");
  });

  it("returns readable labels and clamped percentages", () => {
    expect(phaseLabel("work")).toBe("Focus");
    expect(phaseLabel("short_break")).toBe("Short Break");
    expect(phaseLabel("long_break")).toBe("Long Break");
    expect(progressPercent(750, 1500)).toBe(50);
    expect(progressPercent(2000, 1500)).toBe(100);
    expect(progressPercent(10, 0)).toBe(0);
  });

  it("formats round timestamps and actual-vs-planned durations cleanly", () => {
    const todayDate = new Date(2026, 11, 24, 14, 30, 0);
    const yesterdayDate = new Date(2026, 11, 23, 9, 15, 0);
    const earlierDate = new Date(2026, 11, 18, 19, 0, 0);

    expect(formatRoundTimestamp(todayDate.getTime(), "2026-12-24")).toMatch(
      /^Today, /
    );
    expect(formatRoundTimestamp(yesterdayDate.getTime(), "2026-12-24")).toMatch(
      /^Yesterday, /
    );
    expect(formatRoundTimestamp(earlierDate.getTime(), "2026-12-24")).not.toMatch(
      /^(Today|Yesterday), /
    );

    expect(formatRoundDuration(1500, 1500, "completed")).toBe("25m");
    expect(formatRoundDuration(480, 1500, "quit_early")).toBe("8m / 25m");
  });
});
