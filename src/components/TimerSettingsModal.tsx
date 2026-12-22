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
      description="Customize your Pomodoro lengths and completion tone."
    >
      <form onSubmit={handleSubmit} className="space-y-5">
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

        {/* Sound tone selector */}
        <div className="space-y-3 border-t border-zinc-800 pt-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-zinc-300">
              Sound effects
            </span>
            <button
              type="button"
              onClick={() => setSoundEnabled((prev) => !prev)}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium transition ${
                soundEnabled
                  ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-300"
                  : "border-zinc-700 bg-zinc-950 text-zinc-400"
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
                    className={`rounded-xl border px-3 py-2 text-left transition ${
                      active
                        ? "border-emerald-500 bg-emerald-500/15 text-emerald-100"
                        : "border-zinc-800 bg-zinc-950 text-zinc-300 hover:border-zinc-700"
                    }`}
                  >
                    <span className="block text-xs font-semibold">
                      {opt.label}
                    </span>
                    <span className="block text-[11px] text-zinc-400">
                      {opt.description}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-3">
              <label className="flex flex-1 items-center gap-3">
                <span className="text-xs text-zinc-400">Volume</span>
                <input
                  type="range"
                  min={10}
                  max={100}
                  step={5}
                  value={volume}
                  onChange={(e) => setVolume(Number(e.target.value))}
                  className="flex-1"
                />
                <span className="w-8 text-right font-mono text-xs text-zinc-300 tabular-nums">
                  {volume}%
                </span>
              </label>
              <button
                type="button"
                onClick={() => sounds.preview(tone, volume)}
                className="rounded-lg border border-zinc-700 bg-zinc-950 px-2.5 py-1 text-xs font-medium text-zinc-200 transition hover:border-emerald-500 hover:text-emerald-300"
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

        <div className="flex items-center justify-end gap-2.5 pt-1">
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
            {saving ? "Saving..." : "Save"}
          </button>
        </div>
      </form>
    </ModalDialog>
  );
}
