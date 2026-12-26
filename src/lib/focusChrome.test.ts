import { describe, expect, it } from "vitest";
import {
  shouldAutoHideChrome,
  shouldAutoHideTopBar,
  toggleChromeOverride,
} from "./focusChrome";

describe("focusChrome auto-hide policy", () => {
  it("auto-hides sidebar during running work sessions or PDF study, not during breaks or idle", () => {
    expect(
      shouldAutoHideChrome({
        timerStatus: "idle",
        timerPhase: "work",
        isPdfStudy: false,
        isYouTubeStudy: false,
        override: "auto",
      })
    ).toBe(false);

    expect(
      shouldAutoHideChrome({
        timerStatus: "running",
        timerPhase: "work",
        isPdfStudy: false,
        isYouTubeStudy: false,
        override: "auto",
      })
    ).toBe(true);

    expect(
      shouldAutoHideChrome({
        timerStatus: "running",
        timerPhase: "short_break",
        isPdfStudy: false,
        isYouTubeStudy: false,
        override: "auto",
      })
    ).toBe(false);

    expect(
      shouldAutoHideChrome({
        timerStatus: "idle",
        timerPhase: "work",
        isPdfStudy: true,
        isYouTubeStudy: false,
        override: "auto",
      })
    ).toBe(true);
  });

  it("keeps PDF top timer bar visible while idle and hides it once work focus runs", () => {
    expect(
      shouldAutoHideTopBar({
        timerStatus: "idle",
        timerPhase: "work",
        isPdfStudy: true,
        isYouTubeStudy: false,
        override: "auto",
      })
    ).toBe(false);

    expect(
      shouldAutoHideTopBar({
        timerStatus: "running",
        timerPhase: "work",
        isPdfStudy: true,
        isYouTubeStudy: false,
        override: "auto",
      })
    ).toBe(true);

    expect(
      shouldAutoHideTopBar({
        timerStatus: "running",
        timerPhase: "work",
        isPdfStudy: true,
        isYouTubeStudy: false,
        override: "pinned",
      })
    ).toBe(false);
  });

  it("respects pinned/hidden overrides and toggles cleanly", () => {
    const runningInput = {
      timerStatus: "running" as const,
      timerPhase: "work" as const,
      isPdfStudy: false,
      isYouTubeStudy: false,
      override: "auto" as const,
    };

    expect(toggleChromeOverride(runningInput)).toBe("pinned");
    expect(
      toggleChromeOverride({ ...runningInput, override: "pinned" })
    ).toBe("auto");

    const idleInput = {
      timerStatus: "idle" as const,
      timerPhase: "work" as const,
      isPdfStudy: false,
      isYouTubeStudy: false,
      override: "auto" as const,
    };
    expect(toggleChromeOverride(idleInput)).toBe("hidden");
    expect(
      toggleChromeOverride({ ...idleInput, override: "hidden" })
    ).toBe("pinned");
  });
});
