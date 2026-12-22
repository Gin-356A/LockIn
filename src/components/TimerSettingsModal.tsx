import { useEffect, useState, type FormEvent } from "react";
import { Volume2, VolumeX } from "lucide-react";
import { sounds, TONE_OPTIONS } from "../lib/sound";
import type { SoundSettings, SoundTone, TimerSettings } from "../types/models";
import { ModalDialog } from "./ModalDialog";

interface TimerSettingsModalProps {
  open: boolean;
  settings: TimerSettings;
  soundSettings: SoundSettings;
  onClose: () => void;
  onSave: (timer: TimerSettings, sound: SoundSettings) => Promise<void>;
}

export function TimerSettingsModal({
  open,
  settings,
  soundSettings,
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

  const [soundEnabled, setSoundEnabled] = useState(soundSettings.enabled);
  const [tone, setTone] = useState<SoundTone>(soundSettings.tone);
  const [volume, setVolume] = useState(soundSettings.volume);

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setWorkMinutes(settings.workMinutes);
    setShortBreakMinutes(settings.shortBreakMinutes);
    setLongBreakMinutes(settings.longBreakMinutes);
    setRoundsBeforeLongBreak(settings.roundsBeforeLongBreak);
    setSoundEnabled(soundSettings.enabled);
    setTone(soundSettings.tone);
    setVolume(soundSettings.volume);
    setError(null);
  }, [open, settings, soundSettings]);

  const handleSelectTone = (nextTone: SoundTone) => {
    setTone(nextTone);
    if (soundEnabled) {
      sounds.preview(nextTone, volume);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      await onSave(
        {
          workMinutes,
          shortBreakMinutes,
          longBreakMinutes,
          roundsBeforeLongBreak,
        },
        {
          enabled: soundEnabled,
          tone,
          volume,
        }
      );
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
      title="Timer & sound"
      description="Set your Pomodoro rhythm and completion chime."
    >
      <form onSubmit={handleSubmit} className="space-y-5">
        <div className="grid grid-cols-2 gap-3">
          <label className="block">
            <span className="text-xs text-ink-muted">Focus (min)</span>
            <input
              type="number"
              min={1}
              max={180}
              required
              autoFocus
              value={workMinutes}
              onChange={(e) => setWorkMinutes(Number(e.target.value))}
              className="mt-1 w-full rounded-lg border border-line-strong bg-desk px-3 py-2 font-mono text-sm text-ink focus:border-accent focus:outline-none"
            />
          </label>
          <label className="block">
            <span className="text-xs text-ink-muted">Short break (min)</span>
            <input
              type="number"
              min={1}
              max={60}
              required
              value={shortBreakMinutes}
              onChange={(e) => setShortBreakMinutes(Number(e.target.value))}
              className="mt-1 w-full rounded-lg border border-line-strong bg-desk px-3 py-2 font-mono text-sm text-ink focus:border-accent focus:outline-none"
            />
          </label>
          <label className="block">
            <span className="text-xs text-ink-muted">Long break (min)</span>
            <input
              type="number"
              min={1}
              max={90}
              required
              value={longBreakMinutes}
              onChange={(e) => setLongBreakMinutes(Number(e.target.value))}
              className="mt-1 w-full rounded-lg border border-line-strong bg-desk px-3 py-2 font-mono text-sm text-ink focus:border-accent focus:outline-none"
            />
          </label>
          <label className="block">
            <span className="text-xs text-ink-muted">Rounds to long break</span>
            <input
              type="number"
              min={1}
              max={12}
              required
              value={roundsBeforeLongBreak}
              onChange={(e) => setRoundsBeforeLongBreak(Number(e.target.value))}
              className="mt-1 w-full rounded-lg border border-line-strong bg-desk px-3 py-2 font-mono text-sm text-ink focus:border-accent focus:outline-none"
            />
          </label>
        </div>

        <div className="space-y-3 border-t border-line pt-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-[0.1em] text-ink-muted">
              Chime tone
            </span>
            <button
              type="button"
              onClick={() => setSoundEnabled((prev) => !prev)}
              className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-medium transition ${
                soundEnabled
                  ? "border-accent/40 bg-accent/10 text-accent"
                  : "border-line-strong bg-desk text-ink-faint"
              }`}
            >
              {soundEnabled ? (
                <>
                  <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
                  On
                </>
              ) : (
                <>
                  <VolumeX className="h-3.5 w-3.5" aria-hidden="true" />
                  Muted
                </>
              )}
            </button>
          </div>

          <div
            className={`space-y-3 transition ${soundEnabled ? "opacity-100" : "pointer-events-none opacity-40"}`}
          >
            <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
              {TONE_OPTIONS.map((opt) => {
                const active = tone === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => handleSelectTone(opt.id)}
                    className={`rounded-lg border px-3 py-2 text-left transition ${
                      active
                        ? "border-accent bg-accent/10 text-ink"
                        : "border-line bg-desk text-ink-muted hover:border-line-strong hover:text-ink"
                    }`}
                  >
                    <span className="block text-xs font-medium">
                      {opt.label}
                    </span>
                    <span className="block text-[11px] text-ink-faint">
                      {opt.description}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-3">
              <label className="flex flex-1 items-center gap-3">
                <span className="text-xs text-ink-muted">Volume</span>
                <input
                  type="range"
                  min={10}
                  max={100}
                  step={5}
                  value={volume}
                  onChange={(e) => setVolume(Number(e.target.value))}
                  className="flex-1"
                />
                <span className="w-8 text-right font-mono text-xs text-ink-muted tabular-nums">
                  {volume}%
                </span>
              </label>
              <button
                type="button"
                onClick={() => sounds.preview(tone, volume)}
                className="rounded-md border border-line-strong bg-desk px-2.5 py-1 text-xs font-medium text-ink transition hover:border-accent hover:text-accent"
              >
                Preview
              </button>
            </div>
          </div>
        </div>

        {error ? (
          <p role="alert" className="text-xs text-red-400">
            {error}
          </p>
        ) : null}

        <div className="flex items-center justify-end gap-2 pt-1">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg px-3.5 py-2 text-xs font-medium text-ink-muted transition hover:bg-surface-2 hover:text-ink"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={saving}
            className="rounded-lg bg-accent px-4 py-2 text-xs font-semibold text-accent-ink transition hover:bg-accent-hover disabled:opacity-50"
          >
            {saving ? "Saving…" : "Save"}
          </button>
        </div>
      </form>
    </ModalDialog>
  );
}
