import { invoke } from "@tauri-apps/api/core";
import { listen, type UnlistenFn } from "@tauri-apps/api/event";
import { open as openFileDialog, save as saveFileDialog } from "@tauri-apps/plugin-dialog";
import { openUrl } from "@tauri-apps/plugin-opener";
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

export function isTauriRuntime(): boolean {
  return typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
}

export const api = {
  getPlatformInfo: () => invoke<PlatformInfo>("get_platform_info"),
  getTodayDate: () => invoke<string>("get_today_date"),

  listTasks: () => invoke<Task[]>("list_tasks"),
  createTask: (input: CreateTaskInput) => invoke<Task>("create_task", { input }),
  updateTask: (input: UpdateTaskInput) => invoke<Task>("update_task", { input }),
  setTaskFocus: (id: string, pickForToday: boolean) =>
    invoke<Task>("set_task_focus", { id, pickForToday }),
  toggleTaskComplete: (id: string) =>
    invoke<Task>("toggle_task_complete", { id }),
  deleteTask: (id: string) => invoke<void>("delete_task", { id }),

  getRolloverCandidates: () => invoke<Task[]>("get_rollover_candidates"),
  resolveRollover: (acceptedIds: string[], dismissedIds: string[]) =>
    invoke<Task[]>("resolve_rollover", { acceptedIds, dismissedIds }),

  getTimerSettings: () => invoke<TimerSettings>("get_timer_settings"),
  saveTimerSettings: (settings: TimerSettings) =>
    invoke<TimerSettings>("save_timer_settings", { settings }),

  getSoundSettings: () => invoke<SoundSettings>("get_sound_settings"),
  saveSoundSettings: (settings: SoundSettings) =>
    invoke<SoundSettings>("save_sound_settings", { settings }),

  getTimerState: () => invoke<TimerSnapshot>("get_timer_state"),
  startFocusSession: (
    taskId: string,
    phase?: TimerPhase,
    mode?: string,
    customSeconds?: number
  ) =>
    invoke<TimerSnapshot>("start_focus_session", {
      taskId,
      phase: phase ?? null,
      mode: mode ?? null,
      customSeconds: customSeconds ?? null,
    }),
  pauseTimer: () => invoke<TimerSnapshot>("pause_timer"),
  resumeTimer: () => invoke<TimerSnapshot>("resume_timer"),
  stopTimerEarly: (reason: string) =>
    invoke<TimerSnapshot>("stop_timer_early", { reason }),
  resolveSleep: (countTime: boolean) =>
    invoke<TimerSnapshot>("resolve_sleep", { countTime }),
  setTimerPhase: (phase: TimerPhase) =>
    invoke<TimerSnapshot>("set_timer_phase", { phase }),

  listRecentSessions: (limit = 20) =>
    invoke<FocusSession[]>("list_recent_sessions", { limit }),

  getMediaServerUrl: () => invoke<string>("get_media_server_url"),
  readPdfFile: (path: string) =>
    invoke<ArrayBuffer>("read_pdf_file", { path }),

  attachPdfToTask: (taskId: string, pdfPath: string) =>
    invoke<Task>("attach_pdf_to_task", { taskId, pdfPath }),
  addTaskPdfs: (taskId: string, pdfPaths: string[]) =>
    invoke<Task>("add_task_pdfs", { taskId, pdfPaths }),
  removeTaskPdf: (taskId: string, pdfId: string) =>
    invoke<Task>("remove_task_pdf", { taskId, pdfId }),
  updateTaskPdfProgress: (
    taskId: string,
    pdfId: string,
    lastPage: number,
    pageGoal: number | null
  ) =>
    invoke<Task>("update_task_pdf_progress", {
      taskId,
      pdfId,
      lastPage,
      pageGoal,
    }),
  updatePdfProgress: (
    taskId: string,
    lastPage: number,
    pageGoal: number | null
  ) => invoke<Task>("update_pdf_progress", { taskId, lastPage, pageGoal }),

  attachYoutubeToTask: (
    taskId: string,
    youtubeUrl: string,
    youtubeId: string,
    isPlaylist: boolean,
    startSeconds?: number | null
  ) =>
    invoke<Task>("attach_youtube_to_task", {
      taskId,
      youtubeUrl,
      youtubeId,
      isPlaylist,
      startSeconds: startSeconds ?? null,
    }),
  updateYoutubeProgress: (taskId: string, lastSeconds: number, speed: number) =>
    invoke<Task>("update_youtube_progress", { taskId, lastSeconds, speed }),
  clearTaskResource: (taskId: string) =>
    invoke<Task>("clear_task_resource", { taskId }),

  listNotesForTask: (taskId: string) =>
    invoke<Note[]>("list_notes_for_task", { taskId }),
  createNote: (input: CreateNoteInput) => invoke<Note>("create_note", { input }),
  updateNote: (input: UpdateNoteInput) => invoke<Note>("update_note", { input }),
  deleteNote: (id: string) => invoke<void>("delete_note", { id }),

  pickPdfFile: async (): Promise<string | null> => {
    const selected = await openFileDialog({
      multiple: false,
      directory: false,
      title: "Select a PDF to study",
      filters: [{ name: "PDF Documents", extensions: ["pdf"] }],
    });
    return typeof selected === "string" ? selected : null;
  },

  pickPdfFiles: async (): Promise<string[]> => {
    const selected = await openFileDialog({
      multiple: true,
      directory: false,
      title: "Select one or more PDFs to study",
      filters: [{ name: "PDF Documents", extensions: ["pdf"] }],
    });
    if (Array.isArray(selected)) {
      return selected.filter((p): p is string => typeof p === "string");
    }
    return typeof selected === "string" ? [selected] : [];
  },

  openExternalUrl: (url: string) => openUrl(url),

  armStartNudge: (taskId: string) =>
    invoke<void>("arm_start_nudge", { taskId }),

  listParkingLotItems: () => invoke<ParkingLotItem[]>("list_parking_lot_items"),
  addParkingLotItem: (content: string, sessionId?: string | null) =>
    invoke<ParkingLotItem>("add_parking_lot_item", {
      content,
      sessionId: sessionId ?? null,
    }),
  updateParkingLotItem: (id: string, content: string) =>
    invoke<ParkingLotItem>("update_parking_lot_item", { id, content }),
  setParkingLotReviewed: (id: string, reviewed: boolean) =>
    invoke<ParkingLotItem>("set_parking_lot_reviewed", { id, reviewed }),
  convertParkingLotToTask: (itemId: string, firstStep: string) =>
    invoke<Task>("convert_parking_lot_to_task", { itemId, firstStep }),
  deleteParkingLotItem: (id: string) =>
    invoke<void>("delete_parking_lot_item", { id }),

  getDailyReviewStats: () =>
    invoke<DailyReviewStats>("get_daily_review_stats"),

  onNudgeReminder: (
    handler: (payload: NudgeEventPayload) => void
  ): Promise<UnlistenFn> =>
    listen<NudgeEventPayload>("nudge:reminder", (event) =>
      handler(event.payload)
    ),

  listBlockedItems: () => invoke<BlockedItem[]>("list_blocked_items"),
  addBlockedItem: (kind: BlockedKind, value: string) =>
    invoke<BlockedItem>("add_blocked_item", { kind, value }),
  toggleBlockedItem: (id: string, enabled: boolean) =>
    invoke<BlockedItem>("toggle_blocked_item", { id, enabled }),
  deleteBlockedItem: (id: string) =>
    invoke<void>("delete_blocked_item", { id }),
  snoozeBlockedApp: (appName: string) =>
    invoke<void>("snooze_blocked_app", { appName }),

  getGuardConnectionInfo: () =>
    invoke<GuardConnectionInfo>("get_guard_connection_info"),
  regenerateGuardToken: () =>
    invoke<GuardConnectionInfo>("regenerate_guard_token"),

  getAppPreferences: () => invoke<AppPreferences>("get_app_preferences"),
  saveAppPreferences: (prefs: AppPreferences) =>
    invoke<AppPreferences>("save_app_preferences", { prefs }),
  getShortcutStatus: () =>
    invoke<ShortcutRegistrationStatus>("get_shortcut_status"),

  getAutostartEnabled: () => invoke<boolean>("get_autostart_enabled"),
  setAutostartEnabled: (enabled: boolean) =>
    invoke<boolean>("set_autostart_enabled", { enabled }),

  pickExportPath: async (): Promise<string | null> => {
    const picked = await saveFileDialog({
      title: "Export LockIn backup",
      defaultPath: `lockin-backup-${new Date().toISOString().slice(0, 10)}.json`,
      filters: [{ name: "JSON Backup", extensions: ["json"] }],
    });
    return typeof picked === "string" ? picked : null;
  },
  exportAllDataToFile: (path: string) =>
    invoke<string>("export_all_data_to_file", { path }),
  deleteAllData: () => invoke<void>("delete_all_data"),

  onGuardAppWarning: (
    handler: (payload: BlockedAppWarningPayload) => void
  ): Promise<UnlistenFn> =>
    listen<BlockedAppWarningPayload>("guard:app-warning", (event) =>
      handler(event.payload)
    ),

  onTrayOpenParkingLot: (handler: () => void): Promise<UnlistenFn> =>
    listen<void>("tray:open-parking-lot", () => handler()),

  listStudyPlans: () => invoke<StudyPlanWithTopics[]>("list_study_plans"),
  createStudyPlan: (input: CreateStudyPlanInput) =>
    invoke<StudyPlanWithTopics>("create_study_plan", { input }),
  updateStudyPlan: (input: UpdateStudyPlanInput) =>
    invoke<StudyPlanWithTopics>("update_study_plan", { input }),
  deleteStudyPlan: (planId: string) =>
    invoke<void>("delete_study_plan", { planId }),
  addStudyTopics: (planId: string, titles: string[]) =>
    invoke<StudyPlanWithTopics>("add_study_topics", { planId, titles }),
  toggleStudyTopic: (topicId: string) =>
    invoke<StudyTopic>("toggle_study_topic", { topicId }),
  setStudyTopicDeadline: (topicId: string, deadline: string | null) =>
    invoke<StudyTopic>("set_study_topic_deadline", { topicId, deadline }),
  setStudyTopicDates: (
    topicId: string,
    startDate: string | null,
    deadline: string | null
  ) =>
    invoke<StudyTopic>("set_study_topic_dates", {
      topicId,
      startDate,
      deadline,
    }),
  deleteStudyTopic: (topicId: string) =>
    invoke<void>("delete_study_topic", { topicId }),
  sendTopicToToday: (topicId: string, firstStep: string) =>
    invoke<SendTopicResult>("send_topic_to_today", { topicId, firstStep }),

  onTimerState: (handler: (snapshot: TimerSnapshot) => void): Promise<UnlistenFn> =>
    listen<TimerSnapshot>("timer:state", (event) => handler(event.payload)),

  onTimerCompleted: (
    handler: (payload: TimerCompletedPayload) => void
  ): Promise<UnlistenFn> =>
    listen<TimerCompletedPayload>("timer:completed", (event) =>
      handler(event.payload)
    ),
};
