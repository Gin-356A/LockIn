import { useEffect, useState, type FormEvent } from "react";
import { formatHumanDuration } from "../../lib/time";
import { sounds, TONE_OPTIONS } from "../../lib/sound";
import { useWorkspace } from "../../store/WorkspaceContext";
import { Dialog } from "../../ui/Dialog";
import type { SoundTone } from "../../types/models";

const QUICK_QUIT_REASONS = [
  "Finished early",
  "Got distracted",
  "Needed a break",
  "Hit a blocker",
  "Interrupted",
];

export function GlobalModals() {
  const {
    timer,
    timerSettings,
    soundSettings,
    quitModalOpen,
    setQuitModalOpen,
    stopTimerEarly,
    parkingModalOpen,
    setParkingModalOpen,
    addParkingLotItem,
    fiveMinOffer,
    setFiveMinOffer,
    startFocus,
    resolveSleep,
    rolloverCandidates,
    resolveRollover,
    timerSettingsOpen,
    setTimerSettingsOpen,
    saveTimerSettings,
    saveSoundSettings,
  } = useWorkspace();

  return (
    <>
      <QuitReasonDialog
        open={quitModalOpen}
        onClose={() => setQuitModalOpen(false)}
        onSubmit={stopTimerEarly}
      />
      <ParkingLotDialog
        open={parkingModalOpen}
        onClose={() => setParkingModalOpen(false)}
        onSave={addParkingLotItem}
      />
      <FiveMinContinueDialog
        open={Boolean(fiveMinOffer)}
        remainingSeconds={fiveMinOffer?.remainingFullWorkSeconds ?? 0}
        onContinue={() => {
          const offer = fiveMinOffer;
          setFiveMinOffer(null);
          if (offer) {
            void startFocus(offer.taskId, {
              phase: "work",
              mode: "pomodoro",
              customSeconds: offer.remainingFullWorkSeconds,
            });
          }
        }}
        onStop={() => setFiveMinOffer(null)}
      />
      <SleepRecoveryDialog
        open={timer.status === "awaiting_sleep_decision"}
        sleepSeconds={timer.pendingSleepSeconds}
        onResolve={resolveSleep}
      />
      <RolloverDialog
        candidates={rolloverCandidates}
        onResolve={resolveRollover}
      />
      <TimerSettingsDialog
        open={timerSettingsOpen}
        timerSettings={timerSettings}
        soundSettings={soundSettings}
        onClose={() => setTimerSettingsOpen(false)}
        onSaveTimer={saveTimerSettings}
        onSaveSound={saveSoundSettings}
      />
    </>
  );
}

function QuitReasonDialog({
  open,
  onClose,
  onSubmit,
}: {
  open: boolean;
  onClose: () => void;
  onSubmit: (reason: string) => Promise<boolean>;
}) {
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);

  const handleConfirm = async (value: string) => {
    const trimmed = value.trim();
    if (!trimmed || busy) return;
    setBusy(true);
    const ok = await onSubmit(trimmed);
    setBusy(false);
    if (ok) {
      setReason("");
    }
  };

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Stop session early?"
      description="Note why you stopped so patterns show up cleanly in Review."
      maxWidthClass="max-w-md"
    >
      <div className="flex flex-wrap gap-1.5">
        {QUICK_QUIT_REASONS.map((preset) => (
          <button
            key={preset}
            type="button"
            onClick={() => void handleConfirm(preset)}
            disabled={busy}
            className="rounded-md border border-line bg-surface px-2.5 py-1 text-[12.5px] text-ink transition-colors hover:bg-surface-hover"
          >
            {preset}
          </button>
        ))}
      </div>

      <form
        className="mt-4 space-y-3"
        onSubmit={(e) => {
          e.preventDefault();
          void handleConfirm(reason);
        }}
      >
        <input
          type="text"
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          placeholder="Or type a short reason..."
          autoFocus
          className="w-full rounded-md border border-line bg-canvas px-3 py-2 text-[13.5px] text-ink placeholder:text-ink-faint"
        />
        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-md px-3 py-1.5 text-[13px] text-ink-muted hover:bg-surface-hover hover:text-ink"
          >
            Keep focusing
          </button>
          <button
            type="submit"
            disabled={!reason.trim() || busy}
            className="rounded-md bg-danger px-3.5 py-1.5 text-[13px] font-medium text-white transition-opacity disabled:opacity-40"
          >
            Stop session
          </button>
        </div>
      </form>
    </Dialog>
  );
}

function ParkingLotDialog({
  open,
  onClose,
  onSave,
}: {
  open: boolean;
  onClose: () => void;
  onSave: (content: string) => Promise<boolean>;
}) {
  const [text, setText] = useState("");
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const trimmed = text.trim();
    if (!trimmed || saving) return;
    setSaving(true);
    const ok = await onSave(trimmed);
    setSaving(false);
    if (ok) {
      setText("");
      onClose();
    }
  };

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Park a thought"
      description="Drop it in Mind Dump and return straight to studying."
      maxWidthClass="max-w-md"
    >
      <form onSubmit={(e) => void handleSubmit(e)} className="space-y-3">
        <input
          type="text"
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="e.g. Reply to advisor email after this round"
          autoFocus
          className="w-full rounded-md border border-line bg-canvas px-3 py-2 text-[13.5px] text-ink placeholder:text-ink-faint"
        />
        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-md px-3 py-1.5 text-[13px] text-ink-muted hover:bg-surface-hover hover:text-ink"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={!text.trim() || saving}
            className="rounded-md bg-accent px-3.5 py-1.5 text-[13px] font-medium text-accent-ink hover:bg-accent-hover disabled:opacity-40"
          >
            Save thought
          </button>
        </div>
      </form>
    </Dialog>
  );
}

function FiveMinContinueDialog({
  open,
  remainingSeconds,
  onContinue,
  onStop,
}: {
  open: boolean;
  remainingSeconds: number;
  onContinue: () => void;
  onStop: () => void;
}) {
  return (
    <Dialog
      open={open}
      onClose={onStop}
      title="First 5 minutes complete"
      description="You got past the hardest part. Want to keep going for the rest of the round?"
      maxWidthClass="max-w-md"
    >
      <div className="flex justify-end gap-2 pt-1">
        <button
          type="button"
          onClick={onStop}
          className="rounded-md px-3 py-1.5 text-[13px] text-ink-muted hover:bg-surface-hover hover:text-ink"
        >
          Stop here
        </button>
        <button
          type="button"
          onClick={onContinue}
          autoFocus
          className="rounded-md bg-accent px-3.5 py-1.5 text-[13px] font-medium text-accent-ink hover:bg-accent-hover"
        >
          Continue ({formatHumanDuration(remainingSeconds)})
        </button>
      </div>
    </Dialog>
  );
}

function SleepRecoveryDialog({
  open,
  sleepSeconds,
  onResolve,
}: {
  open: boolean;
  sleepSeconds: number;
  onResolve: (countTime: boolean) => Promise<void>;
}) {
  return (
    <Dialog
      open={open}
      onClose={() => {}}
      dismissible={false}
      title="Welcome back"
      description={`Your computer paused for ${formatHumanDuration(sleepSeconds)} during a focus round.`}
      maxWidthClass="max-w-md"
    >
      <p className="text-[13px] text-ink-muted">
        Should that time count toward your active session, or resume right where you left off?
      </p>
      <div className="mt-4 flex justify-end gap-2">
        <button
          type="button"
          onClick={() => void onResolve(false)}
          autoFocus
          className="rounded-md border border-line bg-surface px-3.5 py-1.5 text-[13px] text-ink hover:bg-surface-hover"
        >
          Do not count
        </button>
        <button
          type="button"
          onClick={() => void onResolve(true)}
          className="rounded-md bg-accent px-3.5 py-1.5 text-[13px] font-medium text-accent-ink hover:bg-accent-hover"
        >
          Count time
        </button>
      </div>
    </Dialog>
  );
}

function RolloverDialog({
  candidates,
  onResolve,
}: {
  candidates: { id: string; title: string; firstStep: string }[];
  onResolve: (accepted: string[], dismissed: string[]) => Promise<void>;
}) {
  const [selected, setSelected] = useState<Record<string, boolean>>({});
  const open = candidates.length > 0;

  const toggle = (id: string) =>
    setSelected((prev) => ({ ...prev, [id]: !prev[id] }));

  const handleApply = async () => {
    const accepted = candidates.filter((c) => selected[c.id]).map((c) => c.id);
    const dismissed = candidates
      .filter((c) => !selected[c.id])
      .map((c) => c.id);
    await onResolve(accepted, dismissed);
    setSelected({});
  };

  return (
    <Dialog
      open={open}
      onClose={() =>
        void onResolve(
          [],
          candidates.map((c) => c.id)
        )
      }
      title="Unfinished focus tasks from earlier"
      description="Pick any you want to bring into Today (up to 3 total), or leave them in your backlog."
      maxWidthClass="max-w-md"
    >
      <ul className="space-y-2">
        {candidates.map((task) => {
          const checked = Boolean(selected[task.id]);
          return (
            <li key={task.id}>
              <label className="flex cursor-pointer items-start gap-2.5 rounded-md border border-line bg-canvas px-3 py-2 hover:bg-surface-hover">
                <input
                  type="checkbox"
                  checked={checked}
                  onChange={() => toggle(task.id)}
                  className="mt-1"
                />
                <span className="min-w-0">
                  <span className="block text-[13.5px] font-medium text-ink">
                    {task.title}
                  </span>
                  <span className="block text-[12px] text-ink-muted">
                    {task.firstStep}
                  </span>
                </span>
              </label>
            </li>
          );
        })}
      </ul>
      <div className="mt-4 flex justify-end gap-2">
        <button
          type="button"
          onClick={() =>
            void onResolve(
              [],
              candidates.map((c) => c.id)
            )
          }
          className="rounded-md px-3 py-1.5 text-[13px] text-ink-muted hover:bg-surface-hover hover:text-ink"
        >
          Keep in backlog
        </button>
        <button
          type="button"
          onClick={() => void handleApply()}
          className="rounded-md bg-accent px-3.5 py-1.5 text-[13px] font-medium text-accent-ink hover:bg-accent-hover"
        >
          Continue
        </button>
      </div>
    </Dialog>
  );
}

function TimerSettingsDialog({
  open,
  timerSettings,
  soundSettings,
  onClose,
  onSaveTimer,
  onSaveSound,
}: {
  open: boolean;
  timerSettings: {
    workMinutes: number;
    shortBreakMinutes: number;
    longBreakMinutes: number;
    roundsBeforeLongBreak: number;
  };
  soundSettings: {
    enabled: boolean;
    tone: SoundTone;
    volume: number;
  };
  onClose: () => void;
  onSaveTimer: (next: typeof timerSettings) => Promise<void>;
  onSaveSound: (next: typeof soundSettings) => Promise<void>;
}) {
  const [work, setWork] = useState(timerSettings.workMinutes);
  const [shortBreak, setShortBreak] = useState(timerSettings.shortBreakMinutes);
  const [longBreak, setLongBreak] = useState(timerSettings.longBreakMinutes);
  const [rounds, setRounds] = useState(timerSettings.roundsBeforeLongBreak);
  const [soundEnabled, setSoundEnabled] = useState(soundSettings.enabled);
  const [tone, setTone] = useState<SoundTone>(soundSettings.tone);
  const [volume, setVolume] = useState(soundSettings.volume);

  useEffect(() => {
    if (!open) return;
    setWork(timerSettings.workMinutes);
    setShortBreak(timerSettings.shortBreakMinutes);
    setLongBreak(timerSettings.longBreakMinutes);
    setRounds(timerSettings.roundsBeforeLongBreak);
    setSoundEnabled(soundSettings.enabled);
    setTone(soundSettings.tone);
    setVolume(soundSettings.volume);
  }, [open, timerSettings, soundSettings]);

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    await onSaveTimer({
      workMinutes: Math.max(1, Math.min(180, work)),
      shortBreakMinutes: Math.max(1, Math.min(60, shortBreak)),
      longBreakMinutes: Math.max(1, Math.min(90, longBreak)),
      roundsBeforeLongBreak: Math.max(1, Math.min(10, rounds)),
    });
    await onSaveSound({
      enabled: soundEnabled,
      tone,
      volume,
    });
    onClose();
  };

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Timer & chime settings"
      maxWidthClass="max-w-md"
    >
      <form onSubmit={(e) => void handleSave(e)} className="space-y-4">
        <div className="grid grid-cols-2 gap-3">
          <label className="block text-[12.5px] text-ink-muted">
            Focus (min)
            <input
              type="number"
              min={1}
              max={180}
              value={work}
              onChange={(e) => setWork(Number(e.target.value))}
              className="mt-1 w-full rounded-md border border-line bg-canvas px-2.5 py-1.5 text-[13.5px] tabular-nums text-ink"
            />
          </label>
          <label className="block text-[12.5px] text-ink-muted">
            Short break (min)
            <input
              type="number"
              min={1}
              max={60}
              value={shortBreak}
              onChange={(e) => setShortBreak(Number(e.target.value))}
              className="mt-1 w-full rounded-md border border-line bg-canvas px-2.5 py-1.5 text-[13.5px] tabular-nums text-ink"
            />
          </label>
          <label className="block text-[12.5px] text-ink-muted">
            Long break (min)
            <input
              type="number"
              min={1}
              max={90}
              value={longBreak}
              onChange={(e) => setLongBreak(Number(e.target.value))}
              className="mt-1 w-full rounded-md border border-line bg-canvas px-2.5 py-1.5 text-[13.5px] tabular-nums text-ink"
            />
          </label>
          <label className="block text-[12.5px] text-ink-muted">
            Rounds before long break
            <input
              type="number"
              min={1}
              max={10}
              value={rounds}
              onChange={(e) => setRounds(Number(e.target.value))}
              className="mt-1 w-full rounded-md border border-line bg-canvas px-2.5 py-1.5 text-[13.5px] tabular-nums text-ink"
            />
          </label>
        </div>

        <div className="border-t border-line pt-3">
          <label className="flex items-center justify-between text-[13px] text-ink">
            <span>Completion chime</span>
            <input
              type="checkbox"
              checked={soundEnabled}
              onChange={(e) => setSoundEnabled(e.target.checked)}
            />
          </label>

          {soundEnabled && (
            <div className="mt-2.5 flex items-center gap-2">
              <select
                value={tone}
                onChange={(e) => setTone(e.target.value as SoundTone)}
                aria-label="Chime tone"
                className="flex-1 rounded-md border border-line bg-canvas px-2.5 py-1.5 text-[13px] text-ink"
              >
                {TONE_OPTIONS.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.label}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => sounds.preview(tone, volume)}
                className="rounded-md border border-line bg-surface px-2.5 py-1.5 text-[12.5px] text-ink hover:bg-surface-hover"
              >
                Preview
              </button>
            </div>
          )}

          {soundEnabled && (
            <label className="mt-2.5 flex items-center gap-3 text-[12px] text-ink-muted">
              Volume
              <input
                type="range"
                min={10}
                max={100}
                step={5}
                value={volume}
                onChange={(e) => setVolume(Number(e.target.value))}
                className="flex-1 accent-accent"
              />
              <span className="w-8 text-right tabular-nums">
                {Math.round(volume)}%
              </span>
            </label>
          )}
        </div>

        <div className="flex justify-end gap-2 pt-1">
          <button
            type="button"
            onClick={onClose}
            className="rounded-md px-3 py-1.5 text-[13px] text-ink-muted hover:bg-surface-hover hover:text-ink"
          >
            Cancel
          </button>
          <button
            type="submit"
            className="rounded-md bg-accent px-3.5 py-1.5 text-[13px] font-medium text-accent-ink hover:bg-accent-hover"
          >
            Save
          </button>
        </div>
      </form>
    </Dialog>
  );
}
