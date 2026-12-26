import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { ambientAudio, type AmbientTrack } from "../lib/ambientAudio";
import { getDefaultBackend, type BackendClient } from "../lib/backend";
import {
  shouldAutoHideChrome,
  shouldAutoHideTopBar,
  toggleChromeOverride,
  type ChromeOverride,
} from "../lib/focusChrome";
import { sounds } from "../lib/sound";
import type { UpdateCheckResult } from "../lib/updater";
import type {
  AppPreferences,
  BlockedAppWarningPayload,
  BlockedItem,
  BlockedKind,
  CreateStudyPlanInput,
  CreateTaskInput,
  DailyReviewStats,
  GuardConnectionInfo,
  NudgeEventPayload,
  ParkingLotItem,
  PlatformInfo,
  ShortcutRegistrationStatus,
  SoundSettings,
  StudyPlanWithTopics,
  Task,
  TimerCompletedPayload,
  TimerPhase,
  TimerSettings,
  TimerSnapshot,
  UpdateStudyPlanInput,
  UpdateTaskInput,
} from "../types/models";

export type NavTab =
  | "today"
  | "plans"
  | "focus"
  | "study"
  | "mind_dump"
  | "review"
  | "settings";

const DEFAULT_TIMER_SETTINGS: TimerSettings = {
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

const DEFAULT_PREFERENCES: AppPreferences = {
  theme: "dark",
  parkingLotShortcut: "Ctrl+Shift+P",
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

export interface TaskModalState {
  open: boolean;
  editingTask: Task | null;
  defaultFocusToday: boolean;
}

export interface WorkspaceContextValue {
  backend: BackendClient;
  loading: boolean;
  activeTab: NavTab;
  setActiveTab: (tab: NavTab) => void;

  todayDate: string;
  tasks: Task[];
  todayTasks: Task[];
  backlogTasks: Task[];
  completedTasks: Task[];
  todoTasks: Task[];

  selectedTaskId: string | null;
  setSelectedTaskId: (taskId: string | null) => void;
  /** Non-null ONLY when timer is running, paused, or awaiting sleep decision. */
  activeRunningTaskId: string | null;
  /** Safe resolved task for Focus/Study — never trapped by an idle or deleted timer.taskId. */
  resolvedFocusTask: Task | null;

  studyTaskId: string | null;
  studyTask: Task | null;
  openTaskInStudy: (task: Task) => void;
  openTaskInFocus: (task: Task) => void;

  studyPlans: StudyPlanWithTopics[];
  parkingLotItems: ParkingLotItem[];
  unreviewedParkingCount: number;
  reviewStats: DailyReviewStats | null;

  timer: TimerSnapshot;
  timerSettings: TimerSettings;
  soundSettings: SoundSettings;
  preferences: AppPreferences;
  platformInfo: PlatformInfo | null;
  shortcutStatus: ShortcutRegistrationStatus | null;
  autostartEnabled: boolean;
  blockedItems: BlockedItem[];
  guardInfo: GuardConnectionInfo | null;
  mediaServerUrl: string;

  // Ambient study audio
  ambientTrack: AmbientTrack;
  ambientVolume: number;
  setAmbientTrack: (track: AmbientTrack) => void;
  setAmbientVolume: (vol: number) => void;

  // Auto-hide chrome & fullscreen
  chromeOverride: ChromeOverride;
  autoHideSidebar: boolean;
  autoHideTopBar: boolean;
  toggleChromePin: () => void;
  isFullscreen: boolean;
  toggleFullscreen: () => Promise<void>;

  // Global banners
  errorMessage: string | null;
  clearError: () => void;
  reportError: (err: unknown) => void;
  statusMessage: string | null;
  clearStatus: () => void;
  showStatus: (msg: string) => void;

  nudge: NudgeEventPayload | null;
  dismissNudge: () => void;
  guardWarning: BlockedAppWarningPayload | null;
  dismissGuardWarning: () => void;
  snoozeBlockedApps: (apps: string[]) => Promise<void>;

  updateAvailable: UpdateCheckResult | null;
  dismissUpdateBanner: () => void;

  // Modals
  taskModal: TaskModalState;
  openCreateTaskModal: (defaultFocusToday?: boolean) => void;
  openEditTaskModal: (task: Task) => void;
  closeTaskModal: () => void;

  quitModalOpen: boolean;
  setQuitModalOpen: (open: boolean) => void;
  parkingModalOpen: boolean;
  setParkingModalOpen: (open: boolean) => void;
  timerSettingsOpen: boolean;
  setTimerSettingsOpen: (open: boolean) => void;
  fiveMinOffer: TimerCompletedPayload | null;
  setFiveMinOffer: (offer: TimerCompletedPayload | null) => void;
  rolloverCandidates: Task[];

  // Task operations
  createTask: (input: CreateTaskInput) => Promise<Task | null>;
  updateTask: (input: UpdateTaskInput) => Promise<Task | null>;
  setTaskFocus: (id: string, pickForToday: boolean) => Promise<void>;
  toggleTaskComplete: (id: string) => Promise<void>;
  deleteTask: (id: string) => Promise<void>;
  resolveRollover: (acceptedIds: string[], dismissedIds: string[]) => Promise<void>;
  replaceTaskInState: (task: Task) => void;

  // Timer operations
  startFocus: (
    taskId?: string,
    opts?: { phase?: TimerPhase; mode?: string; customSeconds?: number }
  ) => Promise<boolean>;
  startFiveMinuteFocus: (taskId?: string) => Promise<boolean>;
  pauseTimer: () => Promise<void>;
  resumeTimer: () => Promise<void>;
  stopTimerEarly: (reason: string) => Promise<boolean>;
  resolveSleep: (countTime: boolean) => Promise<void>;
  setTimerPhase: (phase: TimerPhase) => Promise<void>;
  saveTimerSettings: (settings: TimerSettings) => Promise<void>;
  saveSoundSettings: (settings: SoundSettings) => Promise<void>;

  // Study plans
  createStudyPlan: (input: CreateStudyPlanInput) => Promise<StudyPlanWithTopics | null>;
  updateStudyPlan: (input: UpdateStudyPlanInput) => Promise<void>;
  deleteStudyPlan: (planId: string) => Promise<void>;
  addStudyTopics: (planId: string, titles: string[]) => Promise<void>;
  toggleStudyTopic: (topicId: string) => Promise<void>;
  setStudyTopicDeadline: (topicId: string, deadline: string | null) => Promise<void>;
  setStudyTopicDates: (
    topicId: string,
    startDate: string | null,
    deadline: string | null
  ) => Promise<void>;
  deleteStudyTopic: (topicId: string) => Promise<void>;
  sendTopicToToday: (topicId: string, firstStep: string) => Promise<boolean>;
  addTaskPdfs: (taskId: string, pdfPaths: string[]) => Promise<Task | null>;
  removeTaskPdf: (taskId: string, pdfId: string) => Promise<Task | null>;

  // Mind dump
  addParkingLotItem: (content: string) => Promise<boolean>;
  updateParkingLotItem: (id: string, content: string) => Promise<void>;
  setParkingLotReviewed: (id: string, reviewed: boolean) => Promise<void>;
  convertParkingLotToTask: (itemId: string, firstStep: string) => Promise<boolean>;
  deleteParkingLotItem: (id: string) => Promise<void>;

  // Preferences & settings
  savePreferences: (next: AppPreferences) => Promise<void>;
  toggleAutostart: (enabled: boolean) => Promise<void>;
  addBlockedItem: (kind: BlockedKind, value: string) => Promise<void>;
  toggleBlockedItem: (id: string, enabled: boolean) => Promise<void>;
  deleteBlockedItem: (id: string) => Promise<void>;
  regenerateGuardToken: () => Promise<void>;
  exportAllData: () => Promise<void>;
  deleteAllData: () => Promise<void>;
  refreshReviewStats: () => Promise<void>;
  refreshAll: () => Promise<void>;
}

const WorkspaceContext = createContext<WorkspaceContextValue | null>(null);

function extractErrorMessage(err: unknown): string {
  if (err instanceof Error) return err.message;
  if (typeof err === "string") return err;
  return "Something went wrong. Please try again.";
}

export function WorkspaceProvider({
  backend: injectedBackend,
  children,
}: {
  backend?: BackendClient;
  children: ReactNode;
}) {
  const backend = useMemo(
    () => injectedBackend ?? getDefaultBackend(),
    [injectedBackend]
  );

  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<NavTab>("today");

  const [todayDate, setTodayDate] = useState(() =>
    new Date().toISOString().slice(0, 10)
  );
  const [tasks, setTasks] = useState<Task[]>([]);
  const [studyPlans, setStudyPlans] = useState<StudyPlanWithTopics[]>([]);
  const [parkingLotItems, setParkingLotItems] = useState<ParkingLotItem[]>([]);
  const [reviewStats, setReviewStats] = useState<DailyReviewStats | null>(null);

  const [timer, setTimer] = useState<TimerSnapshot>(DEFAULT_TIMER);
  const [timerSettings, setTimerSettings] = useState<TimerSettings>(
    DEFAULT_TIMER_SETTINGS
  );
  const [soundSettings, setSoundSettings] = useState<SoundSettings>(
    DEFAULT_SOUND_SETTINGS
  );
  const soundSettingsRef = useRef(soundSettings);
  soundSettingsRef.current = soundSettings;

  const [preferences, setPreferences] =
    useState<AppPreferences>(DEFAULT_PREFERENCES);
  const [platformInfo, setPlatformInfo] = useState<PlatformInfo | null>(null);
  const [shortcutStatus, setShortcutStatus] =
    useState<ShortcutRegistrationStatus | null>(null);
  const [autostartEnabled, setAutostartEnabled] = useState(false);
  const [blockedItems, setBlockedItems] = useState<BlockedItem[]>([]);
  const [guardInfo, setGuardInfo] = useState<GuardConnectionInfo | null>(null);
  const [mediaServerUrl, setMediaServerUrl] = useState("");

  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null);
  const [studyTaskId, setStudyTaskId] = useState<string | null>(null);

  // Ambient audio (volume in 0..100 percent to match AmbientAudioEngine)
  const [ambientTrack, setAmbientTrack] = useState<AmbientTrack>("off");
  const [ambientVolume, setAmbientVolume] = useState<number>(45);

  // Chrome & fullscreen
  const [chromeOverride, setChromeOverride] = useState<ChromeOverride>("auto");
  const [isFullscreen, setIsFullscreen] = useState(false);

  // Banners
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [nudge, setNudge] = useState<NudgeEventPayload | null>(null);
  const [guardWarning, setGuardWarning] =
    useState<BlockedAppWarningPayload | null>(null);
  const [updateAvailable, setUpdateAvailable] =
    useState<UpdateCheckResult | null>(null);

  // Modals
  const [taskModal, setTaskModal] = useState<TaskModalState>({
    open: false,
    editingTask: null,
    defaultFocusToday: true,
  });
  const [quitModalOpen, setQuitModalOpen] = useState(false);
  const [parkingModalOpen, setParkingModalOpen] = useState(false);
  const [timerSettingsOpen, setTimerSettingsOpen] = useState(false);
  const [fiveMinOffer, setFiveMinOffer] =
    useState<TimerCompletedPayload | null>(null);
  const [rolloverCandidates, setRolloverCandidates] = useState<Task[]>([]);

  const reportError = useCallback((err: unknown) => {
    setErrorMessage(extractErrorMessage(err));
  }, []);

  const showStatus = useCallback((msg: string) => {
    setStatusMessage(msg);
  }, []);

  useEffect(() => {
    if (!statusMessage) return;
    const id = setTimeout(() => setStatusMessage(null), 4000);
    return () => clearTimeout(id);
  }, [statusMessage]);

  // Apply theme to :root
  useEffect(() => {
    const root = document.documentElement;
    root.dataset.theme = preferences.theme;
    root.classList.toggle("dark", preferences.theme === "dark");
  }, [preferences.theme]);

  // Ambient audio playback sync (track changes)
  useEffect(() => {
    ambientAudio.setTrack(ambientTrack);
  }, [ambientTrack]);

  // Ambient audio volume sync (never stops playback)
  useEffect(() => {
    ambientAudio.setVolume(ambientVolume);
  }, [ambientVolume]);

  // Cleanup audio only on unmount
  useEffect(() => {
    return () => {
      ambientAudio.stop();
    };
  }, []);

  const refreshReviewStats = useCallback(async () => {
    try {
      const stats = await backend.getDailyReviewStats();
      setReviewStats(stats);
    } catch (err) {
      reportError(err);
    }
  }, [backend, reportError]);

  const refreshAll = useCallback(async () => {
    try {
      const [
        today,
        taskList,
        plans,
        parking,
        stats,
        tState,
        tSettings,
        sSettings,
        prefs,
        platform,
        shortcut,
        blocked,
        guard,
        mediaUrl,
        rollover,
      ] = await Promise.all([
        backend.getTodayDate(),
        backend.listTasks(),
        backend.listStudyPlans(),
        backend.listParkingLotItems(),
        backend.getDailyReviewStats(),
        backend.getTimerState(),
        backend.getTimerSettings(),
        backend.getSoundSettings(),
        backend.getAppPreferences(),
        backend.getPlatformInfo(),
        backend.getShortcutStatus(),
        backend.listBlockedItems(),
        backend.getGuardConnectionInfo(),
        backend.getMediaServerUrl(),
        backend.getRolloverCandidates(),
      ]);

      setTodayDate(today);
      setTasks(taskList);
      setStudyPlans(plans);
      setParkingLotItems(parking);
      setReviewStats(stats);
      setTimer(tState);
      setTimerSettings(tSettings);
      setSoundSettings(sSettings);
      setPreferences(prefs);
      setPlatformInfo(platform);
      setShortcutStatus(shortcut);
      setBlockedItems(blocked);
      setGuardInfo(guard);
      setMediaServerUrl(mediaUrl);
      setRolloverCandidates(rollover);

      try {
        const auto = await backend.getAutostartEnabled();
        setAutostartEnabled(auto);
      } catch {
        setAutostartEnabled(false);
      }

      try {
        const fs = await backend.getWindowFullscreen();
        setIsFullscreen(fs);
      } catch {
        setIsFullscreen(false);
      }

      if (prefs.autoCheckUpdates && backend.isDesktopRuntime) {
        backend
          .checkForUpdate()
          .then((res) => {
            if (res.status === "available") setUpdateAvailable(res);
          })
          .catch(() => {});
      }
    } catch (err) {
      reportError(err);
    } finally {
      setLoading(false);
    }
  }, [backend, reportError]);

  useEffect(() => {
    void refreshAll();
  }, [refreshAll]);

  // Subscribe to backend events
  useEffect(() => {
    let disposed = false;
    const unlisteners: (() => void)[] = [];

    const bind = async () => {
      const u1 = await backend.onTimerState((snap) => {
        if (!disposed) setTimer(snap);
      });
      const u2 = await backend.onTimerCompleted((payload) => {
        if (disposed) return;
        if (payload.completedPhase === "work") {
          sounds.workComplete(soundSettingsRef.current);
        } else {
          sounds.breakComplete(soundSettingsRef.current);
        }
        if (payload.mode === "five_min" && payload.remainingFullWorkSeconds > 0) {
          setFiveMinOffer(payload);
        }
        void backend.getDailyReviewStats().then(setReviewStats).catch(() => {});
      });
      const u3 = await backend.onNudgeReminder((payload) => {
        if (!disposed) setNudge(payload);
      });
      const u4 = await backend.onGuardAppWarning((payload) => {
        if (!disposed) setGuardWarning(payload);
      });
      const u5 = await backend.onTrayOpenParkingLot(() => {
        if (!disposed) setParkingModalOpen(true);
      });

      if (disposed) {
        u1();
        u2();
        u3();
        u4();
        u5();
      } else {
        unlisteners.push(u1, u2, u3, u4, u5);
      }
    };

    void bind();
    return () => {
      disposed = true;
      unlisteners.forEach((fn) => fn());
    };
  }, [backend]);

  // Derived task lists
  const todoTasks = useMemo(
    () => tasks.filter((t) => t.status === "todo"),
    [tasks]
  );
  const todayTasks = useMemo(
    () => todoTasks.filter((t) => t.focusDate === todayDate),
    [todoTasks, todayDate]
  );
  const backlogTasks = useMemo(
    () => todoTasks.filter((t) => t.focusDate !== todayDate),
    [todoTasks, todayDate]
  );
  const completedTasks = useMemo(
    () => tasks.filter((t) => t.status === "done"),
    [tasks]
  );

  // Critical invariant: ONLY trust timer.taskId while a session is actually active!
  const activeRunningTaskId =
    timer.status !== "idle" ? timer.taskId : null;

  const resolvedFocusTask = useMemo(() => {
    if (activeRunningTaskId) {
      const active = tasks.find((t) => t.id === activeRunningTaskId);
      if (active) return active;
    }
    if (selectedTaskId) {
      const selected = todoTasks.find((t) => t.id === selectedTaskId);
      if (selected) return selected;
    }
    return todayTasks[0] ?? todoTasks[0] ?? null;
  }, [activeRunningTaskId, tasks, selectedTaskId, todoTasks, todayTasks]);

  const studyTask = useMemo(() => {
    if (studyTaskId) {
      const found = tasks.find((t) => t.id === studyTaskId);
      if (found) return found;
    }
    return (
      tasks.find(
        (t) =>
          t.status === "todo" &&
          (t.resourceType === "pdf" || t.resourceType === "youtube")
      ) ?? null
    );
  }, [studyTaskId, tasks]);

  const isPdfStudy =
    activeTab === "study" && studyTask?.resourceType === "pdf";
  const isYouTubeStudy =
    activeTab === "study" && studyTask?.resourceType === "youtube";

  const chromeInput = useMemo(
    () => ({
      timerStatus: timer.status,
      timerPhase: timer.phase,
      isPdfStudy,
      isYouTubeStudy,
      override: chromeOverride,
    }),
    [timer.status, timer.phase, isPdfStudy, isYouTubeStudy, chromeOverride]
  );

  const autoHideSidebar = shouldAutoHideChrome(chromeInput);
  const autoHideTopBar = shouldAutoHideTopBar(chromeInput);

  const toggleChromePin = useCallback(() => {
    setChromeOverride((prev) =>
      toggleChromeOverride({ ...chromeInput, override: prev })
    );
  }, [chromeInput]);

  const toggleFullscreen = useCallback(async () => {
    try {
      const next = await backend.setWindowFullscreen(!isFullscreen);
      setIsFullscreen(next);
    } catch (err) {
      reportError(err);
    }
  }, [backend, isFullscreen, reportError]);

  const openTaskInStudy = useCallback((task: Task) => {
    setSelectedTaskId(task.id);
    setStudyTaskId(task.id);
    setActiveTab("study");
  }, []);

  const openTaskInFocus = useCallback((task: Task) => {
    setSelectedTaskId(task.id);
    setActiveTab("focus");
  }, []);

  const replaceTaskInState = useCallback((updated: Task) => {
    setTasks((prev) => prev.map((t) => (t.id === updated.id ? updated : t)));
  }, []);

  // Task CRUD
  const createTask = useCallback(
    async (input: CreateTaskInput): Promise<Task | null> => {
      try {
        setErrorMessage(null);
        const created = await backend.createTask(input);
        setTasks((prev) => [created, ...prev]);
        if (!selectedTaskId) setSelectedTaskId(created.id);
        return created;
      } catch (err) {
        reportError(err);
        return null;
      }
    },
    [backend, reportError, selectedTaskId]
  );

  const updateTask = useCallback(
    async (input: UpdateTaskInput): Promise<Task | null> => {
      try {
        setErrorMessage(null);
        const updated = await backend.updateTask(input);
        replaceTaskInState(updated);
        return updated;
      } catch (err) {
        reportError(err);
        return null;
      }
    },
    [backend, replaceTaskInState, reportError]
  );

  const setTaskFocus = useCallback(
    async (id: string, pickForToday: boolean) => {
      try {
        setErrorMessage(null);
        const updated = await backend.setTaskFocus(id, pickForToday);
        replaceTaskInState(updated);
      } catch (err) {
        reportError(err);
      }
    },
    [backend, replaceTaskInState, reportError]
  );

  const toggleTaskComplete = useCallback(
    async (id: string) => {
      try {
        setErrorMessage(null);
        const updated = await backend.toggleTaskComplete(id);
        replaceTaskInState(updated);
        void refreshReviewStats();
      } catch (err) {
        reportError(err);
      }
    },
    [backend, replaceTaskInState, reportError, refreshReviewStats]
  );

  const deleteTask = useCallback(
    async (id: string) => {
      try {
        setErrorMessage(null);
        await backend.deleteTask(id);
        setTasks((prev) => prev.filter((t) => t.id !== id));
        setSelectedTaskId((prev) => (prev === id ? null : prev));
        setStudyTaskId((prev) => (prev === id ? null : prev));
        // Sync timer state in case deleted task was active
        const freshTimer = await backend.getTimerState();
        setTimer(freshTimer);
      } catch (err) {
        reportError(err);
      }
    },
    [backend, reportError]
  );

  const resolveRollover = useCallback(
    async (acceptedIds: string[], dismissedIds: string[]) => {
      try {
        setErrorMessage(null);
        const updated = await backend.resolveRollover(acceptedIds, dismissedIds);
        setTasks(updated);
        setRolloverCandidates([]);
      } catch (err) {
        reportError(err);
      }
    },
    [backend, reportError]
  );

  // Timer actions
  const startFocus = useCallback(
    async (
      explicitTaskId?: string,
      opts?: { phase?: TimerPhase; mode?: string; customSeconds?: number }
    ): Promise<boolean> => {
      const targetId = explicitTaskId ?? resolvedFocusTask?.id;
      if (!targetId) {
        setErrorMessage("Create or select a task before starting focus.");
        return false;
      }
      try {
        setErrorMessage(null);
        const snap = await backend.startFocusSession(
          targetId,
          opts?.phase,
          opts?.mode,
          opts?.customSeconds
        );
        sounds.unlock();
        sounds.sessionStart(soundSettingsRef.current);
        setTimer(snap);
        setSelectedTaskId(targetId);
        return true;
      } catch (err) {
        reportError(err);
        return false;
      }
    },
    [backend, resolvedFocusTask, reportError]
  );

  const startFiveMinuteFocus = useCallback(
    async (taskId?: string): Promise<boolean> => {
      const ok = await startFocus(taskId, {
        phase: "work",
        mode: "five_min",
        customSeconds: 300,
      });
      if (ok && activeTab !== "study") {
        setActiveTab("focus");
      }
      return ok;
    },
    [startFocus, activeTab]
  );

  const pauseTimer = useCallback(async () => {
    try {
      setErrorMessage(null);
      const snap = await backend.pauseTimer();
      setTimer(snap);
    } catch (err) {
      reportError(err);
    }
  }, [backend, reportError]);

  const resumeTimer = useCallback(async () => {
    try {
      setErrorMessage(null);
      const snap = await backend.resumeTimer();
      setTimer(snap);
    } catch (err) {
      reportError(err);
    }
  }, [backend, reportError]);

  const stopTimerEarly = useCallback(
    async (reason: string): Promise<boolean> => {
      try {
        setErrorMessage(null);
        const snap = await backend.stopTimerEarly(reason);
        setTimer(snap);
        setQuitModalOpen(false);
        void refreshReviewStats();
        return true;
      } catch (err) {
        reportError(err);
        return false;
      }
    },
    [backend, reportError, refreshReviewStats]
  );

  const resolveSleep = useCallback(
    async (countTime: boolean) => {
      try {
        setErrorMessage(null);
        const snap = await backend.resolveSleep(countTime);
        setTimer(snap);
      } catch (err) {
        reportError(err);
      }
    },
    [backend, reportError]
  );

  const setTimerPhase = useCallback(
    async (phase: TimerPhase) => {
      try {
        setErrorMessage(null);
        const snap = await backend.setTimerPhase(phase);
        setTimer(snap);
      } catch (err) {
        reportError(err);
      }
    },
    [backend, reportError]
  );

  const saveTimerSettings = useCallback(
    async (settings: TimerSettings) => {
      try {
        setErrorMessage(null);
        const saved = await backend.saveTimerSettings(settings);
        setTimerSettings(saved);
        const snap = await backend.getTimerState();
        setTimer(snap);
        showStatus("Timer settings saved.");
      } catch (err) {
        reportError(err);
      }
    },
    [backend, reportError, showStatus]
  );

  const saveSoundSettings = useCallback(
    async (settings: SoundSettings) => {
      try {
        setErrorMessage(null);
        const saved = await backend.saveSoundSettings(settings);
        setSoundSettings(saved);
      } catch (err) {
        reportError(err);
      }
    },
    [backend, reportError]
  );

  // Study plans
  const createStudyPlan = useCallback(
    async (input: CreateStudyPlanInput) => {
      try {
        setErrorMessage(null);
        const plan = await backend.createStudyPlan(input);
        setStudyPlans((prev) => [plan, ...prev]);
        return plan;
      } catch (err) {
        reportError(err);
        return null;
      }
    },
    [backend, reportError]
  );

  const updateStudyPlan = useCallback(
    async (input: UpdateStudyPlanInput) => {
      try {
        setErrorMessage(null);
        const updated = await backend.updateStudyPlan(input);
        setStudyPlans((prev) =>
          prev.map((p) => (p.id === updated.id ? updated : p))
        );
      } catch (err) {
        reportError(err);
      }
    },
    [backend, reportError]
  );

  const deleteStudyPlan = useCallback(
    async (planId: string) => {
      try {
        setErrorMessage(null);
        await backend.deleteStudyPlan(planId);
        setStudyPlans((prev) => prev.filter((p) => p.id !== planId));
      } catch (err) {
        reportError(err);
      }
    },
    [backend, reportError]
  );

  const addStudyTopics = useCallback(
    async (planId: string, titles: string[]) => {
      try {
        setErrorMessage(null);
        const updated = await backend.addStudyTopics(planId, titles);
        setStudyPlans((prev) =>
          prev.map((p) => (p.id === updated.id ? updated : p))
        );
      } catch (err) {
        reportError(err);
      }
    },
    [backend, reportError]
  );

  const toggleStudyTopic = useCallback(
    async (topicId: string) => {
      try {
        setErrorMessage(null);
        const updated = await backend.toggleStudyTopic(topicId);
        setStudyPlans((prev) =>
          prev.map((p) =>
            p.id === updated.planId
              ? {
                  ...p,
                  topics: p.topics.map((t) =>
                    t.id === updated.id ? updated : t
                  ),
                }
              : p
          )
        );
      } catch (err) {
        reportError(err);
      }
    },
    [backend, reportError]
  );

  const setStudyTopicDeadline = useCallback(
    async (topicId: string, deadline: string | null) => {
      try {
        setErrorMessage(null);
        const updated = await backend.setStudyTopicDeadline(topicId, deadline);
        setStudyPlans((prev) =>
          prev.map((p) =>
            p.id === updated.planId
              ? {
                  ...p,
                  topics: p.topics.map((t) =>
                    t.id === updated.id ? updated : t
                  ),
                }
              : p
          )
        );
      } catch (err) {
        reportError(err);
      }
    },
    [backend, reportError]
  );

  const setStudyTopicDates = useCallback(
    async (
      topicId: string,
      startDate: string | null,
      deadline: string | null
    ) => {
      try {
        setErrorMessage(null);
        const updated = await backend.setStudyTopicDates(
          topicId,
          startDate,
          deadline
        );
        setStudyPlans((prev) =>
          prev.map((p) =>
            p.id === updated.planId
              ? {
                  ...p,
                  topics: p.topics.map((t) =>
                    t.id === updated.id ? updated : t
                  ),
                }
              : p
          )
        );
      } catch (err) {
        reportError(err);
      }
    },
    [backend, reportError]
  );

  const addTaskPdfs = useCallback(
    async (taskId: string, pdfPaths: string[]): Promise<Task | null> => {
      try {
        setErrorMessage(null);
        const updated = await backend.addTaskPdfs(taskId, pdfPaths);
        replaceTaskInState(updated);
        return updated;
      } catch (err) {
        reportError(err);
        return null;
      }
    },
    [backend, replaceTaskInState, reportError]
  );

  const removeTaskPdf = useCallback(
    async (taskId: string, pdfId: string): Promise<Task | null> => {
      try {
        setErrorMessage(null);
        const updated = await backend.removeTaskPdf(taskId, pdfId);
        replaceTaskInState(updated);
        return updated;
      } catch (err) {
        reportError(err);
        return null;
      }
    },
    [backend, replaceTaskInState, reportError]
  );

  const deleteStudyTopic = useCallback(
    async (topicId: string) => {
      try {
        setErrorMessage(null);
        await backend.deleteStudyTopic(topicId);
        setStudyPlans((prev) =>
          prev.map((p) => ({
            ...p,
            topics: p.topics.filter((t) => t.id !== topicId),
          }))
        );
      } catch (err) {
        reportError(err);
      }
    },
    [backend, reportError]
  );

  const sendTopicToToday = useCallback(
    async (topicId: string, firstStep: string): Promise<boolean> => {
      try {
        setErrorMessage(null);
        const res = await backend.sendTopicToToday(topicId, firstStep);
        setTasks((prev) => [res.task, ...prev]);
        const freshPlans = await backend.listStudyPlans();
        setStudyPlans(freshPlans);
        showStatus(
          res.addedToToday
            ? `Added "${res.task.title}" to Today's focus.`
            : `Today already has 3 focus tasks — added "${res.task.title}" to your task list.`
        );
        return true;
      } catch (err) {
        reportError(err);
        return false;
      }
    },
    [backend, reportError, showStatus]
  );

  // Mind dump
  const addParkingLotItem = useCallback(
    async (content: string): Promise<boolean> => {
      try {
        setErrorMessage(null);
        const item = await backend.addParkingLotItem(content, timer.sessionId);
        setParkingLotItems((prev) => [item, ...prev]);
        return true;
      } catch (err) {
        reportError(err);
        return false;
      }
    },
    [backend, reportError, timer.sessionId]
  );

  const updateParkingLotItem = useCallback(
    async (id: string, content: string) => {
      try {
        setErrorMessage(null);
        const updated = await backend.updateParkingLotItem(id, content);
        setParkingLotItems((prev) =>
          prev.map((p) => (p.id === updated.id ? updated : p))
        );
      } catch (err) {
        reportError(err);
      }
    },
    [backend, reportError]
  );

  const setParkingLotReviewed = useCallback(
    async (id: string, reviewed: boolean) => {
      try {
        setErrorMessage(null);
        const updated = await backend.setParkingLotReviewed(id, reviewed);
        setParkingLotItems((prev) =>
          prev.map((p) => (p.id === updated.id ? updated : p))
        );
      } catch (err) {
        reportError(err);
      }
    },
    [backend, reportError]
  );

  const convertParkingLotToTask = useCallback(
    async (itemId: string, firstStep: string): Promise<boolean> => {
      try {
        setErrorMessage(null);
        const task = await backend.convertParkingLotToTask(itemId, firstStep);
        setTasks((prev) => [task, ...prev]);
        const fresh = await backend.listParkingLotItems();
        setParkingLotItems(fresh);
        showStatus(`Converted thought into task "${task.title}".`);
        return true;
      } catch (err) {
        reportError(err);
        return false;
      }
    },
    [backend, reportError, showStatus]
  );

  const deleteParkingLotItem = useCallback(
    async (id: string) => {
      try {
        setErrorMessage(null);
        await backend.deleteParkingLotItem(id);
        setParkingLotItems((prev) => prev.filter((p) => p.id !== id));
      } catch (err) {
        reportError(err);
      }
    },
    [backend, reportError]
  );

  // Settings & guard
  const savePreferences = useCallback(
    async (next: AppPreferences) => {
      try {
        setErrorMessage(null);
        const saved = await backend.saveAppPreferences(next);
        setPreferences(saved);
        const status = await backend.getShortcutStatus();
        setShortcutStatus(status);
      } catch (err) {
        reportError(err);
      }
    },
    [backend, reportError]
  );

  const toggleAutostart = useCallback(
    async (enabled: boolean) => {
      try {
        setErrorMessage(null);
        const actual = await backend.setAutostartEnabled(enabled);
        setAutostartEnabled(actual);
      } catch (err) {
        reportError(err);
      }
    },
    [backend, reportError]
  );

  const addBlockedItem = useCallback(
    async (kind: BlockedKind, value: string) => {
      try {
        setErrorMessage(null);
        const created = await backend.addBlockedItem(kind, value);
        setBlockedItems((prev) => [...prev, created]);
      } catch (err) {
        reportError(err);
      }
    },
    [backend, reportError]
  );

  const toggleBlockedItem = useCallback(
    async (id: string, enabled: boolean) => {
      try {
        setErrorMessage(null);
        const updated = await backend.toggleBlockedItem(id, enabled);
        setBlockedItems((prev) =>
          prev.map((b) => (b.id === updated.id ? updated : b))
        );
      } catch (err) {
        reportError(err);
      }
    },
    [backend, reportError]
  );

  const deleteBlockedItem = useCallback(
    async (id: string) => {
      try {
        setErrorMessage(null);
        await backend.deleteBlockedItem(id);
        setBlockedItems((prev) => prev.filter((b) => b.id !== id));
      } catch (err) {
        reportError(err);
      }
    },
    [backend, reportError]
  );

  const regenerateGuardToken = useCallback(async () => {
    try {
      setErrorMessage(null);
      const info = await backend.regenerateGuardToken();
      setGuardInfo(info);
      showStatus("Generated a new pairing token.");
    } catch (err) {
      reportError(err);
    }
  }, [backend, reportError, showStatus]);

  const snoozeBlockedApps = useCallback(
    async (apps: string[]) => {
      try {
        for (const appName of apps) {
          await backend.snoozeBlockedApp(appName);
        }
        setGuardWarning(null);
      } catch (err) {
        reportError(err);
      }
    },
    [backend, reportError]
  );

  const exportAllData = useCallback(async () => {
    try {
      setErrorMessage(null);
      const path = await backend.pickExportPath();
      if (!path) return;
      const written = await backend.exportAllDataToFile(path);
      showStatus(`Backup saved to ${written}`);
    } catch (err) {
      reportError(err);
    }
  }, [backend, reportError, showStatus]);

  const deleteAllData = useCallback(async () => {
    try {
      setErrorMessage(null);
      await backend.deleteAllData();
      setSelectedTaskId(null);
      setStudyTaskId(null);
      await refreshAll();
      showStatus("All local LockIn data has been cleared.");
    } catch (err) {
      reportError(err);
    }
  }, [backend, refreshAll, reportError, showStatus]);

  const unreviewedParkingCount = useMemo(
    () => parkingLotItems.filter((i) => !i.reviewed).length,
    [parkingLotItems]
  );

  const value: WorkspaceContextValue = {
    backend,
    loading,
    activeTab,
    setActiveTab,

    todayDate,
    tasks,
    todayTasks,
    backlogTasks,
    completedTasks,
    todoTasks,

    selectedTaskId,
    setSelectedTaskId,
    activeRunningTaskId,
    resolvedFocusTask,

    studyTaskId,
    studyTask,
    openTaskInStudy,
    openTaskInFocus,

    studyPlans,
    parkingLotItems,
    unreviewedParkingCount,
    reviewStats,

    timer,
    timerSettings,
    soundSettings,
    preferences,
    platformInfo,
    shortcutStatus,
    autostartEnabled,
    blockedItems,
    guardInfo,
    mediaServerUrl,

    ambientTrack,
    ambientVolume,
    setAmbientTrack,
    setAmbientVolume,

    chromeOverride,
    autoHideSidebar,
    autoHideTopBar,
    toggleChromePin,
    isFullscreen,
    toggleFullscreen,

    errorMessage,
    clearError: () => setErrorMessage(null),
    reportError,
    statusMessage,
    clearStatus: () => setStatusMessage(null),
    showStatus,

    nudge,
    dismissNudge: () => setNudge(null),
    guardWarning,
    dismissGuardWarning: () => setGuardWarning(null),
    snoozeBlockedApps,

    updateAvailable,
    dismissUpdateBanner: () => setUpdateAvailable(null),

    taskModal,
    openCreateTaskModal: (defaultFocusToday = true) =>
      setTaskModal({ open: true, editingTask: null, defaultFocusToday }),
    openEditTaskModal: (task) =>
      setTaskModal({ open: true, editingTask: task, defaultFocusToday: false }),
    closeTaskModal: () =>
      setTaskModal((prev) => ({ ...prev, open: false, editingTask: null })),

    quitModalOpen,
    setQuitModalOpen,
    parkingModalOpen,
    setParkingModalOpen,
    timerSettingsOpen,
    setTimerSettingsOpen,
    fiveMinOffer,
    setFiveMinOffer,
    rolloverCandidates,

    createTask,
    updateTask,
    setTaskFocus,
    toggleTaskComplete,
    deleteTask,
    resolveRollover,
    replaceTaskInState,

    startFocus,
    startFiveMinuteFocus,
    pauseTimer,
    resumeTimer,
    stopTimerEarly,
    resolveSleep,
    setTimerPhase,
    saveTimerSettings,
    saveSoundSettings,

    createStudyPlan,
    updateStudyPlan,
    deleteStudyPlan,
    addStudyTopics,
    toggleStudyTopic,
    setStudyTopicDeadline,
    setStudyTopicDates,
    deleteStudyTopic,
    sendTopicToToday,
    addTaskPdfs,
    removeTaskPdf,

    addParkingLotItem,
    updateParkingLotItem,
    setParkingLotReviewed,
    convertParkingLotToTask,
    deleteParkingLotItem,

    savePreferences,
    toggleAutostart,
    addBlockedItem,
    toggleBlockedItem,
    deleteBlockedItem,
    regenerateGuardToken,
    exportAllData,
    deleteAllData,
    refreshReviewStats,
    refreshAll,
  };

  return (
    <WorkspaceContext.Provider value={value}>
      {children}
    </WorkspaceContext.Provider>
  );
}

export function useWorkspace(): WorkspaceContextValue {
  const ctx = useContext(WorkspaceContext);
  if (!ctx) {
    throw new Error("useWorkspace must be used inside WorkspaceProvider");
  }
  return ctx;
}
