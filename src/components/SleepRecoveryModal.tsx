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
      description={`Your laptop was asleep or paused for ${formatHumanDuration(sleepSeconds)}.`}
      preventDismiss
    >
      <p className="text-sm text-zinc-300">
        Would you like to count that time toward your current session, or
        discard it and pick up right where you left off?
      </p>

      <div className="mt-5 flex flex-wrap items-center justify-end gap-2.5">
        <button
          type="button"
          autoFocus
          disabled={busy}
          onClick={() => handleChoice(false)}
          className="rounded-xl border border-zinc-700 bg-zinc-800 px-4 py-2 text-sm font-medium text-zinc-100 transition hover:bg-zinc-700 disabled:opacity-50"
        >
          Discard sleep time
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={() => handleChoice(true)}
          className="rounded-xl bg-emerald-500 px-4 py-2 text-sm font-semibold text-zinc-950 transition hover:bg-emerald-400 disabled:opacity-50"
        >
          Count this time
        </button>
      </div>
    </ModalDialog>
  );
}
