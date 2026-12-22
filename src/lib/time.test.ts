import { describe, expect, it } from "vitest";
import {
  formatCountdown,
  formatHumanDuration,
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

  it("formats human-readable durations", () => {
    expect(formatHumanDuration(45)).toBe("45s");
    expect(formatHumanDuration(300)).toBe("5m");
    expect(formatHumanDuration(325)).toBe("5m 25s");
    expect(formatHumanDuration(3900)).toBe("1h 5m");
  });

  it("returns readable labels and clamped percentages", () => {
    expect(phaseLabel("work")).toBe("Focus");
    expect(phaseLabel("short_break")).toBe("Short Break");
    expect(phaseLabel("long_break")).toBe("Long Break");
    expect(progressPercent(750, 1500)).toBe(50);
    expect(progressPercent(2000, 1500)).toBe(100);
    expect(progressPercent(10, 0)).toBe(0);
  });
});
