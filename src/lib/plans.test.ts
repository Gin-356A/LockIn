import { describe, expect, it } from "vitest";
import { buildMonthGrid, daysBetweenIso, describePlanPace } from "./plans";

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
});
