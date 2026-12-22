import { invoke } from "@tauri-apps/api/core";
import { listen, type UnlistenFn } from "@tauri-apps/api/event";
import type {
  CreateTaskInput,
  FocusSession,
  PlatformInfo,
  Task,
  TimerCompletedPayload,
  TimerPhase,
  TimerSettings,
  TimerSnapshot,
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

  onTimerState: (handler: (snapshot: TimerSnapshot) => void): Promise<UnlistenFn> =>
    listen<TimerSnapshot>("timer:state", (event) => handler(event.payload)),

  onTimerCompleted: (
    handler: (payload: TimerCompletedPayload) => void
  ): Promise<UnlistenFn> =>
    listen<TimerCompletedPayload>("timer:completed", (event) =>
      handler(event.payload)
    ),
};
