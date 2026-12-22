import { useEffect, useState, type FormEvent } from "react";
import type { TimerSettings } from "../types/models";
import { ModalDialog } from "./ModalDialog";

interface TimerSettingsModalProps {
  open: boolean;
  settings: TimerSettings;
  onClose: () => void;
  onSave: (settings: TimerSettings) => Promise<void>;
}

export function TimerSettingsModal({
  open,
  settings,
  onClose,
  onSave,
}: TimerSettingsModalProps) {
  const [workMinutes, setWorkMinutes] = useState(settings.workMinutes);
  const [shortBreakMinutes, setShortBreakMinutes] = useState(
    settings.shortBreakMinutes
  );
  const [longBreakMinutes, setLongBreakMinutes] = useState(
    settings.longBreakMinutes
  );
  const [roundsBeforeLongBreak, setRoundsBeforeLongBreak] = useState(
    settings.roundsBeforeLongBreak
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setWorkMinutes(settings.workMinutes);
    setShortBreakMinutes(settings.shortBreakMinutes);
    setLongBreakMinutes(settings.longBreakMinutes);
    setRoundsBeforeLongBreak(settings.roundsBeforeLongBreak);
    setError(null);
  }, [open, settings]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      await onSave({
        workMinutes,
        shortBreakMinutes,
        longBreakMinutes,
        roundsBeforeLongBreak,
      });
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
      title="Timer lengths"
      description="Customize your Pomodoro rhythm. Changes apply to the next session."
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid grid-cols-2 gap-3.5">
          <label className="block">
            <span className="text-xs font-medium text-zinc-300">
              Focus (minutes)
            </span>
            <input
              type="number"
              min={1}
              max={180}
              required
              autoFocus
              value={workMinutes}
              onChange={(e) => setWorkMinutes(Number(e.target.value))}
              className="mt-1.5 w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 focus:border-emerald-500 focus:outline-none"
            />
          </label>
          <label className="block">
            <span className="text-xs font-medium text-zinc-300">
              Short break (minutes)
            </span>
            <input
              type="number"
              min={1}
              max={60}
              required
              value={shortBreakMinutes}
              onChange={(e) => setShortBreakMinutes(Number(e.target.value))}
              className="mt-1.5 w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 focus:border-emerald-500 focus:outline-none"
            />
          </label>
          <label className="block">
            <span className="text-xs font-medium text-zinc-300">
              Long break (minutes)
            </span>
            <input
              type="number"
              min={1}
              max={90}
              required
              value={longBreakMinutes}
              onChange={(e) => setLongBreakMinutes(Number(e.target.value))}
              className="mt-1.5 w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 focus:border-emerald-500 focus:outline-none"
            />
          </label>
          <label className="block">
            <span className="text-xs font-medium text-zinc-300">
              Rounds before long break
            </span>
            <input
              type="number"
              min={1}
              max={12}
              required
              value={roundsBeforeLongBreak}
              onChange={(e) => setRoundsBeforeLongBreak(Number(e.target.value))}
              className="mt-1.5 w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 focus:border-emerald-500 focus:outline-none"
            />
          </label>
        </div>

        {error ? (
          <p role="alert" className="text-xs text-red-400">
            {error}
          </p>
        ) : null}

        <div className="flex items-center justify-end gap-2.5 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl px-4 py-2 text-sm font-medium text-zinc-300 transition hover:bg-zinc-800"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={saving}
            className="rounded-xl bg-emerald-500 px-4 py-2 text-sm font-semibold text-zinc-950 transition hover:bg-emerald-400 disabled:opacity-50"
          >
            {saving ? "Saving..." : "Save rhythm"}
          </button>
        </div>
      </form>
    </ModalDialog>
  );
}
