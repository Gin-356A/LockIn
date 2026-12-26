import { useEffect, useState, type FormEvent } from "react";
import {
  Check,
  Copy,
  Download,
  Moon,
  Plus,
  RefreshCw,
  Sun,
  Trash2,
} from "lucide-react";
import { sounds, TONE_OPTIONS } from "../../lib/sound";
import { useWorkspace } from "../../store/WorkspaceContext";
import { PageShell } from "../../ui/PageShell";
import type { UpdateCheckResult } from "../../lib/updater";
import type { BlockedKind, SoundTone } from "../../types/models";

export function SettingsPage() {
  const {
    backend,
    preferences,
    savePreferences,
    timerSettings,
    saveTimerSettings,
    soundSettings,
    saveSoundSettings,
    platformInfo,
    shortcutStatus,
    autostartEnabled,
    toggleAutostart,
    blockedItems,
    addBlockedItem,
    toggleBlockedItem,
    deleteBlockedItem,
    guardInfo,
    regenerateGuardToken,
    exportAllData,
    deleteAllData,
    showStatus,
    reportError,
  } = useWorkspace();

  // Timer & Sound drafts
  const [work, setWork] = useState(timerSettings.workMinutes);
  const [shortBreak, setShortBreak] = useState(timerSettings.shortBreakMinutes);
  const [longBreak, setLongBreak] = useState(timerSettings.longBreakMinutes);
  const [rounds, setRounds] = useState(timerSettings.roundsBeforeLongBreak);
  const [shortcutDraft, setShortcutDraft] = useState(
    preferences.parkingLotShortcut
  );

  // Updates
  const [checkingUpdate, setCheckingUpdate] = useState(false);
  const [updateResult, setUpdateResult] = useState<UpdateCheckResult | null>(
    null
  );
  const [installProgress, setInstallProgress] = useState<number | null>(null);

  // Erase confirmation
  const [confirmErase, setConfirmErase] = useState(false);

  // Distraction guard (inside collapsed Advanced <details>)
  const [blockKind, setBlockKind] = useState<BlockedKind>("website");
  const [blockValue, setBlockValue] = useState("");
  const [copiedToken, setCopiedToken] = useState(false);

  useEffect(() => {
    setWork(timerSettings.workMinutes);
    setShortBreak(timerSettings.shortBreakMinutes);
    setLongBreak(timerSettings.longBreakMinutes);
    setRounds(timerSettings.roundsBeforeLongBreak);
  }, [timerSettings]);

  useEffect(() => {
    setShortcutDraft(preferences.parkingLotShortcut);
  }, [preferences.parkingLotShortcut]);

  const handleSaveTimer = async (e: FormEvent) => {
    e.preventDefault();
    await saveTimerSettings({
      workMinutes: Math.max(1, Math.min(180, work)),
      shortBreakMinutes: Math.max(1, Math.min(60, shortBreak)),
      longBreakMinutes: Math.max(1, Math.min(90, longBreak)),
      roundsBeforeLongBreak: Math.max(1, Math.min(10, rounds)),
    });
  };

  const handleCheckUpdate = async () => {
    setCheckingUpdate(true);
    try {
      const res = await backend.checkForUpdate();
      setUpdateResult(res);
    } catch (err) {
      reportError(err);
    } finally {
      setCheckingUpdate(false);
    }
  };

  const handleInstallUpdate = async () => {
    if (!updateResult?.update) return;
    setInstallProgress(0);
    try {
      await backend.installUpdate(updateResult.update, (pct) =>
        setInstallProgress(pct)
      );
    } catch (err) {
      reportError(err);
      setInstallProgress(null);
    }
  };

  const handleAddBlocked = async (e: FormEvent) => {
    e.preventDefault();
    const val = blockValue.trim();
    if (!val) return;
    await addBlockedItem(blockKind, val);
    setBlockValue("");
  };

  const handleCopyToken = async () => {
    if (!guardInfo?.pairingToken) return;
    try {
      await navigator.clipboard.writeText(guardInfo.pairingToken);
      setCopiedToken(true);
      setTimeout(() => setCopiedToken(false), 1800);
    } catch {
      showStatus("Select and copy the pairing token manually.");
    }
  };

  return (
    <PageShell
      title="Settings"
      subtitle="Personalize your workspace rhythm, appearance, updates, and local data."
    >
      <div className="space-y-9">
        {/* 1. Appearance */}
        <section className="border-b border-line pb-7">
          <h2 className="mb-3 text-[13.5px] font-semibold text-ink">
            Appearance
          </h2>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="text-[13.5px] text-ink">Theme</div>
              <p className="text-[12.5px] text-ink-muted">
                Choose between calm charcoal dark mode and crisp paper light mode.
              </p>
            </div>
            <div className="inline-flex rounded-lg border border-line bg-surface p-0.5">
              <button
                type="button"
                aria-pressed={preferences.theme === "dark"}
                onClick={() =>
                  void savePreferences({ ...preferences, theme: "dark" })
                }
                className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-[12.5px] ${
                  preferences.theme === "dark"
                    ? "bg-canvas font-medium text-ink shadow-xs"
                    : "text-ink-muted hover:text-ink"
                }`}
              >
                <Moon className="h-3.5 w-3.5" aria-hidden="true" />
                Dark
              </button>
              <button
                type="button"
                aria-pressed={preferences.theme === "light"}
                onClick={() =>
                  void savePreferences({ ...preferences, theme: "light" })
                }
                className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-[12.5px] ${
                  preferences.theme === "light"
                    ? "bg-canvas font-medium text-ink shadow-xs"
                    : "text-ink-muted hover:text-ink"
                }`}
              >
                <Sun className="h-3.5 w-3.5" aria-hidden="true" />
                Light
              </button>
            </div>
          </div>
        </section>

        {/* 2. Pomodoro Rhythm & Chime */}
        <section className="border-b border-line pb-7">
          <h2 className="mb-3 text-[13.5px] font-semibold text-ink">
            Focus timer & chimes
          </h2>
          <form onSubmit={(e) => void handleSaveTimer(e)} className="space-y-4">
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <label className="text-[12.5px] text-ink-muted">
                Focus (min)
                <input
                  type="number"
                  min={1}
                  max={180}
                  value={work}
                  onChange={(e) => setWork(Number(e.target.value))}
                  className="mt-1 w-full rounded-md border border-line bg-surface px-2.5 py-1.5 text-[13.5px] tabular-nums text-ink"
                />
              </label>
              <label className="text-[12.5px] text-ink-muted">
                Short break
                <input
                  type="number"
                  min={1}
                  max={60}
                  value={shortBreak}
                  onChange={(e) => setShortBreak(Number(e.target.value))}
                  className="mt-1 w-full rounded-md border border-line bg-surface px-2.5 py-1.5 text-[13.5px] tabular-nums text-ink"
                />
              </label>
              <label className="text-[12.5px] text-ink-muted">
                Long break
                <input
                  type="number"
                  min={1}
                  max={90}
                  value={longBreak}
                  onChange={(e) => setLongBreak(Number(e.target.value))}
                  className="mt-1 w-full rounded-md border border-line bg-surface px-2.5 py-1.5 text-[13.5px] tabular-nums text-ink"
                />
              </label>
              <label className="text-[12.5px] text-ink-muted">
                Rounds / cycle
                <input
                  type="number"
                  min={1}
                  max={10}
                  value={rounds}
                  onChange={(e) => setRounds(Number(e.target.value))}
                  className="mt-1 w-full rounded-md border border-line bg-surface px-2.5 py-1.5 text-[13.5px] tabular-nums text-ink"
                />
              </label>
            </div>
            <button
              type="submit"
              className="rounded-md bg-accent px-3.5 py-1.5 text-[12.5px] font-medium text-accent-ink hover:bg-accent-hover"
            >
              Save timer lengths
            </button>
          </form>

          <div className="mt-5 space-y-3 border-t border-line pt-4">
            <label className="flex items-center justify-between text-[13.5px] text-ink">
              <span>Play completion chime</span>
              <input
                type="checkbox"
                checked={soundSettings.enabled}
                onChange={(e) =>
                  void saveSoundSettings({
                    ...soundSettings,
                    enabled: e.target.checked,
                  })
                }
              />
            </label>

            {soundSettings.enabled && (
              <div className="flex flex-wrap items-center gap-3">
                <select
                  value={soundSettings.tone}
                  aria-label="Completion chime tone"
                  onChange={(e) =>
                    void saveSoundSettings({
                      ...soundSettings,
                      tone: e.target.value as SoundTone,
                    })
                  }
                  className="rounded-md border border-line bg-surface px-2.5 py-1.5 text-[13px] text-ink"
                >
                  {TONE_OPTIONS.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.label}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() =>
                    sounds.preview(soundSettings.tone, soundSettings.volume)
                  }
                  className="rounded-md border border-line bg-surface px-3 py-1.5 text-[12.5px] text-ink hover:bg-surface-hover"
                >
                  Preview chime
                </button>
                <label className="flex flex-1 min-w-[160px] items-center gap-2 text-[12px] text-ink-muted">
                  Volume
                  <input
                    type="range"
                    min={10}
                    max={100}
                    step={5}
                    value={soundSettings.volume}
                    onChange={(e) =>
                      void saveSoundSettings({
                        ...soundSettings,
                        volume: Number(e.target.value),
                      })
                    }
                    className="flex-1 accent-accent"
                  />
                  <span className="w-8 text-right tabular-nums">
                    {Math.round(soundSettings.volume)}%
                  </span>
                </label>
              </div>
            )}
          </div>
        </section>

        {/* 3. Desktop & Shortcuts */}
        <section className="border-b border-line pb-7">
          <h2 className="mb-3 text-[13.5px] font-semibold text-ink">
            Desktop & shortcuts
          </h2>
          <div className="space-y-4">
            <label className="flex items-center justify-between text-[13.5px] text-ink">
              <span>Launch LockIn automatically on login</span>
              <input
                type="checkbox"
                checked={autostartEnabled}
                onChange={(e) => void toggleAutostart(e.target.checked)}
              />
            </label>

            <div>
              <div className="flex flex-wrap items-center gap-2">
                <label
                  htmlFor="parking-shortcut-input"
                  className="text-[13px] text-ink-muted"
                >
                  Quick Mind Dump shortcut
                </label>
                <input
                  id="parking-shortcut-input"
                  type="text"
                  value={shortcutDraft}
                  onChange={(e) => setShortcutDraft(e.target.value)}
                  className="w-40 rounded-md border border-line bg-surface px-2.5 py-1 font-mono text-[12.5px] text-ink"
                />
                <button
                  type="button"
                  onClick={() =>
                    void savePreferences({
                      ...preferences,
                      parkingLotShortcut: shortcutDraft.trim(),
                    })
                  }
                  className="rounded-md border border-line bg-surface px-2.5 py-1 text-[12px] text-ink hover:bg-surface-hover"
                >
                  Apply
                </button>
              </div>
              {shortcutStatus && (
                <p className="mt-1.5 text-[12px] text-ink-muted">
                  {shortcutStatus.message}
                </p>
              )}
              {platformInfo?.isWayland && (
                <p className="mt-1 font-mono text-[11.5px] text-ink-faint">
                  Ubuntu Wayland custom shortcut command:{" "}
                  <code>~/Applications/LockIn.AppImage --parking-lot</code>
                </p>
              )}
            </div>
          </div>
        </section>

        {/* 4. Signed Auto-Updates */}
        <section className="border-b border-line pb-7">
          <h2 className="mb-3 text-[13.5px] font-semibold text-ink">
            App updates
          </h2>
          <div className="space-y-3">
            <label className="flex items-center justify-between text-[13.5px] text-ink">
              <span>Check for signed releases automatically on startup</span>
              <input
                type="checkbox"
                checked={preferences.autoCheckUpdates}
                onChange={(e) =>
                  void savePreferences({
                    ...preferences,
                    autoCheckUpdates: e.target.checked,
                  })
                }
              />
            </label>

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                disabled={checkingUpdate}
                onClick={() => void handleCheckUpdate()}
                className="inline-flex items-center gap-1.5 rounded-md border border-line bg-surface px-3 py-1.5 text-[12.5px] text-ink hover:bg-surface-hover disabled:opacity-50"
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 ${checkingUpdate ? "animate-spin" : ""}`}
                  aria-hidden="true"
                />
                {checkingUpdate ? "Checking..." : "Check now"}
              </button>

              {updateResult?.status === "available" && (
                <button
                  type="button"
                  disabled={installProgress !== null}
                  onClick={() => void handleInstallUpdate()}
                  className="inline-flex items-center gap-1.5 rounded-md bg-accent px-3 py-1.5 text-[12.5px] font-medium text-accent-ink hover:bg-accent-hover disabled:opacity-50"
                >
                  <Download className="h-3.5 w-3.5" aria-hidden="true" />
                  {installProgress !== null
                    ? `Installing ${installProgress}%`
                    : `Install v${updateResult.version} & restart`}
                </button>
              )}

              {updateResult?.message && (
                <span className="text-[12.5px] text-ink-muted">
                  {updateResult.message}
                </span>
              )}
            </div>
          </div>
        </section>

        {/* 5. Local Data & Backup */}
        <section className="border-b border-line pb-7">
          <h2 className="mb-3 text-[13.5px] font-semibold text-ink">
            Local data & backup
          </h2>
          <p className="mb-3 text-[12.5px] text-ink-muted">
            Everything stays offline in your local SQLite database. Export a full JSON backup anytime.
          </p>
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => void exportAllData()}
              className="rounded-md border border-line bg-surface px-3 py-1.5 text-[12.5px] text-ink hover:bg-surface-hover"
            >
              Export JSON backup
            </button>

            {!confirmErase ? (
              <button
                type="button"
                onClick={() => setConfirmErase(true)}
                className="rounded-md px-3 py-1.5 text-[12.5px] text-danger hover:bg-danger/12"
              >
                Erase all local data
              </button>
            ) : (
              <div className="inline-flex items-center gap-2 rounded-md border border-danger/40 bg-danger/10 px-3 py-1">
                <span className="text-[12.5px] text-danger">
                  Permanently erase everything?
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setConfirmErase(false);
                    void deleteAllData();
                  }}
                  className="rounded bg-danger px-2 py-0.5 text-[12px] font-medium text-white"
                >
                  Yes, erase
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmErase(false)}
                  className="rounded px-2 py-0.5 text-[12px] text-ink-muted hover:text-ink"
                >
                  Cancel
                </button>
              </div>
            )}
          </div>
        </section>

        {/* 6. Collapsed Advanced: Distraction Guard & Browser Extension */}
        <details className="rounded-lg border border-line bg-surface/35 px-4 py-3">
          <summary className="cursor-pointer text-[13.5px] font-medium text-ink">
            Advanced: Distraction Guard & Browser Extension
          </summary>

          <div className="mt-4 space-y-4 border-t border-line pt-4">
            <form
              onSubmit={(e) => void handleAddBlocked(e)}
              className="flex flex-wrap gap-2"
            >
              <select
                value={blockKind}
                aria-label="Block type"
                onChange={(e) => setBlockKind(e.target.value as BlockedKind)}
                className="rounded-md border border-line bg-canvas px-2.5 py-1.5 text-[12.5px] text-ink"
              >
                <option value="website">Website</option>
                <option value="app">Desktop app</option>
              </select>
              <input
                type="text"
                value={blockValue}
                onChange={(e) => setBlockValue(e.target.value)}
                placeholder={
                  blockKind === "website"
                    ? "e.g. reddit.com"
                    : "e.g. discord"
                }
                className="min-w-[180px] flex-1 rounded-md border border-line bg-canvas px-2.5 py-1.5 text-[13px] text-ink"
              />
              <button
                type="submit"
                disabled={!blockValue.trim()}
                className="inline-flex items-center gap-1 rounded-md bg-accent px-3 py-1.5 text-[12.5px] font-medium text-accent-ink hover:bg-accent-hover disabled:opacity-40"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                Add
              </button>
            </form>

            {blockedItems.length > 0 && (
              <ul className="divide-y divide-line border-y border-line">
                {blockedItems.map((item) => (
                  <li
                    key={item.id}
                    className="flex items-center justify-between gap-2 py-2 text-[13px]"
                  >
                    <label className="flex items-center gap-2.5 text-ink">
                      <input
                        type="checkbox"
                        checked={item.enabled}
                        onChange={(e) =>
                          void toggleBlockedItem(item.id, e.target.checked)
                        }
                      />
                      <span>{item.value}</span>
                      <span className="text-[11.5px] text-ink-faint">
                        ({item.kind})
                      </span>
                    </label>
                    <button
                      type="button"
                      onClick={() => void deleteBlockedItem(item.id)}
                      aria-label={`Remove ${item.value}`}
                      className="rounded p-1 text-ink-faint hover:bg-danger/15 hover:text-danger"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </li>
                ))}
              </ul>
            )}

            {guardInfo && (
              <div className="space-y-1.5 text-[12px] text-ink-muted">
                <div>
                  Local extension endpoint:{" "}
                  <code className="font-mono text-ink">
                    {guardInfo.endpointUrl}
                  </code>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <span>Pairing token:</span>
                  <code className="rounded border border-line bg-canvas px-2 py-0.5 font-mono text-ink">
                    {guardInfo.pairingToken}
                  </code>
                  <button
                    type="button"
                    onClick={() => void handleCopyToken()}
                    className="inline-flex items-center gap-1 rounded border border-line bg-canvas px-2 py-0.5 text-ink hover:bg-surface-hover"
                  >
                    {copiedToken ? (
                      <Check className="h-3 w-3 text-sage" />
                    ) : (
                      <Copy className="h-3 w-3" />
                    )}
                    {copiedToken ? "Copied" : "Copy"}
                  </button>
                  <button
                    type="button"
                    onClick={() => void regenerateGuardToken()}
                    className="rounded px-2 py-0.5 text-ink-muted hover:bg-surface-hover hover:text-ink"
                  >
                    Rotate
                  </button>
                </div>
              </div>
            )}
          </div>
        </details>
      </div>
    </PageShell>
  );
}
