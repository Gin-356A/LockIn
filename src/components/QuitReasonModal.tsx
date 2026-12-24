import { useEffect, useId, useState, type FormEvent } from "react";
import { ModalDialog } from "./ModalDialog";

const PRESET_REASONS = [
  "Task felt too big",
  "Got distracted",
  "Needed a break",
  "Interrupted",
  "Finished early",
  "Other",
] as const;

interface QuitReasonModalProps {
  open: boolean;
  onClose: () => void;
  onConfirm: (reason: string) => Promise<void>;
}

export function QuitReasonModal({
  open,
  onClose,
  onConfirm,
}: QuitReasonModalProps) {
  const [selected, setSelected] = useState<string>("Needed a break");
  const [customReason, setCustomReason] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const customId = useId();

  useEffect(() => {
    if (open) {
      setSelected("Needed a break");
      setCustomReason("");
      setError(null);
    }
  }, [open]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const finalReason =
      selected === "Other" ? customReason.trim() : selected;
    if (!finalReason) {
      setError("Please enter a short note for stopping early.");
      return;
    }

    setSaving(true);
    setError(null);
    try {
      await onConfirm(finalReason);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      title="Stopping early?"
      description="No guilt — noting why helps spot patterns in your daily review."
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid grid-cols-2 gap-2">
          {PRESET_REASONS.map((reason) => {
            const active = selected === reason;
            return (
              <button
                key={reason}
                type="button"
                onClick={() => {
                  setSelected(reason);
                  setError(null);
                }}
                className={`rounded-lg border px-3 py-2 text-left text-xs font-medium transition ${
                  active
                    ? "border-accent bg-accent/10 text-ink"
                    : "border-line bg-desk text-ink-muted hover:border-line-strong hover:text-ink"
                }`}
              >
                {reason}
              </button>
            );
          })}
        </div>

        {selected === "Other" ? (
          <div>
            <label
              htmlFor={customId}
              className="block text-xs font-medium text-ink-muted"
            >
              Brief reason
            </label>
            <input
              id={customId}
              type="text"
              required
              autoFocus
              value={customReason}
              onChange={(e) => setCustomReason(e.target.value)}
              placeholder="e.g., Needed to look up notes first"
              className="mt-1.5 w-full rounded-lg border border-line-strong bg-desk px-3 py-2 text-sm text-ink placeholder:text-ink-faint focus:border-accent focus:outline-none"
            />
          </div>
        ) : null}

        {error ? (
          <p role="alert" className="text-xs text-danger">
            {error}
          </p>
        ) : null}

        <div className="flex items-center justify-end gap-2 pt-1">
          <button
            type="button"
            autoFocus={selected !== "Other"}
            onClick={onClose}
            className="rounded-lg px-3.5 py-2 text-xs font-medium text-ink-muted transition hover:bg-surface-2 hover:text-ink"
          >
            Keep going
          </button>
          <button
            type="submit"
            disabled={saving}
            className="rounded-md bg-accent px-3.5 py-1.5 text-xs font-medium text-accent-ink transition hover:bg-accent-hover disabled:opacity-50"
          >
            {saving ? "Stopping…" : "Stop session"}
          </button>
        </div>
      </form>
    </ModalDialog>
  );
}
