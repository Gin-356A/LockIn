import { describe, expect, it } from "vitest";
import { shouldAutoHideChrome, toggleChromeOverride } from "./focusChrome";

describe("focusChrome auto-hide state machine", () => {
  it("auto-hides during running work sessions and PDF study, stays visible otherwise", () => {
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

    // During breaks, chrome returns automatically (unless in PDF)
    expect(
      shouldAutoHideChrome({
        timerStatus: "running",
        timerPhase: "short_break",
        isPdfStudy: false,
        isYouTubeStudy: false,
        override: "auto",
      })
    ).toBe(false);

    // PDF study always engages auto-hide even before starting the timer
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

  it("toggles cleanly between pinned and auto/hidden overrides", () => {
    // While running work in auto mode -> toggling pins chrome open
    const pinned = toggleChromeOverride({
      timerStatus: "running",
      timerPhase: "work",
      isPdfStudy: false,
      isYouTubeStudy: false,
      override: "auto",
    });
    expect(pinned).toBe("pinned");
    expect(
      shouldAutoHideChrome({
        timerStatus: "running",
        timerPhase: "work",
        isPdfStudy: false,
        isYouTubeStudy: false,
        override: pinned,
      })
    ).toBe(false);

    // Toggling again while still running work returns to auto (which hides)
    const backToAuto = toggleChromeOverride({
      timerStatus: "running",
      timerPhase: "work",
      isPdfStudy: false,
      isYouTubeStudy: false,
      override: "pinned",
    });
    expect(backToAuto).toBe("auto");

    // While idle on Today -> toggling manually hides chrome
    const manualHidden = toggleChromeOverride({
      timerStatus: "idle",
      timerPhase: "work",
      isPdfStudy: false,
      isYouTubeStudy: false,
      override: "auto",
    });
    expect(manualHidden).toBe("hidden");
  });
});
