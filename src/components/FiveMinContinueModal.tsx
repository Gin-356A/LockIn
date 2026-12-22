import { useState } from "react";
import { ModalDialog } from "./ModalDialog";

interface FiveMinContinueModalProps {
  open: boolean;
  remainingMinutes: number;
  onContinue: () => Promise<void>;
  onFinishHere: () => void;
}

export function FiveMinContinueModal({
  open,
  remainingMinutes,
  onContinue,
  onFinishHere,
}: FiveMinContinueModalProps) {
  const [busy, setBusy] = useState(false);

  const handleContinue = async () => {
    setBusy(true);
    try {
      await onContinue();
    } finally {
      setBusy(false);
    }
  };

  return (
    <ModalDialog
      open={open}
      onClose={onFinishHere}
      title="5 minutes done — you started"
      description="Starting is the hardest part. Want to keep this momentum going?"
    >
      <p className="text-xs leading-relaxed text-ink-muted">
        You can roll straight into the remaining{" "}
        <span className="font-mono text-ink">{remainingMinutes} minutes</span>{" "}
        of a full session, or stop here — either way, those 5 minutes are logged.
      </p>

      <div className="mt-5 flex flex-wrap items-center justify-end gap-2">
        <button
          type="button"
          disabled={busy}
          onClick={onFinishHere}
          className="rounded-lg border border-line-strong bg-surface-2 px-3.5 py-2 text-xs font-medium text-ink transition hover:border-ink-faint"
        >
          Stop for now
        </button>
        <button
          type="button"
          autoFocus
          disabled={busy}
          onClick={() => void handleContinue()}
          className="rounded-lg bg-accent px-4 py-2 text-xs font-semibold text-accent-ink transition hover:bg-accent-hover disabled:opacity-50"
        >
          {busy ? "Starting…" : `Continue ${remainingMinutes} more min`}
        </button>
      </div>
    </ModalDialog>
  );
}
