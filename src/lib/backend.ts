import type { UnlistenFn } from "@tauri-apps/api/event";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { api, isTauriRuntime } from "./tauri";
import {
  checkForAppUpdate,
  installAppUpdate,
  type UpdateCheckResult,
} from "./updater";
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
  StudyTopic,
  Task,
  TimerCompletedPayload,
  TimerPhase,
  TimerSettings,
  TimerSnapshot,
  UpdateNoteInput,
  UpdateStudyPlanInput,
  UpdateTaskInput,
} from "../types/models";

export interface BackendClient {
  readonly isDesktopRuntime: boolean;

  getPlatformInfo(): Promise<PlatformInfo>;
  getTodayDate(): Promise<string>;

  listTasks(): Promise<Task[]>;
  createTask(input: CreateTaskInput): Promise<Task>;
  updateTask(input: UpdateTaskInput): Promise<Task>;
  setTaskFocus(id: string, pickForToday: boolean): Promise<Task>;
  toggleTaskComplete(id: string): Promise<Task>;
  deleteTask(id: string): Promise<void>;

  getRolloverCandidates(): Promise<Task[]>;
  resolveRollover(acceptedIds: string[], dismissedIds: string[]): Promise<Task[]>;

  getTimerSettings(): Promise<TimerSettings>;
  saveTimerSettings(settings: TimerSettings): Promise<TimerSettings>;

  getSoundSettings(): Promise<SoundSettings>;
  saveSoundSettings(settings: SoundSettings): Promise<SoundSettings>;

  getTimerState(): Promise<TimerSnapshot>;
  startFocusSession(
    taskId: string,
    phase?: TimerPhase,
    mode?: string,
    customSeconds?: number
  ): Promise<TimerSnapshot>;
  pauseTimer(): Promise<TimerSnapshot>;
  resumeTimer(): Promise<TimerSnapshot>;
  stopTimerEarly(reason: string): Promise<TimerSnapshot>;
  resolveSleep(countTime: boolean): Promise<TimerSnapshot>;
  setTimerPhase(phase: TimerPhase): Promise<TimerSnapshot>;
  listRecentSessions(limit?: number): Promise<FocusSession[]>;

  getMediaServerUrl(): Promise<string>;
  readPdfFile(path: string): Promise<ArrayBuffer>;
  attachPdfToTask(taskId: string, pdfPath: string): Promise<Task>;
  addTaskPdfs(taskId: string, pdfPaths: string[]): Promise<Task>;
  removeTaskPdf(taskId: string, pdfId: string): Promise<Task>;
  updateTaskPdfProgress(
    taskId: string,
    pdfId: string,
    lastPage: number,
    pageGoal: number | null
  ): Promise<Task>;
  updatePdfProgress(
    taskId: string,
    lastPage: number,
    pageGoal: number | null
  ): Promise<Task>;
  attachYoutubeToTask(
    taskId: string,
    youtubeUrl: string,
    youtubeId: string,
    isPlaylist: boolean,
    startSeconds?: number | null
  ): Promise<Task>;
  updateYoutubeProgress(
    taskId: string,
    lastSeconds: number,
    speed: number
  ): Promise<Task>;
  clearTaskResource(taskId: string): Promise<Task>;
  pickPdfFile(): Promise<string | null>;
  pickPdfFiles(): Promise<string[]>;
  openExternalUrl(url: string): Promise<void>;

  listNotesForTask(taskId: string): Promise<Note[]>;
  createNote(input: CreateNoteInput): Promise<Note>;
  updateNote(input: UpdateNoteInput): Promise<Note>;
  deleteNote(id: string): Promise<void>;

  armStartNudge(taskId: string): Promise<void>;

  listParkingLotItems(): Promise<ParkingLotItem[]>;
  addParkingLotItem(
    content: string,
    sessionId?: string | null
  ): Promise<ParkingLotItem>;
  updateParkingLotItem(id: string, content: string): Promise<ParkingLotItem>;
  setParkingLotReviewed(id: string, reviewed: boolean): Promise<ParkingLotItem>;
  convertParkingLotToTask(itemId: string, firstStep: string): Promise<Task>;
  deleteParkingLotItem(id: string): Promise<void>;

  getDailyReviewStats(): Promise<DailyReviewStats>;

  listBlockedItems(): Promise<BlockedItem[]>;
  addBlockedItem(kind: BlockedKind, value: string): Promise<BlockedItem>;
  toggleBlockedItem(id: string, enabled: boolean): Promise<BlockedItem>;
  deleteBlockedItem(id: string): Promise<void>;
  snoozeBlockedApp(appName: string): Promise<void>;
  getGuardConnectionInfo(): Promise<GuardConnectionInfo>;
  regenerateGuardToken(): Promise<GuardConnectionInfo>;

  getAppPreferences(): Promise<AppPreferences>;
  saveAppPreferences(prefs: AppPreferences): Promise<AppPreferences>;
  getShortcutStatus(): Promise<ShortcutRegistrationStatus>;

  getAutostartEnabled(): Promise<boolean>;
  setAutostartEnabled(enabled: boolean): Promise<boolean>;

  pickExportPath(): Promise<string | null>;
  exportAllDataToFile(path: string): Promise<string>;
  deleteAllData(): Promise<void>;

  listStudyPlans(): Promise<StudyPlanWithTopics[]>;
  createStudyPlan(input: CreateStudyPlanInput): Promise<StudyPlanWithTopics>;
  updateStudyPlan(input: UpdateStudyPlanInput): Promise<StudyPlanWithTopics>;
  deleteStudyPlan(planId: string): Promise<void>;
  addStudyTopics(planId: string, titles: string[]): Promise<StudyPlanWithTopics>;
  toggleStudyTopic(topicId: string): Promise<StudyTopic>;
  setStudyTopicDeadline(
    topicId: string,
    deadline: string | null
  ): Promise<StudyTopic>;
  setStudyTopicDates(
    topicId: string,
    startDate: string | null,
    deadline: string | null
  ): Promise<StudyTopic>;
  deleteStudyTopic(topicId: string): Promise<void>;
  sendTopicToToday(topicId: string, firstStep: string): Promise<SendTopicResult>;

  onTimerState(handler: (snapshot: TimerSnapshot) => void): Promise<UnlistenFn>;
  onTimerCompleted(
    handler: (payload: TimerCompletedPayload) => void
  ): Promise<UnlistenFn>;
  onNudgeReminder(
    handler: (payload: NudgeEventPayload) => void
  ): Promise<UnlistenFn>;
  onGuardAppWarning(
    handler: (payload: BlockedAppWarningPayload) => void
  ): Promise<UnlistenFn>;
  onTrayOpenParkingLot(handler: () => void): Promise<UnlistenFn>;

  getWindowFullscreen(): Promise<boolean>;
  setWindowFullscreen(next: boolean): Promise<boolean>;

  checkForUpdate(): Promise<UpdateCheckResult>;
  installUpdate(
    update: NonNullable<UpdateCheckResult["update"]>,
    onProgress?: (percent: number) => void
  ): Promise<void>;
}

export function createTauriBackend(): BackendClient {
  return {
    isDesktopRuntime: true,
    ...api,
    getWindowFullscreen: async () => {
      try {
        return await getCurrentWindow().isFullscreen();
      } catch {
        return Boolean(document.fullscreenElement);
      }
    },
    setWindowFullscreen: async (next: boolean) => {
      try {
        const win = getCurrentWindow();
        await win.setFullscreen(next);
        return next;
      } catch {
        if (next && document.documentElement.requestFullscreen) {
          await document.documentElement.requestFullscreen();
          return true;
        }
        if (!next && document.fullscreenElement) {
          await document.exitFullscreen();
          return false;
        }
        return false;
      }
    },
    checkForUpdate: checkForAppUpdate,
    installUpdate: installAppUpdate,
  };
}

let cachedDefaultBackend: BackendClient | null = null;

export function setDefaultBackendForTests(backend: BackendClient | null): void {
  cachedDefaultBackend = backend;
}

export function getDefaultBackend(): BackendClient {
  if (cachedDefaultBackend) return cachedDefaultBackend;
  if (isTauriRuntime()) {
    cachedDefaultBackend = createTauriBackend();
    return cachedDefaultBackend;
  }
  throw new Error(
    "No desktop runtime detected. Pass a FakeBackend or initialize the browser preview backend."
  );
}
