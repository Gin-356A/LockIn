import { describe, expect, it } from "vitest";
import {
  buildMonthGrid,
  daysBetweenIso,
  describeDeadline,
  describePlanPace,
  formatDateRange,
} from "./plans";

describe("study plan pace & calendar helpers", () => {
  it("computes days between ISO dates accurately", () => {
    expect(daysBetweenIso("2026-12-22", "2026-12-22")).toBe(0);
    expect(daysBetweenIso("2026-12-22", "2027-01-01")).toBe(10);
    expect(daysBetweenIso("2026-12-22", "2026-12-20")).toBe(-2);
  });

  it("describes calm study pace cleanly", () => {
    expect(describePlanPace(0, "2027-01-10", "2026-12-22")).toBe(
      "All topics covered"
    );
    expect(describePlanPace(5, "2027-01-01", "2026-12-22")).toBe(
      "10 days left · ~1 topic every 2 days"
    );
    expect(describePlanPace(10, "2026-12-27", "2026-12-22")).toBe(
      "5 days left · ~2 topics/day"
    );
    expect(describePlanPace(3, null, "2026-12-22")).toBe("3 topics left");
  });

  it("builds valid calendar month grid", () => {
    const dec2026 = buildMonthGrid(2026, 11);
    const nonNull = dec2026.filter(Boolean);
    expect(nonNull.length).toBe(31);
    expect(nonNull[0]).toBe("2026-12-01");
    expect(nonNull[30]).toBe("2026-12-31");
  });

  it("describes topic and task deadlines concisely without timezone drift", () => {
    expect(describeDeadline("2026-12-20", "2026-12-22")).toEqual({
      label: "2d overdue",
      tone: "overdue",
      daysLeft: -2,
    });
    expect(describeDeadline("2026-12-22", "2026-12-22")).toEqual({
      label: "Due today",
      tone: "today",
      daysLeft: 0,
    });
    expect(describeDeadline("2026-12-23", "2026-12-22")).toEqual({
      label: "Due tomorrow",
      tone: "soon",
      daysLeft: 1,
    });
    expect(describeDeadline("2026-12-27", "2026-12-22")).toEqual({
      label: "Due in 5d",
      tone: "soon",
      daysLeft: 5,
    });
    const far = describeDeadline("2027-01-20", "2026-12-22");
    expect(far.tone).toBe("upcoming");
    expect(far.daysLeft).toBe(29);
    expect(far.label).toContain("Due ");
  });

  it("handles future start dates in pace and range helpers", () => {
    const pace = describePlanPace(4, "2027-01-10", "2026-12-26", "2027-01-02");
    expect(pace).toContain("Starts ");
    expect(pace).toContain("8d window");

    const range = formatDateRange("2026-12-27", "2027-01-05");
    expect(range).toContain("→");
    expect(formatDateRange(null, null)).toBeNull();
  });
});
