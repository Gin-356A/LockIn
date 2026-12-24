import { useEffect, useState } from "react";
import type { Task } from "../types/models";
import { ModalDialog } from "./ModalDialog";

interface RolloverModalProps {
  open: boolean;
  candidates: Task[];
  availableSlots: number;
  onResolve: (acceptedIds: string[], dismissedIds: string[]) => Promise<void>;
}

export function RolloverModal({
  open,
  candidates,
  availableSlots,
  onResolve,
}: RolloverModalProps) {
  const [selected, setSelected] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setSelected([]);
      setError(null);
    }
  }, [open, candidates]);

  const toggle = (id: string) => {
    setError(null);
    setSelected((prev) => {
      if (prev.includes(id)) {
        return prev.filter((item) => item !== id);
      }
      if (prev.length >= availableSlots) {
        setError(
          `You can add at most ${availableSlots} more focus task${availableSlots === 1 ? "" : "s"} today.`
        );
        return prev;
      }
      return [...prev, id];
    });
  };

  const handleConfirm = async () => {
    setSaving(true);
    setError(null);
    try {
      const acceptedSet = new Set(selected);
      const dismissedIds = candidates
        .map((c) => c.id)
        .filter((id) => !acceptedSet.has(id));
      await onResolve(selected, dismissedIds);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <ModalDialog
      open={open}
      title="Unfinished from earlier"
      description="Nothing was added automatically. Pick any task you'd like in Today's Focus, or keep them in your backlog."
      preventDismiss
    >
      <div className="space-y-2">
        {candidates.map((task) => {
          const isChecked = selected.includes(task.id);
          return (
            <label
              key={task.id}
              className={`flex cursor-pointer items-start gap-3 rounded-lg border p-3 transition ${
                isChecked
                  ? "border-accent bg-accent/10"
                  : "border-line bg-desk hover:border-line-strong"
              }`}
            >
              <input
                type="checkbox"
                checked={isChecked}
                onChange={() => toggle(task.id)}
                className="mt-0.5 h-4 w-4"
              />
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-medium text-ink">
                  {task.title}
                </span>
                <span className="mt-0.5 block text-xs text-ink-faint">
                  First step → {task.firstStep}
                </span>
              </span>
            </label>
          );
        })}
      </div>

      {error ? (
        <p role="alert" className="mt-3 text-xs text-danger">
          {error}
        </p>
      ) : null}

      <div className="mt-5 flex items-center justify-end gap-2">
        <button
          type="button"
          disabled={saving}
          onClick={() => onResolve([], candidates.map((c) => c.id))}
          className="rounded-lg px-3.5 py-2 text-xs font-medium text-ink-muted transition hover:bg-surface-2 hover:text-ink"
        >
          Keep in backlog
        </button>
        <button
          type="button"
          autoFocus
          disabled={saving}
          onClick={handleConfirm}
          className="rounded-lg bg-accent px-4 py-2 text-xs font-semibold text-accent-ink transition hover:bg-accent-hover disabled:opacity-50"
        >
          {saving
            ? "Updating…"
            : selected.length > 0
              ? `Add ${selected.length} to Today`
              : "Start fresh"}
        </button>
      </div>
    </ModalDialog>
  );
}
