import { useCallback, useEffect, useRef, useState } from "react";
import { getCurrentWindow } from "@tauri-apps/api/window";
import {
  BarChart3,
  BookOpen,
  CalendarDays,
  CheckSquare,
  Download,
  Maximize2,
  Minimize2,
  NotebookPen,
  PanelLeftClose,
  PanelLeftOpen,
  Settings,
  ShieldAlert,
  SlidersHorizontal,
  Timer,
  Zap,
} from "lucide-react";
import { AmbientSoundBar } from "./components/AmbientSoundBar";
import { FiveMinContinueModal } from "./components/FiveMinContinueModal";
import { ParkingLotModal } from "./components/ParkingLotModal";
import { QuitReasonModal } from "./components/QuitReasonModal";
import { RolloverModal } from "./components/RolloverModal";
import { SleepRecoveryModal } from "./components/SleepRecoveryModal";
import { TaskFormModal } from "./components/TaskFormModal";
import { TimerSettingsModal } from "./components/TimerSettingsModal";
import { ambientAudio, type AmbientTrack } from "./lib/ambientAudio";
import {
  shouldAutoHideChrome,
  toggleChromeOverride,
  type ChromeOverride,
} from "./lib/focusChrome";
import { sounds } from "./lib/sound";
import { api, isTauriRuntime } from "./lib/tauri";
import { formatCountdown, formatStudyHours, phaseLabel } from "./lib/time";
import {
  checkForAppUpdate,
  installAppUpdate,
  type UpdateCheckResult,
} from "./lib/updater";
import { parseYouTubeUrl } from "./lib/youtube";
import { FocusScreen } from "./screens/FocusScreen";
import { ParkingLotScreen } from "./screens/ParkingLotScreen";
import { PdfStudyScreen } from "./screens/PdfStudyScreen";
import { ReviewScreen } from "./screens/ReviewScreen";
import { SettingsScreen } from "./screens/SettingsScreen";
import { StudyHubScreen } from "./screens/StudyHubScreen";
import { StudyPlansScreen } from "./screens/StudyPlansScreen";
import { TodayScreen } from "./screens/TodayScreen";
import { YouTubeStudyScreen } from "./screens/YouTubeStudyScreen";
import type {
  AppPreferences,
  BlockedItem,
  BlockedKind,
  CreateStudyPlanInput,
  CreateTaskInput,
  DailyReviewStats,
  FocusSession,
  GuardConnectionInfo,
  Note,
  NudgeEventPayload,
  ParkingLotItem,
  PlatformInfo,
  ShortcutRegistrationStatus,
  SoundSettings,
  StudyPlanWithTopics,
  Task,
  TimerPhase,
  TimerSettings,
  TimerSnapshot,
  UpdateStudyPlanInput,
  UpdateTaskInput,
} from "./types/models";

type Screen =
  | "today"
  | "plans"
  | "focus"
  | "study"
  | "parking"
  | "review"
  | "settings";

const DEFAULT_SETTINGS: TimerSettings = {
  workMinutes: 25,
  shortBreakMinutes: 5,
  longBreakMinutes: 15,
  roundsBeforeLongBreak: 4,
};

const DEFAULT_SOUND_SETTINGS: SoundSettings = {
  enabled: true,
  tone: "bell",
  volume: 70,
};

const DEFAULT_APP_PREFS: AppPreferences = {
  theme: "dark",
  parkingLotShortcut: "CommandOrControl+Shift+P",
  autoCheckUpdates: true,
};

const DEFAULT_TIMER: TimerSnapshot = {
  status: "idle",
  phase: "work",
  mode: "pomodoro",
  taskId: null,
  sessionId: null,
  roundNumber: 1,
  roundsBeforeLongBreak: 4,
  plannedSeconds: 1500,
  elapsedSeconds: 0,
  remainingSeconds: 1500,
  pendingSleepSeconds: 0,
};

function fallbackTodayString(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function App() {
  const inTauri = isTauriRuntime();
  const [screen, setScreen] = useState<Screen>("today");
  const [todayDate, setTodayDate] = useState<string>(fallbackTodayString);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [rolloverCandidates, setRolloverCandidates] = useState<Task[]>([]);
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null);
  const [timer, setTimer] = useState<TimerSnapshot>(DEFAULT_TIMER);
  const [settings, setSettings] = useState<TimerSettings>(DEFAULT_SETTINGS);
  const [soundSettings, setSoundSettings] = useState<SoundSettings>(
    DEFAULT_SOUND_SETTINGS
  );
  const soundSettingsRef = useRef<SoundSettings>(DEFAULT_SOUND_SETTINGS);
  soundSettingsRef.current = soundSettings;

  const [recentSessions, setRecentSessions] = useState<FocusSession[]>([]);
  const [studyNotes, setStudyNotes] = useState<Note[]>([]);
  const [parkingItems, setParkingItems] = useState<ParkingLotItem[]>([]);
  const [reviewStats, setReviewStats] = useState<DailyReviewStats | null>(null);
  const [platformInfo, setPlatformInfo] = useState<PlatformInfo | null>(null);
  const [appPrefs, setAppPrefs] = useState<AppPreferences>(DEFAULT_APP_PREFS);
  const [autostartEnabled, setAutostartEnabled] = useState(false);
  const [shortcutStatus, setShortcutStatus] =
    useState<ShortcutRegistrationStatus | null>(null);
  const [blockedItems, setBlockedItems] = useState<BlockedItem[]>([]);
  const [guardInfo, setGuardInfo] = useState<GuardConnectionInfo | null>(null);
  const [warnedApps, setWarnedApps] = useState<string[]>([]);
  const [studyPlans, setStudyPlans] = useState<StudyPlanWithTopics[]>([]);
  const [availableUpdate, setAvailableUpdate] =
    useState<UpdateCheckResult | null>(null);
  const [updatingProgress, setUpdatingProgress] = useState<number | null>(null);
  const checkedUpdatesOnBootRef = useRef(false);

  const [ambientTrack, setAmbientTrack] = useState<AmbientTrack>("off");
  const [ambientVolume, setAmbientVolume] = useState<number>(() => {
    const saved = Number(localStorage.getItem("lockin_ambient_vol"));
    return !Number.isNaN(saved) && saved >= 5 && saved <= 100 ? saved : 45;
  });

  const [taskModalOpen, setTaskModalOpen] = useState(false);
  const [editingTask, setEditingTask] = useState<Task | null>(null);
  const [quitModalOpen, setQuitModalOpen] = useState(false);
  const [settingsModalOpen, setSettingsModalOpen] = useState(false);
  const [parkingModalOpen, setParkingModalOpen] = useState(false);
  const [fiveMinContinue, setFiveMinContinue] = useState<{
    taskId: string;
    remainingSeconds: number;
  } | null>(null);

  const [nudgeBanner, setNudgeBanner] = useState<NudgeEventPayload | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [completionBanner, setCompletionBanner] = useState<string | null>(null);

  // Auto-hiding focus chrome (sidebar, ambient audio bar, PDF toolbars, timer)
  const [chromeOverride, setChromeOverride] = useState<ChromeOverride>("auto");
  const [sidebarHovered, setSidebarHovered] = useState(false);
  const [sidebarFocused, setSidebarFocused] = useState(false);
  const [hideRunningTimer, setHideRunningTimer] = useState(true);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const sidebarLeaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const prevTimerStatusRef = useRef<TimerSnapshot["status"]>(timer.status);

  const handleToggleFullscreen = useCallback(async () => {
    if (inTauri) {
      try {
        const win = getCurrentWindow();
        const current = await win.isFullscreen();
        await win.setFullscreen(!current);
        setIsFullscreen(!current);
      } catch {
        // Fallback to maximize toggle if compositor refuses fullscreen
        try {
          await getCurrentWindow().toggleMaximize();
        } catch {
          // Ignore
        }
      }
      return;
    }

    if (document.fullscreenElement) {
      await document.exitFullscreen().catch(() => {});
      setIsFullscreen(false);
    } else {
      await document.documentElement.requestFullscreen().catch(() => {});
      setIsFullscreen(true);
    }
  }, [inTauri]);

  const activeStudyTaskId = timer.taskId ?? selectedTaskId;
  const activeStudyTask =
    tasks.find((t) => t.id === activeStudyTaskId) ?? null;

  const isPdfStudy =
    screen === "study" && activeStudyTask?.resourceType === "pdf";
  const isYouTubeStudy =
    screen === "study" && activeStudyTask?.resourceType === "youtube";

  const chromeAutoHidden = shouldAutoHideChrome({
    timerStatus: timer.status,
    timerPhase: timer.phase,
    isPdfStudy,
    isYouTubeStudy,
    override: chromeOverride,
  });

  const sidebarRevealed = !chromeAutoHidden || sidebarHovered || sidebarFocused;

  const openSidebarOverlay = useCallback(() => {
    if (sidebarLeaveTimerRef.current) {
      clearTimeout(sidebarLeaveTimerRef.current);
      sidebarLeaveTimerRef.current = null;
    }
    setSidebarHovered(true);
  }, []);

  const scheduleCloseSidebarOverlay = useCallback(() => {
    if (sidebarLeaveTimerRef.current) {
      clearTimeout(sidebarLeaveTimerRef.current);
    }
    sidebarLeaveTimerRef.current = setTimeout(() => {
      setSidebarHovered(false);
    }, 220);
  }, []);

  useEffect(() => {
    return () => {
      if (sidebarLeaveTimerRef.current) {
        clearTimeout(sidebarLeaveTimerRef.current);
      }
    };
  }, []);

  // Re-engage auto-hide naturally whenever a fresh work focus session starts
  useEffect(() => {
    const prev = prevTimerStatusRef.current;
    prevTimerStatusRef.current = timer.status;
    if (
      prev !== "running" &&
      timer.status === "running" &&
      timer.phase === "work"
    ) {
      setChromeOverride("auto");
      setSidebarHovered(false);
      setSidebarFocused(false);
    }
  }, [timer.status, timer.phase]);

  // Reset "pinned" override when leaving both running work and PDF so future focus sessions auto-hide
  useEffect(() => {
    const isRunningWork = timer.status === "running" && timer.phase === "work";
    if (!isRunningWork && !isPdfStudy && chromeOverride === "pinned") {
      setChromeOverride("auto");
    }
  }, [timer.status, timer.phase, isPdfStudy, chromeOverride]);

  const handleToggleChromePin = useCallback(() => {
    setChromeOverride((prev) =>
      toggleChromeOverride({
        timerStatus: timer.status,
        timerPhase: timer.phase,
        isPdfStudy,
        isYouTubeStudy,
        override: prev,
      })
    );
    setSidebarHovered(false);
  }, [timer.status, timer.phase, isPdfStudy, isYouTubeStudy]);

  const unreviewedParkingCount = parkingItems.filter((i) => !i.reviewed).length;

  useEffect(() => {
    ambientAudio.setVolume(ambientVolume);
  }, [ambientVolume]);

  useEffect(() => {
    return () => {
      ambientAudio.stop();
    };
  }, []);

  // Apply Dark / Light theme cleanly to :root
  useEffect(() => {
    document.documentElement.dataset.theme = appPrefs.theme;
  }, [appPrefs.theme]);

  const handleAmbientTrack = (next: AmbientTrack) => {
    setAmbientTrack(next);
    ambientAudio.setVolume(ambientVolume);
    ambientAudio.setTrack(next);
  };

  const handleAmbientVolume = (vol: number) => {
    setAmbientVolume(vol);
    localStorage.setItem("lockin_ambient_vol", String(vol));
    ambientAudio.setVolume(vol);
  };

  const refreshReviewAndSessions = useCallback(async () => {
    if (!inTauri) return;
    try {
      const [sessions, stats] = await Promise.all([
        api.listRecentSessions(10),
        api.getDailyReviewStats(),
      ]);
      setRecentSessions(sessions);
      setReviewStats(stats);
    } catch {
      // Ignore transient refresh error
    }
  }, [inTauri]);

  const refreshData = useCallback(async () => {
    if (!inTauri) return;
    try {
      const [
        today,
        taskList,
        rollover,
        timerState,
        timerSettings,
        savedSoundSettings,
        sessions,
        parking,
        stats,
        platform,
        prefs,
        shortcut,
        blocked,
        guard,
        autostart,
        plans,
      ] = await Promise.all([
        api.getTodayDate(),
        api.listTasks(),
        api.getRolloverCandidates(),
        api.getTimerState(),
        api.getTimerSettings(),
        api.getSoundSettings(),
        api.listRecentSessions(10),
        api.listParkingLotItems(),
        api.getDailyReviewStats(),
        api.getPlatformInfo(),
        api.getAppPreferences(),
        api.getShortcutStatus(),
        api.listBlockedItems(),
        api.getGuardConnectionInfo(),
        api.getAutostartEnabled().catch(() => false),
        api.listStudyPlans(),
      ]);

      setTodayDate(today);
      setTasks(taskList);
      setRolloverCandidates(rollover);
      setTimer(timerState);
      setSettings(timerSettings);
      setSoundSettings(savedSoundSettings);
      setRecentSessions(sessions);
      setParkingItems(parking);
      setReviewStats(stats);
      setPlatformInfo(platform);
      setAppPrefs(prefs);
      setShortcutStatus(shortcut);
      setBlockedItems(blocked);
      setGuardInfo(guard);
      setAutostartEnabled(autostart);
      setStudyPlans(plans);

      if (prefs.autoCheckUpdates && !checkedUpdatesOnBootRef.current) {
        checkedUpdatesOnBootRef.current = true;
        void checkForAppUpdate().then((res) => {
          if (res.status === "available") {
            setAvailableUpdate(res);
          }
        });
      }

      setSelectedTaskId((prev) => {
        if (timerState.taskId) return timerState.taskId;
        if (prev && taskList.some((t) => t.id === prev && t.status === "todo")) {
          return prev;
        }
        const focusTodo = taskList.find(
          (t) => t.focusDate === today && t.status === "todo"
        );
        const anyTodo = taskList.find((t) => t.status === "todo");
        return focusTodo?.id ?? anyTodo?.id ?? null;
      });
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : String(err));
    }
  }, [inTauri]);

  useEffect(() => {
    void refreshData();
  }, [refreshData]);

  const refreshNotes = useCallback(
    async (taskId: string | null) => {
      if (!inTauri || !taskId) {
        setStudyNotes([]);
        return;
      }
      try {
        setStudyNotes(await api.listNotesForTask(taskId));
      } catch {
        setStudyNotes([]);
      }
    },
    [inTauri]
  );

  useEffect(() => {
    if (screen === "study") {
      void refreshNotes(activeStudyTaskId);
    } else if (screen === "review") {
      void refreshReviewAndSessions();
    }
  }, [screen, activeStudyTaskId, refreshNotes, refreshReviewAndSessions]);

  useEffect(() => {
    if (!inTauri) return;
    let unlistenState: (() => void) | undefined;
    let unlistenCompleted: (() => void) | undefined;
    let unlistenNudge: (() => void) | undefined;
    let unlistenGuard: (() => void) | undefined;
    let unlistenTrayPark: (() => void) | undefined;

    void api
      .onTimerState((snap) => {
        setTimer(snap);
        if (snap.status !== "running" || snap.phase !== "work") {
          setWarnedApps([]);
        }
      })
      .then((fn) => {
        unlistenState = fn;
      });

    void api
      .onTimerCompleted((payload) => {
        if (payload.completedPhase === "work") {
          sounds.workComplete(soundSettingsRef.current);
        } else {
          sounds.breakComplete(soundSettingsRef.current);
        }

        if (
          payload.mode === "five_min" &&
          payload.remainingFullWorkSeconds >= 60
        ) {
          setFiveMinContinue({
            taskId: payload.taskId,
            remainingSeconds: payload.remainingFullWorkSeconds,
          });
        } else {
          setCompletionBanner(
            `${phaseLabel(payload.completedPhase)} finished — ready for ${phaseLabel(payload.nextPhase)}.`
          );
        }
        void refreshReviewAndSessions();
      })
      .then((fn) => {
        unlistenCompleted = fn;
      });

    void api
      .onNudgeReminder((payload) => {
        setNudgeBanner(payload);
      })
      .then((fn) => {
        unlistenNudge = fn;
      });

    void api
      .onGuardAppWarning((payload) => {
        setWarnedApps(payload.apps);
      })
      .then((fn) => {
        unlistenGuard = fn;
      });

    void api
      .onTrayOpenParkingLot(() => {
        setParkingModalOpen(true);
      })
      .then((fn) => {
        unlistenTrayPark = fn;
      });

    return () => {
      unlistenState?.();
      unlistenCompleted?.();
      unlistenNudge?.();
      unlistenGuard?.();
      unlistenTrayPark?.();
    };
  }, [inTauri, refreshReviewAndSessions]);

  useEffect(() => {
    if (timer.status === "running" || timer.status === "paused") {
      if (
        timer.status === "running" &&
        timer.phase === "work" &&
        hideRunningTimer
      ) {
        document.title = "In focus — LockIn";
      } else {
        document.title = `${formatCountdown(timer.remainingSeconds)} · ${phaseLabel(timer.phase)} — LockIn`;
      }
    } else {
      document.title = "LockIn";
    }
  }, [timer.status, timer.remainingSeconds, timer.phase, hideRunningTimer]);

  const handleStartSession = useCallback(
    async (opts?: {
      taskId?: string;
      phase?: TimerPhase;
      mode?: string;
      customSeconds?: number;
    }) => {
      const targetTaskId = opts?.taskId ?? timer.taskId ?? selectedTaskId;
      if (!targetTaskId) {
        setErrorMessage("Pick a task first before starting a focus session.");
        return;
      }
      setCompletionBanner(null);
      setNudgeBanner(null);
      sounds.unlock();
      try {
        const snap = await api.startFocusSession(
          targetTaskId,
          opts?.phase ?? timer.phase,
          opts?.mode,
          opts?.customSeconds
        );
        setTimer(snap);
        sounds.sessionStart(soundSettingsRef.current);
      } catch (err) {
        setErrorMessage(err instanceof Error ? err.message : String(err));
      }
    },
    [timer.taskId, timer.phase, selectedTaskId]
  );

  const handleStartFiveMin = useCallback(
    async (overrideTaskId?: string) => {
      await handleStartSession({
        taskId: overrideTaskId,
        phase: "work",
        mode: "five_min",
        customSeconds: 300,
      });
    },
    [handleStartSession]
  );

  const handlePause = useCallback(async () => {
    try {
      setTimer(await api.pauseTimer());
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : String(err));
    }
  }, []);

  const handleResume = useCallback(async () => {
    try {
      setTimer(await api.resumeTimer());
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : String(err));
    }
  }, []);

  // Keyboard shortcuts (Ctrl+Shift+P works even inside inputs!)
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (
        (event.ctrlKey || event.metaKey) &&
        event.shiftKey &&
        event.key.toLowerCase() === "p"
      ) {
        event.preventDefault();
        setParkingModalOpen(true);
        return;
      }

      if ((event.ctrlKey || event.metaKey) && event.key === "\\") {
        event.preventDefault();
        handleToggleChromePin();
        return;
      }

      if (event.key === "F11") {
        event.preventDefault();
        void handleToggleFullscreen();
        return;
      }

      const target = event.target as HTMLElement | null;
      const inEditable =
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable);

      if (
        inEditable ||
        taskModalOpen ||
        quitModalOpen ||
        settingsModalOpen ||
        parkingModalOpen ||
        fiveMinContinue !== null ||
        rolloverCandidates.length > 0 ||
        timer.status === "awaiting_sleep_decision"
      ) {
        return;
      }

      if (event.key === "1") {
        setScreen("today");
      } else if (event.key === "2") {
        setScreen("plans");
      } else if (event.key === "3") {
        setScreen("focus");
      } else if (event.key === "4") {
        setScreen("study");
      } else if (event.key === "5") {
        setScreen("parking");
      } else if (event.key === "6") {
        setScreen("review");
      } else if (event.key === "7") {
        setScreen("settings");
      } else if (event.key === "p" || event.key === "P") {
        event.preventDefault();
        setParkingModalOpen(true);
      } else if (
        (event.key === "n" || event.key === "N") &&
        screen === "today"
      ) {
        event.preventDefault();
        setEditingTask(null);
        setTaskModalOpen(true);
      } else if (
        (event.key === "t" || event.key === "T") &&
        screen === "focus" &&
        timer.status === "running" &&
        timer.phase === "work"
      ) {
        event.preventDefault();
        setHideRunningTimer((v) => !v);
      } else if (event.code === "Space" && screen === "focus") {
        event.preventDefault();
        if (timer.status === "idle") {
          void handleStartSession();
        } else if (timer.status === "running") {
          void handlePause();
        } else if (timer.status === "paused") {
          void handleResume();
        }
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    screen,
    taskModalOpen,
    quitModalOpen,
    settingsModalOpen,
    parkingModalOpen,
    fiveMinContinue,
    rolloverCandidates.length,
    timer.status,
    timer.phase,
    handleStartSession,
    handlePause,
    handleResume,
    handleToggleChromePin,
    handleToggleFullscreen,
  ]);

  const todayFocusCount = tasks.filter(
    (t) => t.focusDate === todayDate
  ).length;

  const syncTaskResourceAfterSave = async (
    taskId: string,
    resourceType?: string,
    pdfPath?: string | null,
    youtubeUrl?: string | null
  ) => {
    if (resourceType === "pdf" && pdfPath) {
      await api.attachPdfToTask(taskId, pdfPath);
    } else if (resourceType === "youtube" && youtubeUrl) {
      const parsed = parseYouTubeUrl(youtubeUrl);
      if (parsed) {
        await api.attachYoutubeToTask(
          taskId,
          parsed.normalizedUrl,
          parsed.canonicalId,
          parsed.isPlaylist,
          parsed.startSeconds
        );
      }
    } else if (resourceType === "none") {
      await api.clearTaskResource(taskId);
    }
  };

  const handleCreateTask = async (input: CreateTaskInput) => {
    const created = await api.createTask(input);
    await syncTaskResourceAfterSave(
      created.id,
      input.resourceType,
      input.pdfPath,
      input.youtubeUrl
    );
    await refreshData();
    if (!selectedTaskId) {
      setSelectedTaskId(created.id);
    }
  };

  const handleUpdateTask = async (input: UpdateTaskInput) => {
    await api.updateTask(input);
    await syncTaskResourceAfterSave(
      input.id,
      input.resourceType,
      input.pdfPath,
      input.youtubeUrl
    );
    await refreshData();
  };

  const handleTaskUpdatedInline = useCallback((updated: Task) => {
    setTasks((prev) => prev.map((t) => (t.id === updated.id ? updated : t)));
  }, []);

  const handleToggleComplete = async (taskId: string) => {
    try {
      const updated = await api.toggleTaskComplete(taskId);
      if (updated.status === "done") {
        sounds.taskComplete(soundSettingsRef.current);
      }
      await refreshData();
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : String(err));
    }
  };

  const handleToggleFocus = async (task: Task) => {
    setErrorMessage(null);
    try {
      const isFocusedToday = task.focusDate === todayDate;
      await api.setTaskFocus(task.id, !isFocusedToday);
      await refreshData();
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : String(err));
    }
  };

  const handleDeleteTask = async (taskId: string) => {
    try {
      await api.deleteTask(taskId);
      await refreshData();
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : String(err));
    }
  };

  const handleStartFocusWithTask = (taskId: string) => {
    setSelectedTaskId(taskId);
    setScreen("focus");
    if (inTauri && timer.status === "idle") {
      void api.armStartNudge(taskId).catch(() => {});
    }
  };

  const handleOpenStudyTask = (taskId: string) => {
    setSelectedTaskId(taskId);
    setScreen("study");
  };

  const handleResolveRollover = async (
    acceptedIds: string[],
    dismissedIds: string[]
  ) => {
    await api.resolveRollover(acceptedIds, dismissedIds);
    setRolloverCandidates([]);
    await refreshData();
  };

  const handleStopEarly = async (reason: string) => {
    const snap = await api.stopTimerEarly(reason);
    setTimer(snap);
    await refreshReviewAndSessions();
  };

  const handleResolveSleep = async (countTime: boolean) => {
    try {
      const snap = await api.resolveSleep(countTime);
      setTimer(snap);
      await refreshReviewAndSessions();
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : String(err));
    }
  };

  const handleChangePhase = async (phase: TimerPhase) => {
    try {
      setTimer(await api.setTimerPhase(phase));
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : String(err));
    }
  };

  const handleSaveTimerSettings = async (
    nextTimer: TimerSettings,
    nextSound: SoundSettings
  ) => {
    const [savedTimer, savedSound] = await Promise.all([
      api.saveTimerSettings(nextTimer),
      api.saveSoundSettings(nextSound),
    ]);
    setSettings(savedTimer);
    setSoundSettings(savedSound);
    setTimer(await api.getTimerState());
  };

  const handleAddPdfNote = async (content: string, pageNumber: number) => {
    if (!activeStudyTask) return;
    await api.createNote({
      taskId: activeStudyTask.id,
      sessionId: timer.sessionId,
      sourceType: "pdf",
      pageNumber,
      content,
    });
    await refreshNotes(activeStudyTask.id);
  };

  const handleAddYoutubeNote = async (
    content: string,
    videoTimestampSeconds: number
  ) => {
    if (!activeStudyTask) return;
    await api.createNote({
      taskId: activeStudyTask.id,
      sessionId: timer.sessionId,
      sourceType: "youtube",
      videoTimestampSeconds,
      content,
    });
    await refreshNotes(activeStudyTask.id);
  };

  const handleUpdateNote = async (id: string, content: string) => {
    await api.updateNote({ id, content });
    await refreshNotes(activeStudyTaskId);
  };

  const handleDeleteNote = async (id: string) => {
    await api.deleteNote(id);
    await refreshNotes(activeStudyTaskId);
  };

  const handleAddParkingItem = async (content: string) => {
    await api.addParkingLotItem(content, timer.sessionId);
    setParkingItems(await api.listParkingLotItems());
  };

  const handleUpdateParkingItem = async (id: string, content: string) => {
    await api.updateParkingLotItem(id, content);
    setParkingItems(await api.listParkingLotItems());
  };

  const handleToggleParkingReviewed = async (id: string, reviewed: boolean) => {
    await api.setParkingLotReviewed(id, reviewed);
    setParkingItems(await api.listParkingLotItems());
  };

  const handleConvertParkingToTask = async (
    itemId: string,
    firstStep: string
  ) => {
    await api.convertParkingLotToTask(itemId, firstStep);
    await refreshData();
  };

  const handleDeleteParkingItem = async (id: string) => {
    await api.deleteParkingLotItem(id);
    setParkingItems(await api.listParkingLotItems());
  };

  const handleSaveAppPrefs = async (next: AppPreferences) => {
    const saved = await api.saveAppPreferences(next);
    setAppPrefs(saved);
    setShortcutStatus(await api.getShortcutStatus());
  };

  const handleToggleAutostart = async (enabled: boolean) => {
    const result = await api.setAutostartEnabled(enabled);
    setAutostartEnabled(result);
  };

  const handleAddBlockedItem = async (kind: BlockedKind, value: string) => {
    await api.addBlockedItem(kind, value);
    setBlockedItems(await api.listBlockedItems());
  };

  const handleToggleBlockedItem = async (id: string, enabled: boolean) => {
    await api.toggleBlockedItem(id, enabled);
    setBlockedItems(await api.listBlockedItems());
  };

  const handleDeleteBlockedItem = async (id: string) => {
    await api.deleteBlockedItem(id);
    setBlockedItems(await api.listBlockedItems());
  };

  const handleSnoozeWarnedApps = async () => {
    for (const appName of warnedApps) {
      await api.snoozeBlockedApp(appName);
    }
    setWarnedApps([]);
  };

  const handleRegenerateToken = async () => {
    setGuardInfo(await api.regenerateGuardToken());
  };

  const handleExportData = async (): Promise<string | null> => {
    const path = await api.pickExportPath();
    if (!path) return null;
    return api.exportAllDataToFile(path);
  };

  const handleDeleteAllData = async () => {
    await api.deleteAllData();
    setWarnedApps([]);
    setCompletionBanner(null);
    setNudgeBanner(null);
    await refreshData();
  };

  const handleCreateStudyPlan = async (input: CreateStudyPlanInput) => {
    await api.createStudyPlan(input);
    setStudyPlans(await api.listStudyPlans());
  };

  const handleUpdateStudyPlan = async (input: UpdateStudyPlanInput) => {
    await api.updateStudyPlan(input);
    setStudyPlans(await api.listStudyPlans());
  };

  const handleDeleteStudyPlan = async (planId: string) => {
    await api.deleteStudyPlan(planId);
    setStudyPlans(await api.listStudyPlans());
  };

  const handleAddStudyTopics = async (planId: string, titles: string[]) => {
    await api.addStudyTopics(planId, titles);
    setStudyPlans(await api.listStudyPlans());
  };

  const handleToggleStudyTopic = async (topicId: string) => {
    const toggled = await api.toggleStudyTopic(topicId);
    if (toggled.completed) {
      sounds.taskComplete(soundSettingsRef.current);
    }
    setStudyPlans(await api.listStudyPlans());
  };

  const handleDeleteStudyTopic = async (topicId: string) => {
    await api.deleteStudyTopic(topicId);
    setStudyPlans(await api.listStudyPlans());
  };

  const handleSetStudyTopicDeadline = async (
    topicId: string,
    deadline: string | null
  ) => {
    await api.setStudyTopicDeadline(topicId, deadline);
    setStudyPlans(await api.listStudyPlans());
  };

  const handleSendTopicToToday = async (topicId: string, firstStep: string) => {
    const res = await api.sendTopicToToday(topicId, firstStep);
    await refreshData();
    return res;
  };

  const handleInstallUpdate = async () => {
    if (!availableUpdate?.update) return;
    setUpdatingProgress(0);
    try {
      await installAppUpdate(availableUpdate.update, setUpdatingProgress);
    } catch (err) {
      setUpdatingProgress(null);
      setErrorMessage(
        `Update failed: ${err instanceof Error ? err.message : String(err)}`
      );
    }
  };

  const navItems: {
    id: Screen;
    label: string;
    keyHint: string;
    badge?: number;
    icon: typeof CheckSquare;
  }[] = [
    { id: "today", label: "Today", keyHint: "1", icon: CheckSquare },
    { id: "plans", label: "Plans", keyHint: "2", icon: CalendarDays },
    { id: "focus", label: "Focus", keyHint: "3", icon: Timer },
    { id: "study", label: "Study", keyHint: "4", icon: BookOpen },
    {
      id: "parking",
      label: "Mind Dump",
      keyHint: "5",
      badge: unreviewedParkingCount || undefined,
      icon: NotebookPen,
    },
    { id: "review", label: "Review", keyHint: "6", icon: BarChart3 },
    { id: "settings", label: "Settings", keyHint: "7", icon: Settings },
  ];

  return (
    <div className="relative flex h-screen overflow-hidden bg-desk text-ink">
      {/* Left-edge reveal zone when sidebar is auto-hidden */}
      {chromeAutoHidden ? (
        <div
          onMouseEnter={openSidebarOverlay}
          onMouseLeave={scheduleCloseSidebarOverlay}
          className="group fixed inset-y-0 left-0 z-30 flex w-3.5 items-center justify-start"
        >
          <button
            type="button"
            onClick={openSidebarOverlay}
            aria-label="Reveal navigation sidebar (Ctrl+\)"
            title="Hover or press Ctrl+\ for navigation"
            className="flex h-20 w-3 items-center justify-center rounded-r-md focus:outline-none focus-visible:ring-1 focus-visible:ring-accent"
          >
            <span className="h-10 w-0.5 rounded-full bg-line-strong/60 transition group-hover:h-14 group-hover:bg-accent/80" />
          </button>
        </div>
      ) : null}

      {/* Native-style left desktop rail (docked normally, floating drawer in Focus/PDF Zen mode) */}
      <aside
        aria-label="Primary navigation"
        onMouseEnter={chromeAutoHidden ? openSidebarOverlay : undefined}
        onMouseLeave={
          chromeAutoHidden ? scheduleCloseSidebarOverlay : undefined
        }
        onFocus={chromeAutoHidden ? () => setSidebarFocused(true) : undefined}
        onBlur={
          chromeAutoHidden
            ? (e) => {
                if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
                  setSidebarFocused(false);
                }
              }
            : undefined
        }
        className={`flex w-52 shrink-0 flex-col justify-between border-r border-line bg-rail px-2.5 py-4 ${
          chromeAutoHidden
            ? `focus-drawer fixed inset-y-0 left-0 z-40 shadow-2xl ${
                sidebarRevealed
                  ? "translate-x-0 opacity-100"
                  : "-translate-x-full opacity-0 pointer-events-none"
              }`
            : "relative"
        }`}
      >
        <div className="space-y-5">
          <div className="flex items-center justify-between px-2">
            <div className="flex items-center gap-2">
              <svg
                viewBox="0 0 24 24"
                className="h-4 w-4 text-ink"
                fill="none"
                aria-hidden="true"
              >
                <rect
                  x="3"
                  y="3"
                  width="18"
                  height="18"
                  rx="4"
                  stroke="currentColor"
                  strokeWidth="1.8"
                />
                <circle cx="12" cy="12" r="2.75" fill="currentColor" />
              </svg>
              <span className="text-[13px] font-semibold tracking-[-0.02em] text-ink">
                LockIn
              </span>
            </div>
            <div className="flex items-center gap-1">
              {reviewStats ? (
                <button
                  type="button"
                  onClick={() => setScreen("review")}
                  title="Total study hours logged"
                  className="rounded px-1.5 py-0.5 font-mono text-[10px] text-ink-faint transition hover:bg-surface-2 hover:text-ink tabular-nums"
                >
                  {formatStudyHours(reviewStats.totalLifetimeFocusSeconds)}
                </button>
              ) : null}
              <button
                type="button"
                onClick={() => void handleToggleFullscreen()}
                title={
                  isFullscreen ? "Exit fullscreen (F11)" : "Fullscreen (F11)"
                }
                aria-label={
                  isFullscreen ? "Exit fullscreen" : "Enter fullscreen"
                }
                className="rounded p-1 text-ink-faint transition hover:bg-surface-2 hover:text-ink"
              >
                {isFullscreen ? (
                  <Minimize2 className="h-3.5 w-3.5" aria-hidden="true" />
                ) : (
                  <Maximize2 className="h-3.5 w-3.5" aria-hidden="true" />
                )}
              </button>
              <button
                type="button"
                onClick={handleToggleChromePin}
                title={
                  chromeAutoHidden
                    ? "Pin sidebar & toolbars (Ctrl+\\)"
                    : "Auto-hide sidebar & toolbars (Ctrl+\\)"
                }
                aria-label={
                  chromeAutoHidden
                    ? "Pin sidebar and toolbars"
                    : "Hide sidebar and toolbars"
                }
                className="rounded p-1 text-ink-faint transition hover:bg-surface-2 hover:text-ink"
              >
                {chromeAutoHidden ? (
                  <PanelLeftOpen className="h-3.5 w-3.5" aria-hidden="true" />
                ) : (
                  <PanelLeftClose className="h-3.5 w-3.5" aria-hidden="true" />
                )}
              </button>
            </div>
          </div>

          <nav className="space-y-0.5">
            {navItems.map(({ id, label, keyHint, badge, icon: Icon }) => {
              const active = screen === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => {
                    setScreen(id);
                    if (chromeAutoHidden) {
                      setSidebarHovered(false);
                      setSidebarFocused(false);
                    }
                  }}
                  aria-current={active ? "page" : undefined}
                  className={`flex w-full items-center justify-between rounded-md px-2 py-1.5 text-xs font-medium transition ${
                    active
                      ? "bg-surface-2 text-ink"
                      : "text-ink-muted hover:bg-surface hover:text-ink"
                  }`}
                >
                  <span className="flex items-center gap-2.5">
                    <Icon
                      className={`h-3.5 w-3.5 ${active ? "text-ink" : "text-ink-faint"}`}
                      aria-hidden="true"
                    />
                    {label}
                  </span>
                  <span className="flex items-center gap-1.5">
                    {badge ? (
                      <span className="rounded bg-surface px-1.5 py-0.5 font-mono text-[10px] text-ink-muted tabular-nums">
                        {badge}
                      </span>
                    ) : null}
                    <kbd className="font-mono text-[10px] text-ink-faint/70">
                      {keyHint}
                    </kbd>
                  </span>
                </button>
              );
            })}
          </nav>

          {/* Quick-capture thought trigger */}
          <button
            type="button"
            onClick={() => setParkingModalOpen(true)}
            className="flex w-full items-center justify-between rounded-md border border-line bg-surface/60 px-2.5 py-1.5 text-xs text-ink-muted transition hover:border-line-strong hover:text-ink"
          >
            <span className="flex items-center gap-2">
              <NotebookPen className="h-3.5 w-3.5 text-ink-faint" aria-hidden="true" />
              Park a thought
            </span>
            <kbd className="font-mono text-[10px] text-ink-faint">P</kbd>
          </button>
        </div>

        {/* Bottom rail: Study audio + live timer + settings */}
        <div className="space-y-3 border-t border-line pt-3.5">
          {timer.status === "running" || timer.status === "paused" ? (
            <button
              type="button"
              onClick={() => setScreen("focus")}
              className="w-full rounded-md border border-line bg-surface px-2.5 py-2 text-left transition hover:border-line-strong"
            >
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-ink">
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${
                      timer.status === "running" ? "bg-sage" : "bg-ink-faint"
                    }`}
                  />
                  {timer.status === "running" ? "Running" : "Paused"}
                </span>
                <span className="text-[11px] text-ink-faint">
                  {phaseLabel(timer.phase)}
                </span>
              </div>
              <p className="mt-0.5 font-mono text-base font-medium text-ink tabular-nums">
                {timer.status === "running" &&
                timer.phase === "work" &&
                hideRunningTimer
                  ? "In focus"
                  : formatCountdown(timer.remainingSeconds)}
              </p>
            </button>
          ) : null}

          <AmbientSoundBar
            track={ambientTrack}
            volume={ambientVolume}
            onSelectTrack={handleAmbientTrack}
            onVolumeChange={handleAmbientVolume}
          />

          <div className="border-t border-line pt-2.5">
            <button
              type="button"
              onClick={() => setSettingsModalOpen(true)}
              className="flex w-full items-center justify-between rounded-md px-2 py-1.5 text-xs text-ink-muted transition hover:bg-surface hover:text-ink"
            >
              <span className="flex items-center gap-2">
                <SlidersHorizontal className="h-3.5 w-3.5 text-ink-faint" />
                Timer &amp; chime
              </span>
              <span className="font-mono text-[10px] text-ink-faint tabular-nums">
                {settings.workMinutes}m
              </span>
            </button>

            <p className="mt-1 px-2 text-[10px] text-ink-faint">
              {platformInfo?.isWayland ? "Wayland · Offline" : "Local · Offline"}
            </p>
          </div>
        </div>
      </aside>

      {/* Main scrollable workspace */}
      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        {!inTauri ? (
          <div className="border-b border-line bg-surface px-5 py-2 text-center text-xs text-ink-muted">
            Browser preview — launch with{" "}
            <code className="rounded bg-desk px-1.5 py-0.5 font-mono text-accent">
              npm run tauri dev
            </code>{" "}
            for SQLite, PDF reader, and native timer.
          </div>
        ) : null}

        {/* Signed update available banner */}
        {availableUpdate?.status === "available" ? (
          <div
            role="status"
            className="flex flex-wrap items-center justify-between gap-3 border-b border-sage/40 bg-sage/10 px-6 py-2 text-xs text-ink"
          >
            <span className="flex items-center gap-2">
              <Download className="h-3.5 w-3.5 text-sage" />
              LockIn{" "}
              <strong className="font-mono font-semibold">
                v{availableUpdate.version}
              </strong>{" "}
              is ready to install.
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={updatingProgress !== null}
                onClick={() => void handleInstallUpdate()}
                className="rounded-md bg-accent px-2.5 py-1 text-[11px] font-semibold text-accent-ink hover:bg-accent-hover disabled:opacity-50"
              >
                {updatingProgress !== null
                  ? `Updating… ${updatingProgress}%`
                  : "Update & restart"}
              </button>
              <button
                type="button"
                onClick={() => {
                  void availableUpdate.update?.close().catch(() => {});
                  setAvailableUpdate(null);
                }}
                className="text-ink-muted underline underline-offset-2 hover:text-ink"
              >
                Later
              </button>
            </div>
          </div>
        ) : null}

        {/* Gentle Distraction Guard warning (never force-closes apps) */}
        {warnedApps.length > 0 ? (
          <div
            role="status"
            className="flex flex-wrap items-center justify-between gap-3 border-b border-accent/40 bg-accent/10 px-6 py-2.5 text-xs text-ink"
          >
            <span className="flex items-center gap-2">
              <ShieldAlert className="h-4 w-4 shrink-0 text-accent" />
              Heads up:{" "}
              <strong className="font-semibold">
                {warnedApps.join(", ")}
              </strong>{" "}
              is running during your focus session. LockIn won&apos;t close it
              for you — close it if it&apos;s distracting, or dismiss.
            </span>
            <button
              type="button"
              onClick={() => void handleSnoozeWarnedApps()}
              className="rounded-md border border-line-strong bg-surface px-2.5 py-1 text-[11px] font-medium text-ink hover:border-accent"
            >
              Dismiss for this session
            </button>
          </div>
        ) : null}

        {/* Gentle 10-minute start nudge banner */}
        {nudgeBanner ? (
          <div
            role="status"
            className="flex flex-wrap items-center justify-between gap-3 border-b border-accent/35 bg-accent/10 px-6 py-2.5 text-xs text-ink"
          >
            <span>
              Ready to begin{" "}
              <strong className="font-semibold">{nudgeBanner.taskTitle}</strong>
              ? First step →{" "}
              <span className="text-ink-muted">{nudgeBanner.firstStep}</span>
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setSelectedTaskId(nudgeBanner.taskId);
                  setScreen("focus");
                  void handleStartFiveMin(nudgeBanner.taskId);
                }}
                className="inline-flex items-center gap-1 rounded-md bg-accent px-2.5 py-1 text-[11px] font-semibold text-accent-ink hover:bg-accent-hover"
              >
                <Zap className="h-3 w-3" aria-hidden="true" />
                Just 5 minutes
              </button>
              <button
                type="button"
                onClick={() => setNudgeBanner(null)}
                className="text-ink-muted underline underline-offset-2 hover:text-ink"
              >
                Dismiss
              </button>
            </div>
          </div>
        ) : null}

        <main
          className={`min-h-0 flex-1 overflow-y-auto ${
            screen === "study"
              ? isPdfStudy && chromeAutoHidden
                ? "p-0"
                : "p-4"
              : "px-8 py-7"
          }`}
        >
          {screen === "today" ? (
            <TodayScreen
              todayDate={todayDate}
              tasks={tasks}
              activeTaskId={timer.taskId}
              errorMessage={errorMessage}
              onDismissError={() => setErrorMessage(null)}
              onNewTask={() => {
                setEditingTask(null);
                setTaskModalOpen(true);
              }}
              onEditTask={(task) => {
                setEditingTask(task);
                setTaskModalOpen(true);
              }}
              onToggleComplete={(id) => void handleToggleComplete(id)}
              onToggleFocus={(task) => void handleToggleFocus(task)}
              onDeleteTask={(id) => void handleDeleteTask(id)}
              onStartFocusWithTask={handleStartFocusWithTask}
              onOpenStudyTask={handleOpenStudyTask}
            />
          ) : screen === "plans" ? (
            <StudyPlansScreen
              todayDate={todayDate}
              plans={studyPlans}
              tasks={tasks}
              onCreatePlan={handleCreateStudyPlan}
              onUpdatePlan={handleUpdateStudyPlan}
              onDeletePlan={handleDeleteStudyPlan}
              onAddTopics={handleAddStudyTopics}
              onToggleTopic={handleToggleStudyTopic}
              onSetTopicDeadline={handleSetStudyTopicDeadline}
              onDeleteTopic={handleDeleteStudyTopic}
              onSendTopicToToday={handleSendTopicToToday}
            />
          ) : screen === "focus" ? (
            <FocusScreen
              tasks={tasks}
              selectedTaskId={selectedTaskId}
              onSelectTask={(id) => {
                setSelectedTaskId(id);
                if (inTauri && timer.status === "idle") {
                  void api.armStartNudge(id).catch(() => {});
                }
              }}
              timer={timer}
              settings={settings}
              recentSessions={recentSessions}
              completionBanner={completionBanner}
              onDismissBanner={() => setCompletionBanner(null)}
              onStart={() => void handleStartSession()}
              onStartFiveMin={() => void handleStartFiveMin()}
              onPause={() => void handlePause()}
              onResume={() => void handleResume()}
              onRequestStopEarly={() => setQuitModalOpen(true)}
              onChangePhase={(phase) => void handleChangePhase(phase)}
              onOpenTimerSettings={() => setSettingsModalOpen(true)}
              onOpenParkingLotQuick={() => setParkingModalOpen(true)}
              onGoToParkingLot={() => setScreen("parking")}
              unreviewedParkingCount={unreviewedParkingCount}
              onGoToToday={() => setScreen("today")}
              onOpenStudyTask={handleOpenStudyTask}
              chromeAutoHidden={chromeAutoHidden}
              onToggleChromePin={handleToggleChromePin}
              hideRunningTimer={hideRunningTimer}
              onToggleHideTimer={() => setHideRunningTimer((v) => !v)}
            />
          ) : screen === "parking" ? (
            <ParkingLotScreen
              items={parkingItems}
              currentPhase={timer.phase}
              onAdd={handleAddParkingItem}
              onUpdate={handleUpdateParkingItem}
              onToggleReviewed={handleToggleParkingReviewed}
              onConvertToTask={handleConvertParkingToTask}
              onDelete={handleDeleteParkingItem}
            />
          ) : screen === "review" ? (
            <ReviewScreen
              stats={reviewStats}
              onStartFocus={() => setScreen("focus")}
            />
          ) : screen === "settings" ? (
            <SettingsScreen
              timerSettings={settings}
              soundSettings={soundSettings}
              appPrefs={appPrefs}
              autostartEnabled={autostartEnabled}
              shortcutStatus={shortcutStatus}
              platformInfo={platformInfo}
              blockedItems={blockedItems}
              guardInfo={guardInfo}
              onSaveTimerAndSound={handleSaveTimerSettings}
              onSaveAppPrefs={handleSaveAppPrefs}
              onToggleAutostart={handleToggleAutostart}
              onAddBlockedItem={handleAddBlockedItem}
              onToggleBlockedItem={handleToggleBlockedItem}
              onDeleteBlockedItem={handleDeleteBlockedItem}
              onRegenerateToken={handleRegenerateToken}
              onExportData={handleExportData}
              onDeleteAllData={handleDeleteAllData}
            />
          ) : activeStudyTask?.resourceType === "pdf" ? (
            <PdfStudyScreen
              task={activeStudyTask}
              timer={timer}
              notes={studyNotes}
              onBack={() => setScreen("today")}
              onTaskUpdated={handleTaskUpdatedInline}
              onStartTimer={() => void handleStartSession()}
              onPauseTimer={() => void handlePause()}
              onResumeTimer={() => void handleResume()}
              onRequestStopEarly={() => setQuitModalOpen(true)}
              onOpenSettings={() => setSettingsModalOpen(true)}
              onOpenParkingLot={() => setParkingModalOpen(true)}
              onAddNote={handleAddPdfNote}
              onUpdateNote={handleUpdateNote}
              onDeleteNote={handleDeleteNote}
              chromeAutoHidden={chromeAutoHidden}
              onToggleChromePin={handleToggleChromePin}
              isFullscreen={isFullscreen}
              onToggleFullscreen={() => void handleToggleFullscreen()}
            />
          ) : activeStudyTask?.resourceType === "youtube" ? (
            <YouTubeStudyScreen
              task={activeStudyTask}
              timer={timer}
              notes={studyNotes}
              onBack={() => setScreen("today")}
              onTaskUpdated={handleTaskUpdatedInline}
              onStartTimer={() => void handleStartSession()}
              onPauseTimer={() => void handlePause()}
              onResumeTimer={() => void handleResume()}
              onRequestStopEarly={() => setQuitModalOpen(true)}
              onOpenSettings={() => setSettingsModalOpen(true)}
              onOpenParkingLot={() => setParkingModalOpen(true)}
              onAddNote={handleAddYoutubeNote}
              onUpdateNote={handleUpdateNote}
              onDeleteNote={handleDeleteNote}
              chromeAutoHidden={chromeAutoHidden}
              onToggleChromePin={handleToggleChromePin}
            />
          ) : (
            <StudyHubScreen
              task={activeStudyTask}
              tasks={tasks}
              onSelectTask={setSelectedTaskId}
              onTaskUpdated={handleTaskUpdatedInline}
              onGoToToday={() => setScreen("today")}
            />
          )}
        </main>
      </div>

      <TaskFormModal
        open={taskModalOpen}
        editingTask={editingTask}
        todayFocusCount={todayFocusCount}
        maxFocusPerDay={3}
        onClose={() => {
          setTaskModalOpen(false);
          setEditingTask(null);
        }}
        onCreate={handleCreateTask}
        onUpdate={handleUpdateTask}
      />

      <RolloverModal
        open={rolloverCandidates.length > 0}
        candidates={rolloverCandidates}
        availableSlots={Math.max(0, 3 - todayFocusCount)}
        onResolve={handleResolveRollover}
      />

      <QuitReasonModal
        open={quitModalOpen}
        onClose={() => setQuitModalOpen(false)}
        onConfirm={handleStopEarly}
      />

      <SleepRecoveryModal
        open={timer.status === "awaiting_sleep_decision"}
        sleepSeconds={timer.pendingSleepSeconds}
        onResolve={handleResolveSleep}
      />

      <TimerSettingsModal
        open={settingsModalOpen}
        settings={settings}
        soundSettings={soundSettings}
        onClose={() => setSettingsModalOpen(false)}
        onSave={handleSaveTimerSettings}
      />

      <ParkingLotModal
        open={parkingModalOpen}
        onClose={() => setParkingModalOpen(false)}
        onSave={handleAddParkingItem}
      />

      <FiveMinContinueModal
        open={fiveMinContinue !== null}
        remainingMinutes={
          fiveMinContinue
            ? Math.max(1, Math.round(fiveMinContinue.remainingSeconds / 60))
            : 20
        }
        onContinue={async () => {
          if (!fiveMinContinue) return;
          const { taskId, remainingSeconds } = fiveMinContinue;
          setFiveMinContinue(null);
          await handleStartSession({
            taskId,
            phase: "work",
            mode: "pomodoro",
            customSeconds: remainingSeconds,
          });
        }}
        onFinishHere={() => {
          setFiveMinContinue(null);
          setCompletionBanner(
            "5-minute start logged — take a breather whenever you're ready."
          );
        }}
      />
    </div>
  );
}

export default App;
