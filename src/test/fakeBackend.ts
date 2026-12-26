import type { UnlistenFn } from "@tauri-apps/api/event";
import type { BackendClient } from "../lib/backend";
import { parseYouTubeUrl } from "../lib/youtube";
import type {
  AppPreferences,
  BlockedAppWarningPayload,
  BlockedItem,
  BlockedKind,
  CreateNoteInput,
  CreateStudyPlanInput,
  CreateTaskInput,
  DailyReviewStats,
  FocusSession,
  GuardConnectionInfo,
  Note,
  NudgeEventPayload,
  ParkingLotItem,
  PlatformInfo,
  SendTopicResult,
  ShortcutRegistrationStatus,
  SoundSettings,
  StudyPlanWithTopics,
  StudyRoundLogItem,
  StudyTopic,
  Task,
  TaskPdf,
  TimerCompletedPayload,
  TimerPhase,
  TimerSettings,
  TimerSnapshot,
  UpdateNoteInput,
  UpdateStudyPlanInput,
  UpdateTaskInput,
} from "../types/models";

const MAX_DAILY_FOCUS = 3;

export interface FakeBackendSeed {
  todayDate?: string;
  tasks?: Task[];
  plans?: StudyPlanWithTopics[];
  parkingLot?: ParkingLotItem[];
  notes?: Note[];
  rounds?: StudyRoundLogItem[];
  preferences?: Partial<AppPreferences>;
  timerSettings?: Partial<TimerSettings>;
  soundSettings?: Partial<SoundSettings>;
  rolloverCandidates?: Task[];
  blockedItems?: BlockedItem[];
  platform?: Partial<PlatformInfo>;
}

function defaultTodayIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function buildLast7Days(
  todayIso: string,
  rounds: StudyRoundLogItem[]
): { date: string; focusSeconds: number; completedSessions: number }[] {
  const [ty, tm, td] = todayIso.split("-").map(Number);
  const out = [];
  for (let offset = 6; offset >= 0; offset--) {
    const dt = new Date(ty, tm - 1, td - offset);
    const iso = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}-${String(dt.getDate()).padStart(2, "0")}`;
    const dayRounds = rounds.filter((r) => {
      const rd = new Date(r.startedAt);
      const rIso = `${rd.getFullYear()}-${String(rd.getMonth() + 1).padStart(2, "0")}-${String(rd.getDate()).padStart(2, "0")}`;
      return rIso === iso;
    });
    out.push({
      date: iso,
      focusSeconds: dayRounds.reduce((acc, r) => acc + r.actualSeconds, 0),
      completedSessions: dayRounds.filter((r) => r.status === "completed").length,
    });
  }
  return out;
}

export class FakeBackend implements BackendClient {
  readonly isDesktopRuntime = false;

  private seq = 1;
  private todayDate: string;
  private tasks: Task[];
  private plans: StudyPlanWithTopics[];
  private parkingLot: ParkingLotItem[];
  private notes: Note[];
  private rounds: StudyRoundLogItem[];
  private sessions: FocusSession[] = [];
  private blockedItems: BlockedItem[];
  private preferences: AppPreferences;
  private timerSettings: TimerSettings;
  private soundSettings: SoundSettings;
  private autostart = false;
  private fullscreen = false;
  private pairingToken = "fake-token-1234";
  private platform: PlatformInfo;
  private rolloverIds: Set<string>;
  private timer: TimerSnapshot;
  private timerIntervalId: ReturnType<typeof setInterval> | null = null;

  private timerListeners = new Set<(snap: TimerSnapshot) => void>();
  private completedListeners = new Set<(payload: TimerCompletedPayload) => void>();
  private nudgeListeners = new Set<(payload: NudgeEventPayload) => void>();
  private guardListeners = new Set<(payload: BlockedAppWarningPayload) => void>();
  private trayListeners = new Set<() => void>();

  // Test fault injection
  public failNextCall = new Map<string, string>();
  public pickedPdfPath: string | null = null;
  public pickedPdfPaths: string[] = [];
  public autoTickInBrowser = false;

  constructor(seed: FakeBackendSeed = {}) {
    this.todayDate = seed.todayDate ?? defaultTodayIso();
    this.tasks = (seed.tasks ?? []).map((t) => ({ ...t }));
    this.plans = (seed.plans ?? []).map((p) => ({
      ...p,
      topics: p.topics.map((tp) => ({ ...tp })),
    }));
    this.parkingLot = (seed.parkingLot ?? []).map((i) => ({ ...i }));
    this.notes = (seed.notes ?? []).map((n) => ({ ...n }));
    this.rounds = (seed.rounds ?? []).map((r) => ({ ...r }));
    this.blockedItems = (seed.blockedItems ?? []).map((b) => ({ ...b }));
    this.rolloverIds = new Set((seed.rolloverCandidates ?? []).map((t) => t.id));
    for (const rc of seed.rolloverCandidates ?? []) {
      if (!this.tasks.some((t) => t.id === rc.id)) {
        this.tasks.push({ ...rc });
      }
    }

    this.preferences = {
      theme: "dark",
      parkingLotShortcut: "Ctrl+Shift+P",
      autoCheckUpdates: false,
      ...seed.preferences,
    };
    this.timerSettings = {
      workMinutes: 25,
      shortBreakMinutes: 5,
      longBreakMinutes: 15,
      roundsBeforeLongBreak: 4,
      ...seed.timerSettings,
    };
    this.soundSettings = {
      enabled: true,
      tone: "bell",
      volume: 70,
      ...seed.soundSettings,
    };
    this.platform = {
      os: "linux",
      displayServer: "wayland",
      isWayland: true,
      ...seed.platform,
    };

    const plannedSeconds = this.timerSettings.workMinutes * 60;
    this.timer = {
      status: "idle",
      phase: "work",
      mode: "pomodoro",
      taskId: null,
      sessionId: null,
      roundNumber: 1,
      roundsBeforeLongBreak: this.timerSettings.roundsBeforeLongBreak,
      plannedSeconds,
      elapsedSeconds: 0,
      remainingSeconds: plannedSeconds,
      pendingSleepSeconds: 0,
    };
  }

  private nextId(prefix: string): string {
    this.seq += 1;
    return `${prefix}-${this.seq}`;
  }

  private checkFailure(method: string): void {
    const err = this.failNextCall.get(method);
    if (err) {
      this.failNextCall.delete(method);
      throw new Error(err);
    }
  }

  private durationForPhase(phase: TimerPhase): number {
    if (phase === "work") return this.timerSettings.workMinutes * 60;
    if (phase === "short_break") return this.timerSettings.shortBreakMinutes * 60;
    return this.timerSettings.longBreakMinutes * 60;
  }

  private emitTimer(): void {
    const copy = { ...this.timer };
    this.timerListeners.forEach((fn) => fn(copy));
  }

  private startAutoTick(): void {
    if (!this.autoTickInBrowser) return;
    this.stopAutoTick();
    this.timerIntervalId = setInterval(() => {
      if (this.timer.status === "running") {
        this.advanceTimer(1);
      }
    }, 1000);
  }

  private stopAutoTick(): void {
    if (this.timerIntervalId !== null) {
      clearInterval(this.timerIntervalId);
      this.timerIntervalId = null;
    }
  }

  /** Test helper: advance running timer by `seconds`. */
  public advanceTimer(seconds: number): void {
    if (this.timer.status !== "running") return;
    this.timer.elapsedSeconds = Math.min(
      this.timer.plannedSeconds,
      this.timer.elapsedSeconds + seconds
    );
    this.timer.remainingSeconds = Math.max(
      0,
      this.timer.plannedSeconds - this.timer.elapsedSeconds
    );
    if (this.timer.remainingSeconds === 0) {
      this.completeActivePhase();
    } else {
      this.emitTimer();
    }
  }

  /** Test helper: simulate system sleep jump while running. */
  public triggerSleep(sleepSeconds: number): void {
    if (this.timer.status !== "running") return;
    this.stopAutoTick();
    this.timer.status = "awaiting_sleep_decision";
    this.timer.pendingSleepSeconds = sleepSeconds;
    this.emitTimer();
  }

  /** Test helper: emit nudge event. */
  public emitNudge(payload: NudgeEventPayload): void {
    this.nudgeListeners.forEach((fn) => fn(payload));
  }

  /** Test helper: emit tray parking lot event. */
  public emitTrayOpenParkingLot(): void {
    this.trayListeners.forEach((fn) => fn());
  }

  /** Test helper: dispose interval if running. */
  public dispose(): void {
    this.stopAutoTick();
  }

  private completeActivePhase(): void {
    this.stopAutoTick();
    const completedPhase = this.timer.phase;
    const completedMode = this.timer.mode;
    const taskId = this.timer.taskId ?? "";
    const sessionId = this.timer.sessionId ?? "";
    const actualSeconds = this.timer.plannedSeconds;
    const roundNumber = this.timer.roundNumber;

    if (completedPhase === "work") {
      const taskTitle =
        this.tasks.find((t) => t.id === taskId)?.title ?? "Deleted task";
      this.rounds.unshift({
        id: sessionId || this.nextId("round"),
        taskId,
        taskTitle,
        mode: completedMode,
        roundNumber,
        plannedSeconds: this.timer.plannedSeconds,
        actualSeconds,
        startedAt: Date.now() - actualSeconds * 1000,
        endedAt: Date.now(),
        status: "completed",
        quitReason: null,
      });
    }

    const fullWorkSecs = this.durationForPhase("work");
    const remainingFullWorkSeconds =
      completedMode === "five_min" && completedPhase === "work"
        ? Math.max(0, fullWorkSecs - actualSeconds)
        : 0;

    let nextPhase: TimerPhase;
    if (completedPhase === "work" && completedMode === "five_min") {
      nextPhase = "work";
    } else if (completedPhase === "work") {
      nextPhase =
        this.timer.roundNumber >= this.timerSettings.roundsBeforeLongBreak
          ? "long_break"
          : "short_break";
    } else if (completedPhase === "short_break") {
      this.timer.roundNumber += 1;
      nextPhase = "work";
    } else {
      this.timer.roundNumber = 1;
      nextPhase = "work";
    }

    const nextPlanned = this.durationForPhase(nextPhase);
    this.timer = {
      status: "idle",
      phase: nextPhase,
      mode: "pomodoro",
      taskId: null,
      sessionId: null,
      roundNumber: this.timer.roundNumber,
      roundsBeforeLongBreak: this.timerSettings.roundsBeforeLongBreak,
      plannedSeconds: nextPlanned,
      elapsedSeconds: 0,
      remainingSeconds: nextPlanned,
      pendingSleepSeconds: 0,
    };

    const payload: TimerCompletedPayload = {
      sessionId,
      taskId,
      mode: completedMode,
      completedPhase,
      nextPhase,
      actualSeconds,
      remainingFullWorkSeconds,
    };
    this.completedListeners.forEach((fn) => fn(payload));
    this.emitTimer();
  }

  async getPlatformInfo(): Promise<PlatformInfo> {
    return { ...this.platform };
  }

  async getTodayDate(): Promise<string> {
    return this.todayDate;
  }

  async listTasks(): Promise<Task[]> {
    return this.tasks.map((t) => ({ ...t }));
  }

  async createTask(input: CreateTaskInput): Promise<Task> {
    this.checkFailure("createTask");
    const title = input.title.trim();
    const firstStep = input.firstStep.trim();
    if (!title) throw new Error("Task title is required.");
    if (!firstStep) throw new Error("First tiny step is required.");

    if (input.focusToday) {
      const todayCount = this.tasks.filter(
        (t) => t.status === "todo" && t.focusDate === this.todayDate
      ).length;
      if (todayCount >= MAX_DAILY_FOCUS) {
        throw new Error(
          `You already have ${MAX_DAILY_FOCUS} focus tasks for today. Remove one before adding another.`
        );
      }
    }

    const now = Date.now();
    let youtubeId: string | null = null;
    let youtubeIsPlaylist = false;
    let youtubeLastSeconds = 0;
    if (input.resourceType === "youtube" && input.youtubeUrl) {
      const parsed = parseYouTubeUrl(input.youtubeUrl);
      if (parsed) {
        youtubeId = parsed.canonicalId;
        youtubeIsPlaylist = parsed.isPlaylist;
        youtubeLastSeconds = parsed.startSeconds ?? 0;
      }
    }

    const taskId = this.nextId("task");
    const rawPdfPaths =
      input.resourceType === "pdf"
        ? Array.from(
            new Set(
              (input.pdfPaths ?? (input.pdfPath ? [input.pdfPath] : []))
                .map((p) => p.trim())
                .filter(Boolean)
            )
          )
        : [];
    const pdfs: TaskPdf[] = rawPdfPaths.map((path, index) => ({
      id: this.nextId("pdf"),
      taskId,
      path,
      lastPage: 1,
      pageGoal: null,
      position: index,
      createdAt: now,
    }));

    const task: Task = {
      id: taskId,
      title,
      firstStep,
      status: "todo",
      focusDate: input.focusToday ? this.todayDate : null,
      deadline: input.deadline ?? null,
      rolloverOfferedOn: input.focusToday ? this.todayDate : null,
      resourceType: input.resourceType ?? "none",
      pdfPath: pdfs[0]?.path ?? null,
      pdfLastPage: 1,
      pdfPageGoal: null,
      pdfs,
      youtubeUrl:
        input.resourceType === "youtube" ? (input.youtubeUrl ?? null) : null,
      youtubeId,
      youtubeIsPlaylist,
      youtubeLastSeconds,
      youtubeSpeed: 1,
      createdAt: now,
      updatedAt: now,
      completedAt: null,
    };
    this.tasks.unshift(task);
    return { ...task, pdfs: task.pdfs.map((p) => ({ ...p })) };
  }

  private syncPrimaryPdf(task: Task): void {
    if (task.pdfs.length > 0) {
      task.resourceType = "pdf";
      task.pdfPath = task.pdfs[0].path;
      task.pdfLastPage = task.pdfs[0].lastPage;
      task.pdfPageGoal = task.pdfs[0].pageGoal;
    } else {
      if (task.resourceType === "pdf") {
        task.resourceType = "none";
      }
      task.pdfPath = null;
      task.pdfLastPage = 1;
      task.pdfPageGoal = null;
    }
  }

  async updateTask(input: UpdateTaskInput): Promise<Task> {
    this.checkFailure("updateTask");
    const existing = this.tasks.find((t) => t.id === input.id);
    if (!existing) throw new Error(`Task ${input.id} not found`);
    const title = input.title.trim();
    const firstStep = input.firstStep.trim();
    if (!title) throw new Error("Task title is required.");
    if (!firstStep) throw new Error("First tiny step is required.");

    existing.title = title;
    existing.firstStep = firstStep;
    if (input.deadline !== undefined) {
      existing.deadline = input.deadline;
    }
    if (input.resourceType !== undefined) {
      existing.resourceType = input.resourceType;
      if (input.resourceType === "pdf") {
        const desired =
          input.pdfPaths != null
            ? Array.from(
                new Set(input.pdfPaths.map((p) => p.trim()).filter(Boolean))
              )
            : existing.pdfs.length === 0 && input.pdfPath
              ? [input.pdfPath.trim()]
              : null;
        if (desired) {
          const now = Date.now();
          existing.pdfs = desired.map((path, idx) => {
            const kept = existing.pdfs.find((p) => p.path === path);
            if (kept) return { ...kept, position: idx };
            return {
              id: this.nextId("pdf"),
              taskId: existing.id,
              path,
              lastPage: 1,
              pageGoal: null,
              position: idx,
              createdAt: now,
            };
          });
          this.syncPrimaryPdf(existing);
        }
        existing.youtubeUrl = null;
        existing.youtubeId = null;
      } else if (input.resourceType === "youtube") {
        existing.youtubeUrl = input.youtubeUrl ?? existing.youtubeUrl;
        if (existing.youtubeUrl) {
          const parsed = parseYouTubeUrl(existing.youtubeUrl);
          if (parsed) {
            existing.youtubeId = parsed.canonicalId;
            existing.youtubeIsPlaylist = parsed.isPlaylist;
          }
        }
        existing.pdfPath = null;
        existing.pdfs = [];
      } else {
        existing.pdfPath = null;
        existing.pdfs = [];
        existing.youtubeUrl = null;
        existing.youtubeId = null;
      }
    }
    existing.updatedAt = Date.now();
    return { ...existing, pdfs: existing.pdfs.map((p) => ({ ...p })) };
  }

  async setTaskFocus(id: string, pickForToday: boolean): Promise<Task> {
    this.checkFailure("setTaskFocus");
    const task = this.tasks.find((t) => t.id === id);
    if (!task) throw new Error(`Task ${id} not found`);
    if (pickForToday) {
      if (task.focusDate !== this.todayDate) {
        const count = this.tasks.filter(
          (t) => t.status === "todo" && t.focusDate === this.todayDate
        ).length;
        if (count >= MAX_DAILY_FOCUS) {
          throw new Error(
            `You already have ${MAX_DAILY_FOCUS} focus tasks for today. Remove one before adding another.`
          );
        }
      }
      task.focusDate = this.todayDate;
      task.rolloverOfferedOn = this.todayDate;
    } else {
      task.focusDate = null;
    }
    task.updatedAt = Date.now();
    return { ...task };
  }

  async toggleTaskComplete(id: string): Promise<Task> {
    this.checkFailure("toggleTaskComplete");
    const task = this.tasks.find((t) => t.id === id);
    if (!task) throw new Error(`Task ${id} not found`);
    if (task.status === "done") {
      task.status = "todo";
      task.completedAt = null;
    } else {
      task.status = "done";
      task.completedAt = Date.now();
    }
    task.updatedAt = Date.now();
    return { ...task };
  }

  async deleteTask(id: string): Promise<void> {
    this.checkFailure("deleteTask");
    const idx = this.tasks.findIndex((t) => t.id === id);
    if (idx === -1) throw new Error(`Task ${id} not found`);
    this.tasks.splice(idx, 1);
    this.notes = this.notes.filter((n) => n.taskId !== id);
    if (this.timer.taskId === id) {
      this.stopAutoTick();
      const planned = this.durationForPhase(this.timer.phase);
      this.timer = {
        ...this.timer,
        status: "idle",
        taskId: null,
        sessionId: null,
        plannedSeconds: planned,
        elapsedSeconds: 0,
        remainingSeconds: planned,
        pendingSleepSeconds: 0,
      };
      this.emitTimer();
    }
  }

  async getRolloverCandidates(): Promise<Task[]> {
    return this.tasks
      .filter((t) => this.rolloverIds.has(t.id) && t.status === "todo")
      .map((t) => ({ ...t }));
  }

  async resolveRollover(
    acceptedIds: string[],
    dismissedIds: string[]
  ): Promise<Task[]> {
    for (const id of acceptedIds) {
      this.rolloverIds.delete(id);
      const t = this.tasks.find((item) => item.id === id);
      if (t) {
        t.focusDate = this.todayDate;
        t.rolloverOfferedOn = this.todayDate;
      }
    }
    for (const id of dismissedIds) {
      this.rolloverIds.delete(id);
      const t = this.tasks.find((item) => item.id === id);
      if (t) {
        t.focusDate = null;
        t.rolloverOfferedOn = this.todayDate;
      }
    }
    return this.listTasks();
  }

  async getTimerSettings(): Promise<TimerSettings> {
    return { ...this.timerSettings };
  }

  async saveTimerSettings(settings: TimerSettings): Promise<TimerSettings> {
    this.checkFailure("saveTimerSettings");
    this.timerSettings = { ...settings };
    this.timer.roundsBeforeLongBreak = settings.roundsBeforeLongBreak;
    if (this.timer.status === "idle") {
      const planned = this.durationForPhase(this.timer.phase);
      this.timer.plannedSeconds = planned;
      this.timer.remainingSeconds = planned;
    }
    this.emitTimer();
    return { ...this.timerSettings };
  }

  async getSoundSettings(): Promise<SoundSettings> {
    return { ...this.soundSettings };
  }

  async saveSoundSettings(settings: SoundSettings): Promise<SoundSettings> {
    this.soundSettings = { ...settings };
    return { ...this.soundSettings };
  }

  async getTimerState(): Promise<TimerSnapshot> {
    return { ...this.timer };
  }

  async startFocusSession(
    taskId: string,
    phase?: TimerPhase,
    mode?: string,
    customSeconds?: number
  ): Promise<TimerSnapshot> {
    this.checkFailure("startFocusSession");
    const task = this.tasks.find((t) => t.id === taskId);
    if (!task) throw new Error(`Task ${taskId} not found`);
    if (this.timer.status !== "idle") {
      throw new Error("A focus session is already active. Pause or stop it first.");
    }
    const chosenPhase = phase ?? this.timer.phase;
    const chosenMode = mode ?? "pomodoro";
    const planned = customSeconds ?? this.durationForPhase(chosenPhase);
    const sessionId = this.nextId("sess");

    this.timer = {
      status: "running",
      phase: chosenPhase,
      mode: chosenMode,
      taskId,
      sessionId,
      roundNumber: this.timer.roundNumber,
      roundsBeforeLongBreak: this.timerSettings.roundsBeforeLongBreak,
      plannedSeconds: planned,
      elapsedSeconds: 0,
      remainingSeconds: planned,
      pendingSleepSeconds: 0,
    };
    this.emitTimer();
    this.startAutoTick();
    return { ...this.timer };
  }

  async pauseTimer(): Promise<TimerSnapshot> {
    this.checkFailure("pauseTimer");
    if (this.timer.status !== "running") throw new Error("Timer is not running.");
    this.stopAutoTick();
    this.timer.status = "paused";
    this.emitTimer();
    return { ...this.timer };
  }

  async resumeTimer(): Promise<TimerSnapshot> {
    this.checkFailure("resumeTimer");
    if (this.timer.status !== "paused") throw new Error("Timer is not paused.");
    this.timer.status = "running";
    this.emitTimer();
    this.startAutoTick();
    return { ...this.timer };
  }

  async stopTimerEarly(reason: string): Promise<TimerSnapshot> {
    this.checkFailure("stopTimerEarly");
    const trimmed = reason.trim();
    if (!trimmed) {
      throw new Error("Please select or enter a brief reason for stopping early.");
    }
    if (this.timer.status === "idle") {
      throw new Error("No active session to stop.");
    }
    this.stopAutoTick();

    if (this.timer.phase === "work") {
      const taskId = this.timer.taskId ?? "";
      const taskTitle =
        this.tasks.find((t) => t.id === taskId)?.title ?? "Deleted task";
      this.rounds.unshift({
        id: this.timer.sessionId ?? this.nextId("round"),
        taskId,
        taskTitle,
        mode: this.timer.mode,
        roundNumber: this.timer.roundNumber,
        plannedSeconds: this.timer.plannedSeconds,
        actualSeconds: this.timer.elapsedSeconds,
        startedAt: Date.now() - this.timer.elapsedSeconds * 1000,
        endedAt: Date.now(),
        status: "quit_early",
        quitReason: trimmed,
      });
    }

    const planned = this.durationForPhase(this.timer.phase);
    this.timer = {
      status: "idle",
      phase: this.timer.phase,
      mode: "pomodoro",
      taskId: null,
      sessionId: null,
      roundNumber: this.timer.roundNumber,
      roundsBeforeLongBreak: this.timerSettings.roundsBeforeLongBreak,
      plannedSeconds: planned,
      elapsedSeconds: 0,
      remainingSeconds: planned,
      pendingSleepSeconds: 0,
    };
    this.emitTimer();
    return { ...this.timer };
  }

  async resolveSleep(countTime: boolean): Promise<TimerSnapshot> {
    this.checkFailure("resolveSleep");
    if (this.timer.status !== "awaiting_sleep_decision") {
      throw new Error("No pending sleep decision.");
    }
    const sleepSecs = this.timer.pendingSleepSeconds;
    this.timer.pendingSleepSeconds = 0;
    if (countTime) {
      this.timer.elapsedSeconds = Math.min(
        this.timer.plannedSeconds,
        this.timer.elapsedSeconds + sleepSecs
      );
      this.timer.remainingSeconds = Math.max(
        0,
        this.timer.plannedSeconds - this.timer.elapsedSeconds
      );
      if (this.timer.remainingSeconds === 0) {
        this.completeActivePhase();
        return { ...this.timer };
      }
    }
    this.timer.status = "running";
    this.emitTimer();
    this.startAutoTick();
    return { ...this.timer };
  }

  async setTimerPhase(phase: TimerPhase): Promise<TimerSnapshot> {
    this.checkFailure("setTimerPhase");
    if (this.timer.status !== "idle") {
      throw new Error("Stop the current session before switching phase.");
    }
    const planned = this.durationForPhase(phase);
    this.timer = {
      ...this.timer,
      phase,
      plannedSeconds: planned,
      elapsedSeconds: 0,
      remainingSeconds: planned,
    };
    this.emitTimer();
    return { ...this.timer };
  }

  async listRecentSessions(limit = 20): Promise<FocusSession[]> {
    return this.sessions.slice(0, limit);
  }

  async getMediaServerUrl(): Promise<string> {
    return "http://127.0.0.1:0";
  }

  async readPdfFile(path: string): Promise<ArrayBuffer> {
    this.checkFailure("readPdfFile");
    throw new Error(`MISSING:No local PDF reader in browser test mode for '${path}'.`);
  }

  async attachPdfToTask(taskId: string, pdfPath: string): Promise<Task> {
    return this.addTaskPdfs(taskId, [pdfPath]);
  }

  async addTaskPdfs(taskId: string, pdfPaths: string[]): Promise<Task> {
    const task = this.tasks.find((t) => t.id === taskId);
    if (!task) throw new Error(`Task ${taskId} not found`);
    const cleaned = Array.from(
      new Set(pdfPaths.map((p) => p.trim()).filter(Boolean))
    );
    if (cleaned.length === 0) throw new Error("Select at least one PDF file.");
    const now = Date.now();
    for (const path of cleaned) {
      if (task.pdfs.some((p) => p.path === path)) continue;
      task.pdfs.push({
        id: this.nextId("pdf"),
        taskId,
        path,
        lastPage: 1,
        pageGoal: null,
        position: task.pdfs.length,
        createdAt: now,
      });
    }
    task.youtubeUrl = null;
    task.youtubeId = null;
    this.syncPrimaryPdf(task);
    task.updatedAt = now;
    return { ...task, pdfs: task.pdfs.map((p) => ({ ...p })) };
  }

  async removeTaskPdf(taskId: string, pdfId: string): Promise<Task> {
    const task = this.tasks.find((t) => t.id === taskId);
    if (!task) throw new Error(`Task ${taskId} not found`);
    task.pdfs = task.pdfs.filter((p) => p.id !== pdfId);
    this.syncPrimaryPdf(task);
    task.updatedAt = Date.now();
    return { ...task, pdfs: task.pdfs.map((p) => ({ ...p })) };
  }

  async updateTaskPdfProgress(
    taskId: string,
    pdfId: string,
    lastPage: number,
    pageGoal: number | null
  ): Promise<Task> {
    const task = this.tasks.find((t) => t.id === taskId);
    if (!task) throw new Error(`Task ${taskId} not found`);
    const pdf = task.pdfs.find((p) => p.id === pdfId);
    if (!pdf) throw new Error(`PDF ${pdfId} not found`);
    pdf.lastPage = lastPage;
    pdf.pageGoal = pageGoal;
    this.syncPrimaryPdf(task);
    task.updatedAt = Date.now();
    return { ...task, pdfs: task.pdfs.map((p) => ({ ...p })) };
  }

  async updatePdfProgress(
    taskId: string,
    lastPage: number,
    pageGoal: number | null
  ): Promise<Task> {
    const task = this.tasks.find((t) => t.id === taskId);
    if (!task) throw new Error(`Task ${taskId} not found`);
    if (task.pdfs[0]) {
      task.pdfs[0].lastPage = lastPage;
      task.pdfs[0].pageGoal = pageGoal;
    }
    task.pdfLastPage = lastPage;
    task.pdfPageGoal = pageGoal;
    task.updatedAt = Date.now();
    return { ...task, pdfs: task.pdfs.map((p) => ({ ...p })) };
  }

  async attachYoutubeToTask(
    taskId: string,
    youtubeUrl: string,
    youtubeId: string,
    isPlaylist: boolean,
    startSeconds?: number | null
  ): Promise<Task> {
    const task = this.tasks.find((t) => t.id === taskId);
    if (!task) throw new Error(`Task ${taskId} not found`);
    task.resourceType = "youtube";
    task.youtubeUrl = youtubeUrl;
    task.youtubeId = youtubeId;
    task.youtubeIsPlaylist = isPlaylist;
    task.youtubeLastSeconds = startSeconds ?? 0;
    task.pdfPath = null;
    task.updatedAt = Date.now();
    return { ...task };
  }

  async updateYoutubeProgress(
    taskId: string,
    lastSeconds: number,
    speed: number
  ): Promise<Task> {
    const task = this.tasks.find((t) => t.id === taskId);
    if (!task) throw new Error(`Task ${taskId} not found`);
    task.youtubeLastSeconds = lastSeconds;
    task.youtubeSpeed = speed;
    task.updatedAt = Date.now();
    return { ...task };
  }

  async clearTaskResource(taskId: string): Promise<Task> {
    const task = this.tasks.find((t) => t.id === taskId);
    if (!task) throw new Error(`Task ${taskId} not found`);
    task.resourceType = "none";
    task.pdfPath = null;
    task.pdfs = [];
    task.youtubeUrl = null;
    task.youtubeId = null;
    task.updatedAt = Date.now();
    return { ...task, pdfs: [] };
  }

  async pickPdfFile(): Promise<string | null> {
    return this.pickedPdfPath;
  }

  async pickPdfFiles(): Promise<string[]> {
    if (this.pickedPdfPaths.length > 0) return [...this.pickedPdfPaths];
    return this.pickedPdfPath ? [this.pickedPdfPath] : [];
  }

  async openExternalUrl(_url: string): Promise<void> {}

  async listNotesForTask(taskId: string): Promise<Note[]> {
    return this.notes
      .filter((n) => n.taskId === taskId)
      .map((n) => ({ ...n }));
  }

  async createNote(input: CreateNoteInput): Promise<Note> {
    const now = Date.now();
    const note: Note = {
      id: this.nextId("note"),
      taskId: input.taskId,
      sessionId: input.sessionId ?? null,
      pdfId: input.pdfId ?? null,
      sourceType: input.sourceType,
      pageNumber: input.pageNumber ?? null,
      videoTimestampSeconds: input.videoTimestampSeconds ?? null,
      content: input.content.trim(),
      createdAt: now,
      updatedAt: now,
    };
    this.notes.unshift(note);
    return { ...note };
  }

  async updateNote(input: UpdateNoteInput): Promise<Note> {
    const existing = this.notes.find((n) => n.id === input.id);
    if (!existing) throw new Error("Note not found");
    existing.content = input.content.trim();
    existing.updatedAt = Date.now();
    return { ...existing };
  }

  async deleteNote(id: string): Promise<void> {
    this.notes = this.notes.filter((n) => n.id !== id);
  }

  async armStartNudge(_taskId: string): Promise<void> {}

  async listParkingLotItems(): Promise<ParkingLotItem[]> {
    return this.parkingLot.map((i) => ({ ...i }));
  }

  async addParkingLotItem(
    content: string,
    sessionId?: string | null
  ): Promise<ParkingLotItem> {
    const trimmed = content.trim();
    if (!trimmed) throw new Error("Thought cannot be empty.");
    const item: ParkingLotItem = {
      id: this.nextId("park"),
      sessionId: sessionId ?? null,
      content: trimmed,
      reviewed: false,
      convertedTaskId: null,
      createdAt: Date.now(),
    };
    this.parkingLot.unshift(item);
    return { ...item };
  }

  async updateParkingLotItem(
    id: string,
    content: string
  ): Promise<ParkingLotItem> {
    const item = this.parkingLot.find((p) => p.id === id);
    if (!item) throw new Error("Item not found");
    item.content = content.trim();
    return { ...item };
  }

  async setParkingLotReviewed(
    id: string,
    reviewed: boolean
  ): Promise<ParkingLotItem> {
    const item = this.parkingLot.find((p) => p.id === id);
    if (!item) throw new Error("Item not found");
    item.reviewed = reviewed;
    return { ...item };
  }

  async convertParkingLotToTask(
    itemId: string,
    firstStep: string
  ): Promise<Task> {
    const item = this.parkingLot.find((p) => p.id === itemId);
    if (!item) throw new Error("Item not found");
    const task = await this.createTask({
      title: item.content,
      firstStep,
      focusToday: false,
    });
    item.reviewed = true;
    item.convertedTaskId = task.id;
    return task;
  }

  async deleteParkingLotItem(id: string): Promise<void> {
    this.parkingLot = this.parkingLot.filter((p) => p.id !== id);
  }

  async getDailyReviewStats(): Promise<DailyReviewStats> {
    const totalLifetimeFocusSeconds = this.rounds.reduce(
      (acc, r) => acc + r.actualSeconds,
      0
    );
    const todayRounds = this.rounds.filter((r) => {
      const rd = new Date(r.startedAt);
      const rIso = `${rd.getFullYear()}-${String(rd.getMonth() + 1).padStart(2, "0")}-${String(rd.getDate()).padStart(2, "0")}`;
      return rIso === this.todayDate;
    });
    const quitMap = new Map<string, number>();
    for (const r of todayRounds) {
      if (r.status === "quit_early" && r.quitReason) {
        quitMap.set(r.quitReason, (quitMap.get(r.quitReason) ?? 0) + 1);
      }
    }
    const todayTasksDone = this.tasks.filter((t) => t.status === "done").length;

    return {
      todayDate: this.todayDate,
      totalLifetimeFocusSeconds,
      todayFocusSeconds: todayRounds.reduce((a, r) => a + r.actualSeconds, 0),
      todayCompletedSessions: todayRounds.filter((r) => r.status === "completed")
        .length,
      todayTasksDone,
      todayEarlyQuits: todayRounds.filter((r) => r.status === "quit_early")
        .length,
      todayQuitReasons: Array.from(quitMap.entries()).map(([reason, count]) => ({
        reason,
        count,
      })),
      last7Days: buildLast7Days(this.todayDate, this.rounds),
      recentRounds: this.rounds.slice(0, 40).map((r) => ({ ...r })),
    };
  }

  async listBlockedItems(): Promise<BlockedItem[]> {
    return this.blockedItems.map((b) => ({ ...b }));
  }

  async addBlockedItem(kind: BlockedKind, value: string): Promise<BlockedItem> {
    const item: BlockedItem = {
      id: this.nextId("blk"),
      kind,
      value: value.trim().toLowerCase(),
      enabled: true,
      createdAt: Date.now(),
    };
    this.blockedItems.push(item);
    return { ...item };
  }

  async toggleBlockedItem(id: string, enabled: boolean): Promise<BlockedItem> {
    const item = this.blockedItems.find((b) => b.id === id);
    if (!item) throw new Error("Blocked item not found");
    item.enabled = enabled;
    return { ...item };
  }

  async deleteBlockedItem(id: string): Promise<void> {
    this.blockedItems = this.blockedItems.filter((b) => b.id !== id);
  }

  async snoozeBlockedApp(_appName: string): Promise<void> {}

  async getGuardConnectionInfo(): Promise<GuardConnectionInfo> {
    return {
      endpointUrl: "http://127.0.0.1:47291/status",
      pairingToken: this.pairingToken,
    };
  }

  async regenerateGuardToken(): Promise<GuardConnectionInfo> {
    this.pairingToken = `fake-token-${Math.floor(Math.random() * 100000)}`;
    return this.getGuardConnectionInfo();
  }

  async getAppPreferences(): Promise<AppPreferences> {
    return { ...this.preferences };
  }

  async saveAppPreferences(prefs: AppPreferences): Promise<AppPreferences> {
    this.preferences = { ...prefs };
    return { ...this.preferences };
  }

  async getShortcutStatus(): Promise<ShortcutRegistrationStatus> {
    return {
      registered: !this.platform.isWayland,
      shortcut: this.preferences.parkingLotShortcut,
      isWayland: this.platform.isWayland,
      message: this.platform.isWayland
        ? "Wayland blocks global shortcuts. Use Ctrl+Shift+P inside LockIn."
        : `Global shortcut '${this.preferences.parkingLotShortcut}' is active.`,
    };
  }

  async getAutostartEnabled(): Promise<boolean> {
    return this.autostart;
  }

  async setAutostartEnabled(enabled: boolean): Promise<boolean> {
    this.autostart = enabled;
    return this.autostart;
  }

  async pickExportPath(): Promise<string | null> {
    return "/tmp/lockin-backup.json";
  }

  async exportAllDataToFile(path: string): Promise<string> {
    return path;
  }

  async deleteAllData(): Promise<void> {
    this.tasks = [];
    this.plans = [];
    this.parkingLot = [];
    this.notes = [];
    this.rounds = [];
    this.blockedItems = [];
    const planned = this.durationForPhase("work");
    this.timer = {
      status: "idle",
      phase: "work",
      mode: "pomodoro",
      taskId: null,
      sessionId: null,
      roundNumber: 1,
      roundsBeforeLongBreak: this.timerSettings.roundsBeforeLongBreak,
      plannedSeconds: planned,
      elapsedSeconds: 0,
      remainingSeconds: planned,
      pendingSleepSeconds: 0,
    };
    this.emitTimer();
  }

  async listStudyPlans(): Promise<StudyPlanWithTopics[]> {
    return this.plans.map((p) => ({
      ...p,
      topics: p.topics.map((tp) => ({ ...tp })),
    }));
  }

  async createStudyPlan(
    input: CreateStudyPlanInput
  ): Promise<StudyPlanWithTopics> {
    const title = input.title.trim();
    if (!title) throw new Error("Plan title is required.");
    const startDate = input.startDate ?? null;
    const deadline = input.deadline ?? null;
    if (startDate && deadline && startDate > deadline) {
      throw new Error("Start date cannot be after the deadline.");
    }
    const now = Date.now();
    const planId = this.nextId("plan");
    const topics: StudyTopic[] = (input.initialTopics ?? [])
      .map((t) => t.trim())
      .filter(Boolean)
      .map((t, index) => ({
        id: this.nextId("topic"),
        planId,
        title: t,
        startDate: null,
        deadline: null,
        position: index,
        completed: false,
        completedAt: null,
        linkedTaskId: null,
        createdAt: now,
      }));
    const plan: StudyPlanWithTopics = {
      id: planId,
      title,
      startDate,
      deadline,
      notes: input.notes ?? null,
      createdAt: now,
      updatedAt: now,
      topics,
    };
    this.plans.unshift(plan);
    return { ...plan, topics: plan.topics.map((tp) => ({ ...tp })) };
  }

  async updateStudyPlan(
    input: UpdateStudyPlanInput
  ): Promise<StudyPlanWithTopics> {
    const plan = this.plans.find((p) => p.id === input.id);
    if (!plan) throw new Error("Plan not found");
    const startDate = input.startDate ?? null;
    const deadline = input.deadline ?? null;
    if (startDate && deadline && startDate > deadline) {
      throw new Error("Start date cannot be after the deadline.");
    }
    plan.title = input.title.trim();
    plan.startDate = startDate;
    plan.deadline = deadline;
    plan.notes = input.notes ?? null;
    plan.updatedAt = Date.now();
    return { ...plan, topics: plan.topics.map((tp) => ({ ...tp })) };
  }

  async deleteStudyPlan(planId: string): Promise<void> {
    this.plans = this.plans.filter((p) => p.id !== planId);
  }

  async addStudyTopics(
    planId: string,
    titles: string[]
  ): Promise<StudyPlanWithTopics> {
    const plan = this.plans.find((p) => p.id === planId);
    if (!plan) throw new Error("Plan not found");
    const now = Date.now();
    for (const raw of titles) {
      const title = raw.trim();
      if (!title) continue;
      plan.topics.push({
        id: this.nextId("topic"),
        planId,
        title,
        startDate: null,
        deadline: null,
        position: plan.topics.length,
        completed: false,
        completedAt: null,
        linkedTaskId: null,
        createdAt: now,
      });
    }
    plan.updatedAt = now;
    return { ...plan, topics: plan.topics.map((tp) => ({ ...tp })) };
  }

  async toggleStudyTopic(topicId: string): Promise<StudyTopic> {
    for (const plan of this.plans) {
      const topic = plan.topics.find((t) => t.id === topicId);
      if (topic) {
        topic.completed = !topic.completed;
        topic.completedAt = topic.completed ? Date.now() : null;
        return { ...topic };
      }
    }
    throw new Error("Topic not found");
  }

  async setStudyTopicDeadline(
    topicId: string,
    deadline: string | null
  ): Promise<StudyTopic> {
    for (const plan of this.plans) {
      const topic = plan.topics.find((t) => t.id === topicId);
      if (topic) {
        return this.setStudyTopicDates(topicId, topic.startDate, deadline);
      }
    }
    throw new Error("Topic not found");
  }

  async setStudyTopicDates(
    topicId: string,
    startDate: string | null,
    deadline: string | null
  ): Promise<StudyTopic> {
    if (startDate && deadline && startDate > deadline) {
      throw new Error("Start date cannot be after the deadline.");
    }
    for (const plan of this.plans) {
      const topic = plan.topics.find((t) => t.id === topicId);
      if (topic) {
        topic.startDate = startDate;
        topic.deadline = deadline;
        return { ...topic };
      }
    }
    throw new Error("Topic not found");
  }

  async deleteStudyTopic(topicId: string): Promise<void> {
    for (const plan of this.plans) {
      plan.topics = plan.topics.filter((t) => t.id !== topicId);
    }
  }

  async sendTopicToToday(
    topicId: string,
    firstStep: string
  ): Promise<SendTopicResult> {
    let foundTopic: StudyTopic | null = null;
    let foundPlan: StudyPlanWithTopics | null = null;
    for (const plan of this.plans) {
      const topic = plan.topics.find((t) => t.id === topicId);
      if (topic) {
        foundTopic = topic;
        foundPlan = plan;
        break;
      }
    }
    if (!foundTopic || !foundPlan) throw new Error("Topic not found");
    const todayCount = this.tasks.filter(
      (t) => t.status === "todo" && t.focusDate === this.todayDate
    ).length;
    const canAddToday = todayCount < MAX_DAILY_FOCUS;
    const task = await this.createTask({
      title: `${foundPlan.title}: ${foundTopic.title}`,
      firstStep,
      focusToday: canAddToday,
      deadline: foundTopic.deadline ?? foundPlan.deadline,
    });
    foundTopic.linkedTaskId = task.id;
    return { task, addedToToday: canAddToday };
  }

  async onTimerState(
    handler: (snapshot: TimerSnapshot) => void
  ): Promise<UnlistenFn> {
    this.timerListeners.add(handler);
    return () => {
      this.timerListeners.delete(handler);
    };
  }

  async onTimerCompleted(
    handler: (payload: TimerCompletedPayload) => void
  ): Promise<UnlistenFn> {
    this.completedListeners.add(handler);
    return () => {
      this.completedListeners.delete(handler);
    };
  }

  async onNudgeReminder(
    handler: (payload: NudgeEventPayload) => void
  ): Promise<UnlistenFn> {
    this.nudgeListeners.add(handler);
    return () => {
      this.nudgeListeners.delete(handler);
    };
  }

  async onGuardAppWarning(
    handler: (payload: BlockedAppWarningPayload) => void
  ): Promise<UnlistenFn> {
    this.guardListeners.add(handler);
    return () => {
      this.guardListeners.delete(handler);
    };
  }

  async onTrayOpenParkingLot(handler: () => void): Promise<UnlistenFn> {
    this.trayListeners.add(handler);
    return () => {
      this.trayListeners.delete(handler);
    };
  }

  async getWindowFullscreen(): Promise<boolean> {
    return this.fullscreen;
  }

  async setWindowFullscreen(next: boolean): Promise<boolean> {
    this.fullscreen = next;
    return this.fullscreen;
  }

  async checkForUpdate() {
    return {
      status: "up_to_date" as const,
      message: "You're running the latest version of LockIn.",
    };
  }

  async installUpdate() {}
}

export function createDemoSeed(): FakeBackendSeed {
  const today = defaultTodayIso();
  const [y, m, d] = today.split("-").map(Number);
  const plusDays = (n: number) => {
    const dt = new Date(y, m - 1, d + n);
    return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}-${String(dt.getDate()).padStart(2, "0")}`;
  };
  const now = Date.now();

  return {
    todayDate: today,
    tasks: [
      {
        id: "seed-task-1",
        title: "Agile Software Engineering — Chapter 4",
        firstStep: "Open slides and summarize Sprint Review vs Retrospective",
        status: "todo",
        focusDate: today,
        deadline: plusDays(2),
        rolloverOfferedOn: today,
        resourceType: "none",
        pdfPath: null,
        pdfLastPage: 1,
        pdfPageGoal: null,
        pdfs: [],
        youtubeUrl: null,
        youtubeId: null,
        youtubeIsPlaylist: false,
        youtubeLastSeconds: 0,
        youtubeSpeed: 1,
        createdAt: now - 3600_000,
        updatedAt: now - 3600_000,
        completedAt: null,
      },
      {
        id: "seed-task-2",
        title: "Operating Systems — Virtual Memory",
        firstStep: "Solve 3 page-replacement examples on paper",
        status: "todo",
        focusDate: today,
        deadline: today,
        rolloverOfferedOn: today,
        resourceType: "youtube",
        pdfPath: null,
        pdfLastPage: 1,
        pdfPageGoal: null,
        pdfs: [],
        youtubeUrl: "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
        youtubeId: "dQw4w9WgXcQ",
        youtubeIsPlaylist: false,
        youtubeLastSeconds: 120,
        youtubeSpeed: 1.25,
        createdAt: now - 7200_000,
        updatedAt: now - 7200_000,
        completedAt: null,
      },
      {
        id: "seed-task-3",
        title: "Database Normalization Practice",
        firstStep: "Convert ER diagram into 3NF tables",
        status: "todo",
        focusDate: null,
        deadline: plusDays(5),
        rolloverOfferedOn: null,
        resourceType: "none",
        pdfPath: null,
        pdfLastPage: 1,
        pdfPageGoal: null,
        pdfs: [],
        youtubeUrl: null,
        youtubeId: null,
        youtubeIsPlaylist: false,
        youtubeLastSeconds: 0,
        youtubeSpeed: 1,
        createdAt: now - 10_800_000,
        updatedAt: now - 10_800_000,
        completedAt: null,
      },
    ],
    plans: [
      {
        id: "seed-plan-1",
        title: "Midterm Exam Prep",
        startDate: today,
        deadline: plusDays(10),
        notes: "Focus on core algorithms, concurrency, and SQL indexing.",
        createdAt: now - 86_400_000,
        updatedAt: now - 86_400_000,
        topics: [
          {
            id: "seed-topic-1",
            planId: "seed-plan-1",
            title: "Graph Traversal (BFS & DFS)",
            startDate: today,
            deadline: plusDays(2),
            position: 0,
            completed: true,
            completedAt: now - 40_000_000,
            linkedTaskId: null,
            createdAt: now - 86_400_000,
          },
          {
            id: "seed-topic-2",
            planId: "seed-plan-1",
            title: "Dynamic Programming Patterns",
            startDate: plusDays(2),
            deadline: plusDays(4),
            position: 1,
            completed: false,
            completedAt: null,
            linkedTaskId: null,
            createdAt: now - 86_400_000,
          },
          {
            id: "seed-topic-3",
            planId: "seed-plan-1",
            title: "B-Tree & Hash Indexing",
            startDate: plusDays(5),
            deadline: plusDays(7),
            position: 2,
            completed: false,
            completedAt: null,
            linkedTaskId: null,
            createdAt: now - 86_400_000,
          },
        ],
      },
    ],
    parkingLot: [
      {
        id: "seed-park-1",
        sessionId: null,
        content: "Email professor about lab submission format",
        reviewed: false,
        convertedTaskId: null,
        createdAt: now - 1800_000,
      },
    ],
    rounds: [
      {
        id: "seed-round-1",
        taskId: "seed-task-1",
        taskTitle: "Agile Software Engineering — Chapter 4",
        mode: "pomodoro",
        roundNumber: 1,
        plannedSeconds: 1500,
        actualSeconds: 1500,
        startedAt: now - 5400_000,
        endedAt: now - 3900_000,
        status: "completed",
        quitReason: null,
      },
      {
        id: "seed-round-2",
        taskId: "seed-task-2",
        taskTitle: "Operating Systems — Virtual Memory",
        mode: "pomodoro",
        roundNumber: 2,
        plannedSeconds: 1500,
        actualSeconds: 640,
        startedAt: now - 2400_000,
        endedAt: now - 1760_000,
        status: "quit_early",
        quitReason: "Needed quick water break",
      },
    ],
  };
}
