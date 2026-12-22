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
      description="No judgment — noting why helps you spot patterns in your daily review."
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
                className={`rounded-xl border px-3 py-2.5 text-left text-sm transition ${
                  active
                    ? "border-emerald-500 bg-emerald-500/15 text-emerald-200"
                    : "border-zinc-800 bg-zinc-950 text-zinc-300 hover:border-zinc-700"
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
              className="block text-sm font-medium text-zinc-200"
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
              className="mt-1.5 w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3.5 py-2.5 text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-emerald-500 focus:outline-none"
            />
          </div>
        ) : null}

        {error ? (
          <p role="alert" className="text-xs text-red-400">
            {error}
          </p>
        ) : null}

        <div className="flex items-center justify-end gap-2.5 pt-1">
          <button
            type="button"
            autoFocus={selected !== "Other"}
            onClick={onClose}
            className="rounded-xl px-4 py-2 text-sm font-medium text-zinc-300 transition hover:bg-zinc-800"
          >
            Keep going
          </button>
          <button
            type="submit"
            disabled={saving}
            className="rounded-xl bg-zinc-100 px-4 py-2 text-sm font-semibold text-zinc-950 transition hover:bg-white disabled:opacity-50"
          >
            {saving ? "Stopping..." : "Stop session"}
          </button>
        </div>
      </form>
    </ModalDialog>
  );
}
