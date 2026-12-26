use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct TaskPdf {
    pub id: String,
    pub task_id: String,
    pub path: String,
    pub last_page: i64,
    pub page_goal: Option<i64>,
    pub position: i64,
    pub created_at: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct Task {
    pub id: String,
    pub title: String,
    pub first_step: String,
    pub status: String, // "todo" | "done" | "archived"
    pub focus_date: Option<String>,
    pub deadline: Option<String>,
    pub rollover_offered_on: Option<String>,
    pub resource_type: String, // "none" | "pdf" | "youtube"
    pub pdf_path: Option<String>,
    pub pdf_last_page: i64,
    pub pdf_page_goal: Option<i64>,
    #[serde(default)]
    pub pdfs: Vec<TaskPdf>,
    pub youtube_url: Option<String>,
    pub youtube_id: Option<String>,
    pub youtube_is_playlist: bool,
    pub youtube_last_seconds: f64,
    pub youtube_speed: f64,
    pub created_at: i64,
    pub updated_at: i64,
    pub completed_at: Option<i64>,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CreateTaskInput {
    pub title: String,
    pub first_step: String,
    pub focus_today: Option<bool>,
    pub deadline: Option<String>,
    pub resource_type: Option<String>,
    pub pdf_path: Option<String>,
    #[serde(default)]
    pub pdf_paths: Option<Vec<String>>,
    pub youtube_url: Option<String>,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct UpdateTaskInput {
    pub id: String,
    pub title: String,
    pub first_step: String,
    pub deadline: Option<String>,
    pub resource_type: Option<String>,
    pub pdf_path: Option<String>,
    #[serde(default)]
    pub pdf_paths: Option<Vec<String>>,
    pub youtube_url: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct FocusSession {
    pub id: String,
    pub task_id: String,
    pub mode: String,  // "pomodoro" | "five_min"
    pub phase: String, // "work" | "short_break" | "long_break"
    pub round_number: i64,
    pub planned_seconds: i64,
    pub actual_seconds: i64,
    pub started_at: i64,
    pub ended_at: Option<i64>,
    pub status: String, // "running" | "paused" | "completed" | "quit_early"
    pub quit_reason: Option<String>,
    pub sleep_detected_seconds: i64,
    pub sleep_counted: Option<bool>,
    pub pages_start: Option<i64>,
    pub pages_end: Option<i64>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct TimerSettings {
    pub work_minutes: u32,
    pub short_break_minutes: u32,
    pub long_break_minutes: u32,
    pub rounds_before_long_break: u32,
}

impl Default for TimerSettings {
    fn default() -> Self {
        Self {
            work_minutes: 25,
            short_break_minutes: 5,
            long_break_minutes: 15,
            rounds_before_long_break: 4,
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct SoundSettings {
    pub enabled: bool,
    pub tone: String, // "bell" | "chime" | "singing_bowl" | "digital" | "woodblock"
    pub volume: u32,  // 0..=100
}

impl Default for SoundSettings {
    fn default() -> Self {
        Self {
            enabled: true,
            tone: "bell".to_string(),
            volume: 70,
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct Note {
    pub id: String,
    pub task_id: String,
    pub session_id: Option<String>,
    pub pdf_id: Option<String>,
    pub source_type: String, // "pdf" | "youtube" | "general"
    pub page_number: Option<i64>,
    pub video_timestamp_seconds: Option<f64>,
    pub content: String,
    pub created_at: i64,
    pub updated_at: i64,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CreateNoteInput {
    pub task_id: String,
    pub session_id: Option<String>,
    #[serde(default)]
    pub pdf_id: Option<String>,
    pub source_type: String,
    pub page_number: Option<i64>,
    pub video_timestamp_seconds: Option<f64>,
    pub content: String,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct UpdateNoteInput {
    pub id: String,
    pub content: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct ParkingLotItem {
    pub id: String,
    pub session_id: Option<String>,
    pub content: String,
    pub reviewed: bool,
    pub converted_task_id: Option<String>,
    pub created_at: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct QuitReasonCount {
    pub reason: String,
    pub count: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct DayFocusSummary {
    pub date: String,          // YYYY-MM-DD
    pub focus_seconds: i64,
    pub completed_sessions: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct StudyRoundLogItem {
    pub id: String,
    pub task_id: String,
    pub task_title: String,
    pub mode: String, // "pomodoro" | "five_min"
    pub round_number: i64,
    pub planned_seconds: i64,
    pub actual_seconds: i64,
    pub started_at: i64,
    pub ended_at: Option<i64>,
    pub status: String, // "completed" | "quit_early"
    pub quit_reason: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct DailyReviewStats {
    pub today_date: String,
    pub total_lifetime_focus_seconds: i64,
    pub today_focus_seconds: i64,
    pub today_completed_sessions: i64,
    pub today_tasks_done: i64,
    pub today_early_quits: i64,
    pub today_quit_reasons: Vec<QuitReasonCount>,
    pub last_7_days: Vec<DayFocusSummary>,
    pub recent_rounds: Vec<StudyRoundLogItem>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct BlockedItem {
    pub id: String,
    pub kind: String, // "app" | "website"
    pub value: String,
    pub enabled: bool,
    pub created_at: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct AppPreferences {
    pub theme: String, // "dark" | "light"
    pub parking_lot_shortcut: String,
    pub auto_check_updates: bool,
}

impl Default for AppPreferences {
    fn default() -> Self {
        Self {
            theme: "dark".to_string(),
            parking_lot_shortcut: "CommandOrControl+Shift+P".to_string(),
            auto_check_updates: true,
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct FullExportBundle {
    pub exported_at: i64,
    pub schema_version: i64,
    pub tasks: Vec<Task>,
    pub sessions: Vec<FocusSession>,
    pub notes: Vec<Note>,
    pub parking_lot_items: Vec<ParkingLotItem>,
    pub blocked_items: Vec<BlockedItem>,
    pub timer_settings: TimerSettings,
    pub sound_settings: SoundSettings,
    pub app_preferences: AppPreferences,
    pub study_plans: Vec<StudyPlanWithTopics>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct StudyTopic {
    pub id: String,
    pub plan_id: String,
    pub title: String,
    pub start_date: Option<String>,
    pub deadline: Option<String>,
    pub position: i64,
    pub completed: bool,
    pub completed_at: Option<i64>,
    pub linked_task_id: Option<String>,
    pub created_at: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct StudyPlanWithTopics {
    pub id: String,
    pub title: String,
    pub start_date: Option<String>, // YYYY-MM-DD
    pub deadline: Option<String>,   // YYYY-MM-DD
    pub notes: Option<String>,
    pub created_at: i64,
    pub updated_at: i64,
    pub topics: Vec<StudyTopic>,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CreateStudyPlanInput {
    pub title: String,
    #[serde(default)]
    pub start_date: Option<String>,
    pub deadline: Option<String>,
    pub notes: Option<String>,
    pub initial_topics: Option<Vec<String>>,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct UpdateStudyPlanInput {
    pub id: String,
    pub title: String,
    #[serde(default)]
    pub start_date: Option<String>,
    pub deadline: Option<String>,
    pub notes: Option<String>,
}
