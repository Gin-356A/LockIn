import { useCallback, useEffect, useRef, useState } from "react";
import { BookOpen, CheckSquare, Timer } from "lucide-react";
import { QuitReasonModal } from "./components/QuitReasonModal";
import { RolloverModal } from "./components/RolloverModal";
import { SleepRecoveryModal } from "./components/SleepRecoveryModal";
import { TaskFormModal } from "./components/TaskFormModal";
import { TimerSettingsModal } from "./components/TimerSettingsModal";
import { sounds } from "./lib/sound";
import { api, isTauriRuntime } from "./lib/tauri";
import { formatCountdown, phaseLabel } from "./lib/time";
import { parseYouTubeUrl } from "./lib/youtube";
import { FocusScreen } from "./screens/FocusScreen";
import { PdfStudyScreen } from "./screens/PdfStudyScreen";
import { StudyHubScreen } from "./screens/StudyHubScreen";
import { TodayScreen } from "./screens/TodayScreen";
import { YouTubeStudyScreen } from "./screens/YouTubeStudyScreen";
import type {
  CreateTaskInput,
  FocusSession,
  Note,
  PlatformInfo,
  SoundSettings,
  Task,
  TimerPhase,
  TimerSettings,
  TimerSnapshot,
  UpdateTaskInput,
} from "./types/models";

type Screen = "today" | "focus" | "study";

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
  const [platformInfo, setPlatformInfo] = useState<PlatformInfo | null>(null);

  const [taskModalOpen, setTaskModalOpen] = useState(false);
  const [editingTask, setEditingTask] = useState<Task | null>(null);
  const [quitModalOpen, setQuitModalOpen] = useState(false);
  const [settingsModalOpen, setSettingsModalOpen] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [completionBanner, setCompletionBanner] = useState<string | null>(null);

  const activeStudyTaskId = timer.taskId ?? selectedTaskId;
  const activeStudyTask =
    tasks.find((t) => t.id === activeStudyTaskId) ?? null;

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
        platform,
      ] = await Promise.all([
        api.getTodayDate(),
        api.listTasks(),
        api.getRolloverCandidates(),
        api.getTimerState(),
        api.getTimerSettings(),
        api.getSoundSettings(),
        api.listRecentSessions(10),
        api.getPlatformInfo(),
      ]);

      setTodayDate(today);
      setTasks(taskList);
      setRolloverCandidates(rollover);
      setTimer(timerState);
      setSettings(timerSettings);
      setSoundSettings(savedSoundSettings);
      setRecentSessions(sessions);
      setPlatformInfo(platform);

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

  // Load notes for the active study task whenever it changes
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
    }
  }, [screen, activeStudyTaskId, refreshNotes]);

  // Subscribe to Rust timer ticks & completion events
  useEffect(() => {
    if (!inTauri) return;
    let unlistenState: (() => void) | undefined;
    let unlistenCompleted: (() => void) | undefined;

    void api
      .onTimerState((snap) => {
        setTimer(snap);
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
        setCompletionBanner(
          `${phaseLabel(payload.completedPhase)} finished — ready for ${phaseLabel(payload.nextPhase)}.`
        );
        void api.listRecentSessions(10).then(setRecentSessions);
      })
      .then((fn) => {
        unlistenCompleted = fn;
      });

    return () => {
      unlistenState?.();
      unlistenCompleted?.();
    };
  }, [inTauri]);

  // Update window title with live countdown while active
  useEffect(() => {
    if (timer.status === "running" || timer.status === "paused") {
      document.title = `${formatCountdown(timer.remainingSeconds)} · ${phaseLabel(timer.phase)} — LockIn`;
    } else {
      document.title = "LockIn";
    }
  }, [timer.status, timer.remainingSeconds, timer.phase]);

  const handleStartSession = useCallback(async () => {
    const targetTaskId = timer.taskId ?? selectedTaskId;
    if (!targetTaskId) {
      setErrorMessage("Pick a task first before starting a focus session.");
      return;
    }
    setCompletionBanner(null);
    sounds.unlock();
    try {
      const snap = await api.startFocusSession(targetTaskId, timer.phase);
      setTimer(snap);
      sounds.sessionStart(soundSettingsRef.current);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : String(err));
    }
  }, [timer.taskId, timer.phase, selectedTaskId]);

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

  // In-app keyboard shortcuts (always work on both Ubuntu Wayland and Windows)
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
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
        rolloverCandidates.length > 0 ||
        timer.status === "awaiting_sleep_decision"
      ) {
        return;
      }

      if (event.key === "1") {
        setScreen("today");
      } else if (event.key === "2") {
        setScreen("focus");
      } else if (event.key === "3") {
        setScreen("study");
      } else if (
        (event.key === "n" || event.key === "N") &&
        screen === "today"
      ) {
        event.preventDefault();
        setEditingTask(null);
        setTaskModalOpen(true);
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
    rolloverCandidates.length,
    timer.status,
    handleStartSession,
    handlePause,
    handleResume,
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
    setRecentSessions(await api.listRecentSessions(10));
  };

  const handleResolveSleep = async (countTime: boolean) => {
    try {
      const snap = await api.resolveSleep(countTime);
      setTimer(snap);
      setRecentSessions(await api.listRecentSessions(10));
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

  return (
    <div className="flex min-h-screen flex-col bg-zinc-950 text-zinc-100">
      {/* Top minimal navigation */}
      <nav
        aria-label="Primary"
        className="sticky top-0 z-10 border-b border-zinc-900 bg-zinc-950/90 backdrop-blur"
      >
        <div
          className={`mx-auto flex items-center justify-between px-6 py-3 ${
            screen === "study" ? "max-w-7xl" : "max-w-4xl"
          }`}
        >
          <div className="flex items-center gap-2.5">
            <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-emerald-500/30 bg-emerald-500/15">
              <span className="h-2.5 w-2.5 rounded-full bg-emerald-400" />
            </span>
            <span className="text-sm font-semibold tracking-tight text-zinc-100">
              LockIn
            </span>
          </div>

          <div className="flex items-center gap-1 rounded-xl border border-zinc-800/80 bg-zinc-900/70 p-1">
            <button
              type="button"
              onClick={() => setScreen("today")}
              aria-current={screen === "today" ? "page" : undefined}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-medium transition ${
                screen === "today"
                  ? "bg-zinc-800 text-zinc-50"
                  : "text-zinc-400 hover:text-zinc-200"
              }`}
            >
              <CheckSquare className="h-3.5 w-3.5" aria-hidden="true" />
              Today
            </button>
            <button
              type="button"
              onClick={() => setScreen("focus")}
              aria-current={screen === "focus" ? "page" : undefined}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-medium transition ${
                screen === "focus"
                  ? "bg-zinc-800 text-zinc-50"
                  : "text-zinc-400 hover:text-zinc-200"
              }`}
            >
              <Timer className="h-3.5 w-3.5" aria-hidden="true" />
              Focus
              {timer.status === "running" || timer.status === "paused" ? (
                <span className="ml-1 rounded bg-emerald-500/20 px-1.5 py-0.5 font-mono text-[11px] text-emerald-300 tabular-nums">
                  {formatCountdown(timer.remainingSeconds)}
                </span>
              ) : null}
            </button>
            <button
              type="button"
              onClick={() => setScreen("study")}
              aria-current={screen === "study" ? "page" : undefined}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-medium transition ${
                screen === "study"
                  ? "bg-zinc-800 text-zinc-50"
                  : "text-zinc-400 hover:text-zinc-200"
              }`}
            >
              <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
              Study
            </button>
          </div>
        </div>
      </nav>

      {!inTauri ? (
        <div className="border-b border-amber-500/20 bg-amber-500/10 px-6 py-2 text-center text-xs text-amber-200">
          Browser preview detected. Run{" "}
          <code className="rounded bg-zinc-900 px-1.5 py-0.5">
            npm run tauri dev
          </code>{" "}
          to use SQLite storage, PDF reader, and the native sleep-aware timer.
        </div>
      ) : null}

      <main
        className={`mx-auto w-full flex-1 px-6 ${
          screen === "study" ? "max-w-7xl py-4" : "max-w-4xl py-8"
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
        ) : screen === "focus" ? (
          <FocusScreen
            tasks={tasks}
            selectedTaskId={selectedTaskId}
            onSelectTask={setSelectedTaskId}
            timer={timer}
            settings={settings}
            recentSessions={recentSessions}
            completionBanner={completionBanner}
            onDismissBanner={() => setCompletionBanner(null)}
            onStart={() => void handleStartSession()}
            onPause={() => void handlePause()}
            onResume={() => void handleResume()}
            onRequestStopEarly={() => setQuitModalOpen(true)}
            onChangePhase={(phase) => void handleChangePhase(phase)}
            onOpenTimerSettings={() => setSettingsModalOpen(true)}
            onGoToToday={() => setScreen("today")}
            onOpenStudyTask={handleOpenStudyTask}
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
            onAddNote={handleAddPdfNote}
            onUpdateNote={handleUpdateNote}
            onDeleteNote={handleDeleteNote}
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
            onAddNote={handleAddYoutubeNote}
            onUpdateNote={handleUpdateNote}
            onDeleteNote={handleDeleteNote}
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

      {screen !== "study" ? (
        <footer className="border-t border-zinc-900 px-6 py-3 text-center text-xs text-zinc-500">
          Keyboard: <kbd className="text-zinc-400">1</kbd> Today &middot;{" "}
          <kbd className="text-zinc-400">2</kbd> Focus &middot;{" "}
          <kbd className="text-zinc-400">3</kbd> Study &middot;{" "}
          <kbd className="text-zinc-400">N</kbd> New task &middot;{" "}
          <kbd className="text-zinc-400">Space</kbd> Start/Pause
          {platformInfo?.isWayland ? (
            <span className="ml-2 text-zinc-600">· Wayland session</span>
          ) : null}
        </footer>
      ) : null}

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
    </div>
  );
}

export default App;
