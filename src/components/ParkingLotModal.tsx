import { useEffect, useId, useState, type FormEvent } from "react";
import { ModalDialog } from "./ModalDialog";

interface ParkingLotModalProps {
  open: boolean;
  onClose: () => void;
  onSave: (content: string) => Promise<void>;
}

export function ParkingLotModal({
  open,
  onClose,
  onSave,
}: ParkingLotModalProps) {
  const [content, setContent] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inputId = useId();

  useEffect(() => {
    if (open) {
      setContent("");
      setError(null);
    }
  }, [open]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const trimmed = content.trim();
    if (!trimmed) {
      setError("Type the thought first, then hit Enter.");
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await onSave(trimmed);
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
      title="Park a distracting thought"
      description="Drop it here and review it during your break — stay in your session."
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label htmlFor={inputId} className="sr-only">
            Thought to save
          </label>
          <input
            id={inputId}
            type="text"
            autoFocus
            required
            value={content}
            onChange={(e) => {
              setContent(e.target.value);
              setError(null);
            }}
            placeholder="e.g., Call Alex back, check if electricity bill was paid…"
            className="w-full rounded-lg border border-line-strong bg-desk px-3.5 py-2.5 text-sm text-ink placeholder:text-ink-faint focus:border-accent focus:outline-none"
          />
          {error ? (
            <p role="alert" className="mt-1.5 text-xs text-red-400">
              {error}
            </p>
          ) : null}
        </div>

        <div className="flex items-center justify-between pt-1">
          <span className="font-mono text-[10px] text-ink-faint">
            Enter to save · Esc to return
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg px-3 py-1.5 text-xs font-medium text-ink-muted hover:bg-surface-2 hover:text-ink"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-lg bg-accent px-4 py-1.5 text-xs font-semibold text-accent-ink hover:bg-accent-hover disabled:opacity-50"
            >
              {saving ? "Saving…" : "Park thought"}
            </button>
          </div>
        </div>
      </form>
    </ModalDialog>
  );
}
