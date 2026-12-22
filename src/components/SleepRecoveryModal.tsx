import { useState } from "react";
import { formatHumanDuration } from "../lib/time";
import { ModalDialog } from "./ModalDialog";

interface SleepRecoveryModalProps {
  open: boolean;
  sleepSeconds: number;
  onResolve: (countTime: boolean) => Promise<void>;
}

export function SleepRecoveryModal({
  open,
  sleepSeconds,
  onResolve,
}: SleepRecoveryModalProps) {
  const [busy, setBusy] = useState(false);

  const handleChoice = async (countTime: boolean) => {
    setBusy(true);
    try {
      await onResolve(countTime);
    } finally {
      setBusy(false);
    }
  };

  return (
    <ModalDialog
      open={open}
      title="Welcome back"
      description={`Your computer slept for ${formatHumanDuration(sleepSeconds)}.`}
      preventDismiss
    >
      <p className="text-xs leading-relaxed text-ink-muted">
        Would you like to count that time toward your session, or discard it and
        resume right where you left off?
      </p>

      <div className="mt-5 flex flex-wrap items-center justify-end gap-2">
        <button
          type="button"
          autoFocus
          disabled={busy}
          onClick={() => handleChoice(false)}
          className="rounded-lg border border-line-strong bg-surface-2 px-3.5 py-2 text-xs font-medium text-ink transition hover:border-ink-faint disabled:opacity-50"
        >
          Discard sleep time
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={() => handleChoice(true)}
          className="rounded-lg bg-accent px-4 py-2 text-xs font-semibold text-accent-ink transition hover:bg-accent-hover disabled:opacity-50"
        >
          Count this time
        </button>
      </div>
    </ModalDialog>
  );
}
