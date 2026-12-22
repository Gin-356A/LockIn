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
      title="Unfinished tasks from earlier"
      description="Nothing was added silently. Pick any task you'd like to focus on today, or leave them in your task list."
      preventDismiss
    >
      <div className="space-y-2.5">
        {candidates.map((task) => {
          const isChecked = selected.includes(task.id);
          return (
            <label
              key={task.id}
              className={`flex cursor-pointer items-start gap-3 rounded-xl border p-3.5 transition ${
                isChecked
                  ? "border-emerald-500/60 bg-emerald-500/10"
                  : "border-zinc-800 bg-zinc-950/70 hover:border-zinc-700"
              }`}
            >
              <input
                type="checkbox"
                checked={isChecked}
                onChange={() => toggle(task.id)}
                className="mt-1 h-4 w-4"
              />
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-medium text-zinc-100">
                  {task.title}
                </span>
                <span className="mt-0.5 block text-xs text-zinc-400">
                  First step: {task.firstStep}
                </span>
              </span>
            </label>
          );
        })}
      </div>

      {error ? (
        <p role="alert" className="mt-3 text-xs text-amber-300">
          {error}
        </p>
      ) : null}

      <div className="mt-5 flex items-center justify-end gap-2.5">
        <button
          type="button"
          disabled={saving}
          onClick={() => onResolve([], candidates.map((c) => c.id))}
          className="rounded-xl px-4 py-2 text-sm font-medium text-zinc-300 transition hover:bg-zinc-800"
        >
          Keep in list
        </button>
        <button
          type="button"
          autoFocus
          disabled={saving}
          onClick={handleConfirm}
          className="rounded-xl bg-emerald-500 px-4 py-2 text-sm font-semibold text-zinc-950 transition hover:bg-emerald-400 disabled:opacity-50"
        >
          {saving
            ? "Updating..."
            : selected.length > 0
              ? `Add ${selected.length} to Today`
              : "Start fresh today"}
        </button>
      </div>
    </ModalDialog>
  );
}
