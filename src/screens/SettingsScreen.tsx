import { useEffect, useState, type FormEvent } from "react";
import {
  Check,
  Copy,
  Download,
  Eye,
  EyeOff,
  Globe,
  Keyboard,
  Monitor,
  Moon,
  Plus,
  RefreshCw,
  Shield,
  Sun,
  Trash2,
  Volume2,
  VolumeX,
} from "lucide-react";
import { ModalDialog } from "../components/ModalDialog";
import { sounds, TONE_OPTIONS } from "../lib/sound";
import { checkForAppUpdate, installAppUpdate } from "../lib/updater";
import type {
  AppPreferences,
  BlockedItem,
  BlockedKind,
  GuardConnectionInfo,
  PlatformInfo,
  ShortcutRegistrationStatus,
  SoundSettings,
  SoundTone,
  TimerSettings,
} from "../types/models";

interface SettingsScreenProps {
  timerSettings: TimerSettings;
  soundSettings: SoundSettings;
  appPrefs: AppPreferences;
  autostartEnabled: boolean;
  shortcutStatus: ShortcutRegistrationStatus | null;
  platformInfo: PlatformInfo | null;
  blockedItems: BlockedItem[];
  guardInfo: GuardConnectionInfo | null;
  onSaveTimerAndSound: (
    timer: TimerSettings,
    sound: SoundSettings
  ) => Promise<void>;
  onSaveAppPrefs: (prefs: AppPreferences) => Promise<void>;
  onToggleAutostart: (enabled: boolean) => Promise<void>;
  onAddBlockedItem: (kind: BlockedKind, value: string) => Promise<void>;
  onToggleBlockedItem: (id: string, enabled: boolean) => Promise<void>;
  onDeleteBlockedItem: (id: string) => Promise<void>;
  onRegenerateToken: () => Promise<void>;
  onExportData: () => Promise<string | null>;
  onDeleteAllData: () => Promise<void>;
}

export function SettingsScreen({
  timerSettings,
  soundSettings,
  appPrefs,
  autostartEnabled,
  shortcutStatus,
  platformInfo,
  blockedItems,
  guardInfo,
  onSaveTimerAndSound,
  onSaveAppPrefs,
  onToggleAutostart,
  onAddBlockedItem,
  onToggleBlockedItem,
  onDeleteBlockedItem,
  onRegenerateToken,
  onExportData,
  onDeleteAllData,
}: SettingsScreenProps) {
  const [workMin, setWorkMin] = useState(timerSettings.workMinutes);
  const [shortMin, setShortMin] = useState(timerSettings.shortBreakMinutes);
  const [longMin, setLongMin] = useState(timerSettings.longBreakMinutes);
  const [rounds, setRounds] = useState(timerSettings.roundsBeforeLongBreak);

  const [soundEnabled, setSoundEnabled] = useState(soundSettings.enabled);
  const [tone, setTone] = useState<SoundTone>(soundSettings.tone);
  const [volume, setVolume] = useState(soundSettings.volume);

  const [shortcutDraft, setShortcutDraft] = useState(
    appPrefs.parkingLotShortcut
  );

  const [newApp, setNewApp] = useState("");
  const [newSite, setNewSite] = useState("");
  const [showToken, setShowToken] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [checkingUpdate, setCheckingUpdate] = useState(false);
  const [updateMsg, setUpdateMsg] = useState<string | null>(null);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    setWorkMin(timerSettings.workMinutes);
    setShortMin(timerSettings.shortBreakMinutes);
    setLongMin(timerSettings.longBreakMinutes);
    setRounds(timerSettings.roundsBeforeLongBreak);
  }, [timerSettings]);

  useEffect(() => {
    setSoundEnabled(soundSettings.enabled);
    setTone(soundSettings.tone);
    setVolume(soundSettings.volume);
  }, [soundSettings]);

  useEffect(() => {
    setShortcutDraft(appPrefs.parkingLotShortcut);
  }, [appPrefs]);

  const blockedApps = blockedItems.filter((i) => i.kind === "app");
  const blockedWebsites = blockedItems.filter((i) => i.kind === "website");

  const copyText = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 1800);
    } catch {
      setErrorMsg("Could not access clipboard.");
    }
  };

  const handleSaveCoreSettings = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      await onSaveTimerAndSound(
        {
          workMinutes: workMin,
          shortBreakMinutes: shortMin,
          longBreakMinutes: longMin,
          roundsBeforeLongBreak: rounds,
        },
        {
          enabled: soundEnabled,
          tone,
          volume,
        }
      );
      if (shortcutDraft.trim() !== appPrefs.parkingLotShortcut) {
        await onSaveAppPrefs({
          ...appPrefs,
          parkingLotShortcut: shortcutDraft.trim(),
        });
      }
      setStatusMsg("Settings saved.");
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : String(err));
    } finally {
      setSaving(false);
    }
  };

  const handleAddBlocked = async (
    e: FormEvent,
    kind: BlockedKind,
    value: string,
    clear: () => void
  ) => {
    e.preventDefault();
    setErrorMsg(null);
    if (!value.trim()) return;
    try {
      await onAddBlockedItem(kind, value);
      clear();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : String(err));
    }
  };

  const handleExport = async () => {
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const savedPath = await onExportData();
      if (savedPath) {
        setStatusMsg(`Backup exported to ${savedPath}`);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : String(err));
    }
  };

  const handleConfirmDelete = async () => {
    setDeleting(true);
    try {
      await onDeleteAllData();
      setDeleteDialogOpen(false);
      setStatusMsg("All local data has been erased.");
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : String(err));
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="mx-auto max-w-2xl space-y-10 pb-12">
      <header className="flex flex-wrap items-end justify-between gap-4 border-b border-line pb-6">
        <div>
          <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-ink-faint">
            Preferences &amp; Distraction Guard
          </p>
          <h1
            className="mt-1.5 text-3xl font-normal tracking-[-0.02em] text-ink"
            style={{ fontFamily: "var(--font-serif-display)" }}
          >
            Settings
          </h1>
        </div>

        <button
          type="submit"
          form="settings-main-form"
          disabled={saving}
          className="rounded-lg bg-accent px-4 py-2 text-xs font-semibold text-accent-ink transition hover:bg-accent-hover active:translate-y-px disabled:opacity-50"
        >
          {saving ? "Saving…" : "Save changes"}
        </button>
      </header>

      {statusMsg ? (
        <div
          role="status"
          className="rounded-lg border border-sage/35 bg-sage/10 px-4 py-2.5 text-xs text-ink"
        >
          {statusMsg}
        </div>
      ) : null}

      {errorMsg ? (
        <div
          role="alert"
          className="rounded-lg border border-red-500/35 bg-red-500/10 px-4 py-2.5 text-xs text-red-300"
        >
          {errorMsg}
        </div>
      ) : null}

      {/* Form: Timer, Sound, Theme, Autostart, Shortcuts */}
      <form
        id="settings-main-form"
        onSubmit={handleSaveCoreSettings}
        className="space-y-9"
      >
        {/* Timer Lengths */}
        <section className="space-y-3">
          <h2 className="text-xs font-semibold uppercase tracking-[0.12em] text-ink-muted">
            Pomodoro rhythm
          </h2>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <label className="block">
              <span className="text-xs text-ink-muted">Focus (min)</span>
              <input
                type="number"
                min={1}
                max={180}
                value={workMin}
                onChange={(e) => setWorkMin(Number(e.target.value))}
                className="mt-1 w-full rounded-lg border border-line-strong bg-surface px-3 py-2 font-mono text-sm text-ink focus:border-accent focus:outline-none"
              />
            </label>
            <label className="block">
              <span className="text-xs text-ink-muted">Short break</span>
              <input
                type="number"
                min={1}
                max={60}
                value={shortMin}
                onChange={(e) => setShortMin(Number(e.target.value))}
                className="mt-1 w-full rounded-lg border border-line-strong bg-surface px-3 py-2 font-mono text-sm text-ink focus:border-accent focus:outline-none"
              />
            </label>
            <label className="block">
              <span className="text-xs text-ink-muted">Long break</span>
              <input
                type="number"
                min={1}
                max={90}
                value={longMin}
                onChange={(e) => setLongMin(Number(e.target.value))}
                className="mt-1 w-full rounded-lg border border-line-strong bg-surface px-3 py-2 font-mono text-sm text-ink focus:border-accent focus:outline-none"
              />
            </label>
            <label className="block">
              <span className="text-xs text-ink-muted">Rounds</span>
              <input
                type="number"
                min={1}
                max={12}
                value={rounds}
                onChange={(e) => setRounds(Number(e.target.value))}
                className="mt-1 w-full rounded-lg border border-line-strong bg-surface px-3 py-2 font-mono text-sm text-ink focus:border-accent focus:outline-none"
              />
            </label>
          </div>
        </section>

        {/* Sounds */}
        <section className="space-y-3 border-t border-line pt-7">
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-semibold uppercase tracking-[0.12em] text-ink-muted">
              Completion chimes
            </h2>
            <button
              type="button"
              onClick={() => setSoundEnabled((v) => !v)}
              className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-medium ${
                soundEnabled
                  ? "border-accent/40 bg-accent/10 text-accent"
                  : "border-line-strong bg-surface text-ink-faint"
              }`}
            >
              {soundEnabled ? (
                <>
                  <Volume2 className="h-3.5 w-3.5" /> On
                </>
              ) : (
                <>
                  <VolumeX className="h-3.5 w-3.5" /> Muted
                </>
              )}
            </button>
          </div>

          <div
            className={`space-y-3 ${soundEnabled ? "" : "pointer-events-none opacity-45"}`}
          >
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {TONE_OPTIONS.map((opt) => {
                const active = tone === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      setTone(opt.id);
                      sounds.preview(opt.id, volume);
                    }}
                    className={`rounded-lg border px-3 py-2 text-left transition ${
                      active
                        ? "border-accent bg-accent/10 text-ink"
                        : "border-line bg-surface text-ink-muted hover:border-line-strong hover:text-ink"
                    }`}
                  >
                    <span className="block text-xs font-medium">
                      {opt.label}
                    </span>
                    <span className="block text-[10px] text-ink-faint">
                      {opt.description}
                    </span>
                  </button>
                );
              })}
            </div>
            <div className="flex items-center gap-3">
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
              <span className="w-9 text-right font-mono text-xs text-ink-muted tabular-nums">
                {volume}%
              </span>
              <button
                type="button"
                onClick={() => sounds.preview(tone, volume)}
                className="rounded-md border border-line-strong bg-surface px-2.5 py-1 text-xs text-ink hover:border-accent hover:text-accent"
              >
                Preview
              </button>
            </div>
          </div>
        </section>

        {/* Appearance & Startup */}
        <section className="space-y-4 border-t border-line pt-7">
          <h2 className="text-xs font-semibold uppercase tracking-[0.12em] text-ink-muted">
            Appearance &amp; System
          </h2>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="flex items-center justify-between rounded-xl border border-line bg-surface p-4">
              <div>
                <p className="text-xs font-medium text-ink">Theme</p>
                <p className="text-[11px] text-ink-faint">
                  Dark mode by default
                </p>
              </div>
              <div className="flex rounded-lg border border-line bg-desk p-0.5">
                <button
                  type="button"
                  onClick={() =>
                    void onSaveAppPrefs({ ...appPrefs, theme: "dark" })
                  }
                  className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs ${
                    appPrefs.theme === "dark"
                      ? "bg-surface text-accent"
                      : "text-ink-faint"
                  }`}
                >
                  <Moon className="h-3.5 w-3.5" /> Dark
                </button>
                <button
                  type="button"
                  onClick={() =>
                    void onSaveAppPrefs({ ...appPrefs, theme: "light" })
                  }
                  className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs ${
                    appPrefs.theme === "light"
                      ? "bg-surface text-accent"
                      : "text-ink-faint"
                  }`}
                >
                  <Sun className="h-3.5 w-3.5" /> Light
                </button>
              </div>
            </div>

            <label className="flex cursor-pointer items-center justify-between rounded-xl border border-line bg-surface p-4">
              <div>
                <p className="text-xs font-medium text-ink">Start on login</p>
                <p className="text-[11px] text-ink-faint">
                  Launch LockIn when you sign in
                </p>
              </div>
              <input
                type="checkbox"
                checked={autostartEnabled}
                onChange={(e) => void onToggleAutostart(e.target.checked)}
                className="h-4 w-4"
              />
            </label>
          </div>

          {/* Automatic Updates */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-surface p-4">
            <label className="flex cursor-pointer items-center gap-3">
              <input
                type="checkbox"
                checked={appPrefs.autoCheckUpdates}
                onChange={(e) =>
                  void onSaveAppPrefs({
                    ...appPrefs,
                    autoCheckUpdates: e.target.checked,
                  })
                }
                className="h-4 w-4"
              />
              <div>
                <p className="text-xs font-medium text-ink">
                  Automatic updates (GitHub Releases)
                </p>
                <p className="text-[11px] text-ink-faint">
                  Checks for signed updates on startup (Windows &amp; Ubuntu
                  AppImage). Turn off to stay 100% offline.
                </p>
              </div>
            </label>

            <button
              type="button"
              disabled={checkingUpdate}
              onClick={async () => {
                setCheckingUpdate(true);
                setUpdateMsg(null);
                const res = await checkForAppUpdate();
                setCheckingUpdate(false);
                if (res.status === "available" && res.update) {
                  setUpdateMsg(`Installing LockIn v${res.version}…`);
                  try {
                    await installAppUpdate(res.update);
                  } catch (err) {
                    setUpdateMsg(
                      `Update failed: ${err instanceof Error ? err.message : String(err)}`
                    );
                  }
                } else {
                  setUpdateMsg(res.message ?? "No updates found.");
                }
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-line-strong bg-desk px-3 py-1.5 text-xs font-medium text-ink hover:border-accent hover:text-accent disabled:opacity-50"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${checkingUpdate ? "animate-spin" : ""}`}
              />
              {checkingUpdate ? "Checking…" : "Check now"}
            </button>
          </div>
          {updateMsg ? (
            <p className="text-xs text-ink-muted">{updateMsg}</p>
          ) : null}
        </section>

        {/* Shortcuts & Honest Wayland Workaround */}
        <section className="space-y-3 border-t border-line pt-7">
          <div className="flex items-center gap-2">
            <Keyboard className="h-4 w-4 text-accent" aria-hidden="true" />
            <h2 className="text-xs font-semibold uppercase tracking-[0.12em] text-ink-muted">
              Global Shortcuts &amp; Platform Notes
            </h2>
          </div>

          <div className="rounded-xl border border-line bg-surface p-4 space-y-3">
            <label className="block">
              <span className="text-xs font-medium text-ink">
                Quick-capture Parking Lot shortcut
              </span>
              <input
                type="text"
                value={shortcutDraft}
                onChange={(e) => setShortcutDraft(e.target.value)}
                placeholder="CommandOrControl+Shift+P"
                className="mt-1.5 w-full rounded-lg border border-line-strong bg-desk px-3 py-2 font-mono text-xs text-ink focus:border-accent focus:outline-none"
              />
            </label>

            {shortcutStatus ? (
              <p
                className={`text-xs leading-relaxed ${
                  shortcutStatus.registered ? "text-sage" : "text-ink-muted"
                }`}
              >
                {shortcutStatus.message}
              </p>
            ) : null}

            {(platformInfo?.isWayland || platformInfo?.os === "linux") ? (
              <div className="rounded-lg border border-line-strong bg-desk p-3 text-xs space-y-2">
                <p className="font-medium text-ink">
                  Ubuntu GNOME Wayland shortcut workaround
                </p>
                <p className="text-[11px] leading-relaxed text-ink-muted">
                  Wayland prevents background apps from listening to global
                  keystrokes. To open Parking Lot from any app on Ubuntu, add a
                  Custom Shortcut in{" "}
                  <strong className="text-ink">
                    Settings → Keyboard → Custom Shortcuts
                  </strong>{" "}
                  with this command:
                </p>
                <div className="flex items-center justify-between gap-2 rounded border border-line bg-surface px-2.5 py-1.5 font-mono text-[11px] text-accent">
                  <span>lockin --parking-lot</span>
                  <button
                    type="button"
                    onClick={() =>
                      void copyText("wayland-cmd", "lockin --parking-lot")
                    }
                    className="inline-flex items-center gap-1 text-ink-muted hover:text-ink"
                  >
                    {copiedKey === "wayland-cmd" ? (
                      <Check className="h-3.5 w-3.5 text-sage" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" />
                    )}
                    Copy
                  </button>
                </div>
              </div>
            ) : null}
          </div>
        </section>
      </form>

      {/* Distraction Guard */}
      <section className="space-y-5 border-t border-line pt-7">
        <div className="flex items-center gap-2">
          <Shield className="h-4 w-4 text-accent" aria-hidden="true" />
          <h2 className="text-xs font-semibold uppercase tracking-[0.12em] text-ink-muted">
            Distraction Guard
          </h2>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {/* Blocked Apps */}
          <div className="rounded-xl border border-line bg-surface p-4 space-y-3">
            <div>
              <h3 className="flex items-center gap-1.5 text-xs font-semibold text-ink">
                <Monitor className="h-3.5 w-3.5 text-accent" />
                Blocked desktop apps
              </h3>
              <p className="mt-0.5 text-[11px] text-ink-faint">
                Warns you gently if running during a work session. Never closes
                apps without asking.
              </p>
            </div>

            <form
              onSubmit={(e) =>
                void handleAddBlocked(e, "app", newApp, () => setNewApp(""))
              }
              className="flex gap-1.5"
            >
              <input
                type="text"
                value={newApp}
                onChange={(e) => setNewApp(e.target.value)}
                placeholder="e.g. discord, steam, spotify"
                className="min-w-0 flex-1 rounded-lg border border-line-strong bg-desk px-2.5 py-1.5 text-xs text-ink placeholder:text-ink-faint focus:border-accent focus:outline-none"
              />
              <button
                type="submit"
                aria-label="Add blocked app"
                className="rounded-lg bg-surface-2 px-2.5 py-1.5 text-xs font-medium text-ink hover:bg-accent hover:text-accent-ink"
              >
                <Plus className="h-3.5 w-3.5" />
              </button>
            </form>

            {blockedApps.length === 0 ? (
              <p className="py-2 text-[11px] text-ink-faint">
                No apps listed yet.
              </p>
            ) : (
              <ul className="divide-y divide-line">
                {blockedApps.map((item) => (
                  <li
                    key={item.id}
                    className="flex items-center justify-between py-2 text-xs"
                  >
                    <label className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        checked={item.enabled}
                        onChange={(e) =>
                          void onToggleBlockedItem(item.id, e.target.checked)
                        }
                      />
                      <span
                        className={
                          item.enabled ? "text-ink" : "text-ink-faint line-through"
                        }
                      >
                        {item.value}
                      </span>
                    </label>
                    <button
                      type="button"
                      onClick={() => void onDeleteBlockedItem(item.id)}
                      aria-label={`Remove ${item.value}`}
                      className="rounded p-1 text-ink-faint hover:text-red-400"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {/* Blocked Websites */}
          <div className="rounded-xl border border-line bg-surface p-4 space-y-3">
            <div>
              <h3 className="flex items-center gap-1.5 text-xs font-semibold text-ink">
                <Globe className="h-3.5 w-3.5 text-accent" />
                Blocked websites
              </h3>
              <p className="mt-0.5 text-[11px] text-ink-faint">
                Blocked in Chrome &amp; Firefox during work sessions. Blocking{" "}
                <code className="text-ink-muted">youtube.com</code> won&apos;t
                affect LockIn&apos;s in-app study player.
              </p>
            </div>

            <form
              onSubmit={(e) =>
                void handleAddBlocked(e, "website", newSite, () =>
                  setNewSite("")
                )
              }
              className="flex gap-1.5"
            >
              <input
                type="text"
                value={newSite}
                onChange={(e) => setNewSite(e.target.value)}
                placeholder="e.g. youtube.com, reddit.com, x.com"
                className="min-w-0 flex-1 rounded-lg border border-line-strong bg-desk px-2.5 py-1.5 text-xs text-ink placeholder:text-ink-faint focus:border-accent focus:outline-none"
              />
              <button
                type="submit"
                aria-label="Add blocked website"
                className="rounded-lg bg-surface-2 px-2.5 py-1.5 text-xs font-medium text-ink hover:bg-accent hover:text-accent-ink"
              >
                <Plus className="h-3.5 w-3.5" />
              </button>
            </form>

            {blockedWebsites.length === 0 ? (
              <p className="py-2 text-[11px] text-ink-faint">
                No websites listed yet.
              </p>
            ) : (
              <ul className="divide-y divide-line">
                {blockedWebsites.map((item) => (
                  <li
                    key={item.id}
                    className="flex items-center justify-between py-2 text-xs"
                  >
                    <label className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        checked={item.enabled}
                        onChange={(e) =>
                          void onToggleBlockedItem(item.id, e.target.checked)
                        }
                      />
                      <span
                        className={
                          item.enabled ? "text-ink" : "text-ink-faint line-through"
                        }
                      >
                        {item.value}
                      </span>
                    </label>
                    <button
                      type="button"
                      onClick={() => void onDeleteBlockedItem(item.id)}
                      aria-label={`Remove ${item.value}`}
                      className="rounded p-1 text-ink-faint hover:text-red-400"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>

        {/* Browser Extension Pairing Card */}
        {guardInfo ? (
          <div className="rounded-xl border border-line bg-surface p-4 space-y-3">
            <div>
              <h3 className="text-xs font-semibold text-ink">
                Chrome &amp; Firefox extension pairing
              </h3>
              <p className="mt-1 text-[11px] leading-relaxed text-ink-muted">
                The extension connects locally over{" "}
                <code className="font-mono text-ink">
                  {guardInfo.endpointUrl}
                </code>{" "}
                (loopback only — never exposed to the network), validates
                extension origins, and requires this secret token in every
                request.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="min-w-0 flex-1 truncate rounded-lg border border-line-strong bg-desk px-3 py-2 font-mono text-xs text-ink">
                {showToken
                  ? guardInfo.pairingToken
                  : "•".repeat(Math.min(32, guardInfo.pairingToken.length))}
              </div>
              <button
                type="button"
                onClick={() => setShowToken((v) => !v)}
                aria-label={showToken ? "Hide token" : "Reveal token"}
                className="rounded-lg border border-line-strong bg-desk p-2 text-ink-muted hover:text-ink"
              >
                {showToken ? (
                  <EyeOff className="h-3.5 w-3.5" />
                ) : (
                  <Eye className="h-3.5 w-3.5" />
                )}
              </button>
              <button
                type="button"
                onClick={() => void copyText("token", guardInfo.pairingToken)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-line-strong bg-desk px-3 py-2 text-xs text-ink hover:border-accent hover:text-accent"
              >
                {copiedKey === "token" ? (
                  <Check className="h-3.5 w-3.5 text-sage" />
                ) : (
                  <Copy className="h-3.5 w-3.5" />
                )}
                {copiedKey === "token" ? "Copied" : "Copy token"}
              </button>
              <button
                type="button"
                onClick={() => void onRegenerateToken()}
                title="Generate a new secret token"
                className="inline-flex items-center gap-1 rounded-lg border border-line bg-desk px-2.5 py-2 text-xs text-ink-muted hover:text-ink"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Rotate
              </button>
            </div>

            <p className="text-[11px] text-ink-faint">
              Load unpacked folder{" "}
              <code className="text-ink-muted">browser-extension/chrome</code>{" "}
              in Chrome/Brave/Edge, or{" "}
              <code className="text-ink-muted">
                browser-extension/firefox/manifest.json
              </code>{" "}
              in Firefox.
            </p>
          </div>
        ) : null}
      </section>

      {/* Data Export & Delete */}
      <section className="space-y-3 border-t border-line pt-7">
        <h2 className="text-xs font-semibold uppercase tracking-[0.12em] text-ink-muted">
          Your local data
        </h2>
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-surface p-4">
          <div className="space-y-0.5">
            <p className="text-xs font-medium text-ink">
              Export or erase SQLite data
            </p>
            <p className="text-[11px] text-ink-faint">
              Everything stays offline on this computer — no cloud or tracking.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void handleExport()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-line-strong bg-desk px-3.5 py-2 text-xs font-medium text-ink transition hover:border-accent hover:text-accent"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              Export JSON
            </button>
            <button
              type="button"
              onClick={() => setDeleteDialogOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-red-500/35 bg-red-500/10 px-3.5 py-2 text-xs font-medium text-red-300 transition hover:bg-red-500/20"
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              Delete all data
            </button>
          </div>
        </div>
      </section>

      <ModalDialog
        open={deleteDialogOpen}
        onClose={() => setDeleteDialogOpen(false)}
        title="Delete all local data?"
        description="This permanently erases your tasks, study notes, focus history, mind dump items, and settings from this computer."
      >
        <p className="text-xs leading-relaxed text-ink-muted">
          Consider exporting a JSON backup first. This action cannot be undone.
        </p>
        <div className="mt-5 flex items-center justify-end gap-2">
          <button
            type="button"
            autoFocus
            onClick={() => setDeleteDialogOpen(false)}
            className="rounded-lg border border-line-strong bg-surface-2 px-4 py-2 text-xs font-medium text-ink hover:border-ink-faint"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={deleting}
            onClick={() => void handleConfirmDelete()}
            className="rounded-lg bg-red-500 px-4 py-2 text-xs font-semibold text-white hover:bg-red-400 disabled:opacity-50"
          >
            {deleting ? "Deleting…" : "Yes, delete everything"}
          </button>
        </div>
      </ModalDialog>
    </div>
  );
}
