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
 * Determines whether focus chrome (sidebar, ambient audio bar, toolbars, timer bar)
 * should auto-hide into edge-hover drawers.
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
