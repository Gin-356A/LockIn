import { useState, type ReactNode } from "react";

interface EdgeDrawerProps {
  side: "left" | "top" | "right";
  autoHide: boolean;
  forceOpen?: boolean;
  widthClass?: string;
  ariaLabel: string;
  children: ReactNode;
}

/**
 * Renders chrome inline when `autoHide` is false, or smoothly slides it into a
 * screen-edge hover/focus drawer when `autoHide` is true.
 *
 * Uses a single stable DOM tree so child components (e.g. StudyNotesPane drafts)
 * are NEVER unmounted or reset when `autoHide` toggles.
 */
export function EdgeDrawer({
  side,
  autoHide,
  forceOpen = false,
  widthClass = "w-[236px]",
  ariaLabel,
  children,
}: EdgeDrawerProps) {
  const [hovered, setHovered] = useState(false);
  const [focusWithin, setFocusWithin] = useState(false);

  const revealed = !autoHide || hovered || focusWithin || forceOpen;

  const sensorClass =
    side === "left"
      ? "fixed inset-y-0 left-0 z-30 w-3"
      : side === "right"
        ? "fixed inset-y-0 right-0 z-30 w-3"
        : "fixed inset-x-0 top-0 z-30 h-3";

  let containerClass: string;
  if (!autoHide) {
    containerClass =
      side === "top"
        ? "shrink-0"
        : `shrink-0 h-full ${widthClass}`;
  } else if (side === "left") {
    containerClass = `edge-drawer fixed inset-y-0 left-0 z-40 ${widthClass} shadow-2xl ${
      revealed
        ? "translate-x-0 opacity-100 pointer-events-auto"
        : "-translate-x-full opacity-0 pointer-events-none"
    }`;
  } else if (side === "right") {
    containerClass = `edge-drawer fixed inset-y-0 right-0 z-40 ${widthClass} shadow-2xl ${
      revealed
        ? "translate-x-0 opacity-100 pointer-events-auto"
        : "translate-x-full opacity-0 pointer-events-none"
    }`;
  } else {
    containerClass = `edge-drawer fixed inset-x-0 top-0 z-40 shadow-xl ${
      revealed
        ? "translate-y-0 opacity-100 pointer-events-auto"
        : "-translate-y-full opacity-0 pointer-events-none"
    }`;
  }

  return (
    <>
      <div
        aria-hidden="true"
        onMouseEnter={() => {
          if (autoHide) setHovered(true);
        }}
        className={autoHide ? sensorClass : "hidden"}
      />
      <div
        aria-label={ariaLabel}
        onMouseEnter={() => {
          if (autoHide) setHovered(true);
        }}
        onMouseLeave={() => {
          if (autoHide) setHovered(false);
        }}
        onFocusCapture={() => {
          if (autoHide) setFocusWithin(true);
        }}
        onBlurCapture={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
            setFocusWithin(false);
          }
        }}
        className={containerClass}
      >
        {children}
      </div>
    </>
  );
}
