export type TaskStatus = "todo" | "done" | "archived";
export type ResourceType = "none" | "pdf" | "youtube";
export type TimerPhase = "work" | "short_break" | "long_break";
export type TimerStatus =
  | "idle"
  | "running"
  | "paused"
  | "awaiting_sleep_decision";

export interface TaskPdf {
  id: string;
  taskId: string;
  path: string;
  lastPage: number;
  pageGoal: number | null;
  position: number;
  createdAt: number;
}

export interface Task {
  id: string;
  title: string;
  firstStep: string;
  status: TaskStatus;
  focusDate: string | null;
  deadline: string | null;
  rolloverOfferedOn: string | null;
  resourceType: ResourceType;
  pdfPath: string | null;
  pdfLastPage: number;
  pdfPageGoal: number | null;
  pdfs: TaskPdf[];
  youtubeUrl: string | null;
  youtubeId: string | null;
  youtubeIsPlaylist: boolean;
  youtubeLastSeconds: number;
  youtubeSpeed: number;
  createdAt: number;
  updatedAt: number;
  completedAt: number | null;
}

export interface CreateTaskInput {
  title: string;
  firstStep: string;
  focusToday?: boolean;
  deadline?: string | null;
  resourceType?: ResourceType;
  pdfPath?: string | null;
  pdfPaths?: string[] | null;
  youtubeUrl?: string | null;
}

export interface UpdateTaskInput {
  id: string;
  title: string;
  firstStep: string;
  deadline?: string | null;
  resourceType?: ResourceType;
  pdfPath?: string | null;
  pdfPaths?: string[] | null;
  youtubeUrl?: string | null;
}

export interface TimerSettings {
  workMinutes: number;
  shortBreakMinutes: number;
  longBreakMinutes: number;
  roundsBeforeLongBreak: number;
}

export type SoundTone =
  | "bell"
  | "chime"
  | "singing_bowl"
  | "digital"
  | "woodblock"
  | "lofi";

export interface SoundSettings {
  enabled: boolean;
  tone: SoundTone;
  volume: number;
}

export interface TimerSnapshot {
  status: TimerStatus;
  phase: TimerPhase;
  mode: string;
  taskId: string | null;
  sessionId: string | null;
  roundNumber: number;
  roundsBeforeLongBreak: number;
  plannedSeconds: number;
  elapsedSeconds: number;
  remainingSeconds: number;
  pendingSleepSeconds: number;
}

export interface FocusSession {
  id: string;
  taskId: string;
  mode: string;
  phase: TimerPhase;
  roundNumber: number;
  plannedSeconds: number;
  actualSeconds: number;
  startedAt: number;
  endedAt: number | null;
  status: "running" | "paused" | "completed" | "quit_early";
  quitReason: string | null;
  sleepDetectedSeconds: number;
  sleepCounted: boolean | null;
  pagesStart: number | null;
  pagesEnd: number | null;
}

export interface PlatformInfo {
  os: string;
  displayServer: string;
  isWayland: boolean;
}

export interface TimerCompletedPayload {
  sessionId: string;
  taskId: string;
  mode: string;
  completedPhase: TimerPhase;
  nextPhase: TimerPhase;
  actualSeconds: number;
  remainingFullWorkSeconds: number;
}

export interface NudgeEventPayload {
  taskId: string;
  taskTitle: string;
  firstStep: string;
}

export interface ParkingLotItem {
  id: string;
  sessionId: string | null;
  content: string;
  reviewed: boolean;
  convertedTaskId: string | null;
  createdAt: number;
}

export interface QuitReasonCount {
  reason: string;
  count: number;
}

export interface DayFocusSummary {
  date: string;
  focusSeconds: number;
  completedSessions: number;
}

export interface StudyRoundLogItem {
  id: string;
  taskId: string;
  taskTitle: string;
  mode: string;
  roundNumber: number;
  plannedSeconds: number;
  actualSeconds: number;
  startedAt: number;
  endedAt: number | null;
  status: "completed" | "quit_early";
  quitReason: string | null;
}

export interface DailyReviewStats {
  todayDate: string;
  totalLifetimeFocusSeconds: number;
  todayFocusSeconds: number;
  todayCompletedSessions: number;
  todayTasksDone: number;
  todayEarlyQuits: number;
  todayQuitReasons: QuitReasonCount[];
  last7Days: DayFocusSummary[];
  recentRounds: StudyRoundLogItem[];
}

export type BlockedKind = "app" | "website";

export interface BlockedItem {
  id: string;
  kind: BlockedKind;
  value: string;
  enabled: boolean;
  createdAt: number;
}

export interface GuardConnectionInfo {
  endpointUrl: string;
  pairingToken: string;
}

export interface AppPreferences {
  theme: "dark" | "light";
  parkingLotShortcut: string;
  autoCheckUpdates: boolean;
}

export interface ShortcutRegistrationStatus {
  registered: boolean;
  shortcut: string;
  isWayland: boolean;
  message: string;
}

export interface BlockedAppWarningPayload {
  apps: string[];
}

export interface StudyTopic {
  id: string;
  planId: string;
  title: string;
  startDate: string | null;
  deadline: string | null;
  position: number;
  completed: boolean;
  completedAt: number | null;
  linkedTaskId: string | null;
  createdAt: number;
}

export interface StudyPlanWithTopics {
  id: string;
  title: string;
  startDate: string | null;
  deadline: string | null;
  notes: string | null;
  createdAt: number;
  updatedAt: number;
  topics: StudyTopic[];
}

export interface CreateStudyPlanInput {
  title: string;
  startDate?: string | null;
  deadline?: string | null;
  notes?: string | null;
  initialTopics?: string[];
}

export interface UpdateStudyPlanInput {
  id: string;
  title: string;
  startDate?: string | null;
  deadline?: string | null;
  notes?: string | null;
}

export interface SendTopicResult {
  task: Task;
  addedToToday: boolean;
}

export type NoteSourceType = "pdf" | "youtube" | "general";

export interface Note {
  id: string;
  taskId: string;
  sessionId: string | null;
  pdfId: string | null;
  sourceType: NoteSourceType;
  pageNumber: number | null;
  videoTimestampSeconds: number | null;
  content: string;
  createdAt: number;
  updatedAt: number;
}

export interface CreateNoteInput {
  taskId: string;
  sessionId?: string | null;
  pdfId?: string | null;
  sourceType: NoteSourceType;
  pageNumber?: number | null;
  videoTimestampSeconds?: number | null;
  content: string;
}

export interface UpdateNoteInput {
  id: string;
  content: string;
}
