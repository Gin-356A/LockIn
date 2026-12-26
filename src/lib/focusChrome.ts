import type { TimerPhase, TimerStatus } from "../types/models";

export type ChromeOverride = "auto" | "pinned" | "hidden";

export interface FocusChromeInput {
  timerStatus: TimerStatus;
  timerPhase: TimerPhase;
  isPdfStudy: boolean;
  isYouTubeStudy: boolean;
  override: ChromeOverride;
}

/**
 * Determines whether the left sidebar (and secondary study chrome) should auto-hide
 * into edge-hover drawers.
 *
 * Auto-hides whenever a work focus session is actively running OR while reading a PDF.
 */
export function shouldAutoHideChrome(input: FocusChromeInput): boolean {
  if (input.override === "pinned") return false;
  if (input.override === "hidden") return true;

  const isRunningWork =
    input.timerStatus === "running" && input.timerPhase === "work";
  return isRunningWork || input.isPdfStudy;
}

/**
 * Determines whether the top TimerBar / PDF toolbar should auto-hide into a top edge drawer.
 *
 * Kept visible while the timer is idle so "Start focus" and PDF controls are immediately
 * reachable; auto-hides once a work focus session starts (or when manually hidden).
 */
export function shouldAutoHideTopBar(input: FocusChromeInput): boolean {
  if (input.override === "pinned") return false;
  if (input.override === "hidden") return true;

  return input.timerStatus === "running" && input.timerPhase === "work";
}

/**
 * Cycles the user override cleanly when pressing the toggle shortcut (Ctrl+\)
 * or clicking the Pin / Focus Mode button.
 */
export function toggleChromeOverride(input: FocusChromeInput): ChromeOverride {
  const currentlyHidden = shouldAutoHideChrome(input);
  if (currentlyHidden) {
    return "pinned";
  }
  const autoWouldHide = shouldAutoHideChrome({ ...input, override: "auto" });
  return autoWouldHide ? "auto" : "hidden";
}
