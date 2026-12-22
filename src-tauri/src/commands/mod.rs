use std::io::ErrorKind;

use chrono::Utc;
use serde::Serialize;
use tauri::{ipc::Response as IpcResponse, AppHandle, Emitter, State};

use crate::db::models::{
    CreateNoteInput, CreateTaskInput, FocusSession, Note, SoundSettings, Task, TimerSettings,
    UpdateNoteInput, UpdateTaskInput,
};
use crate::db::tasks::today_date_string;
use crate::timer::{TickOutcome, TimerPhase, TimerSnapshot};
use crate::{emit_completion_effects, AppState};

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PlatformInfo {
    pub os: String,
    pub display_server: String,
    pub is_wayland: bool,
}

#[tauri::command]
pub fn get_platform_info() -> PlatformInfo {
    let os = std::env::consts::OS.to_string();
    let display_server = if cfg!(target_os = "linux") {
        std::env::var("XDG_SESSION_TYPE").unwrap_or_else(|_| "unknown".to_string())
    } else {
        "native".to_string()
    };
    let is_wayland = display_server.eq_ignore_ascii_case("wayland");
    PlatformInfo {
        os,
        display_server,
        is_wayland,
    }
}

#[tauri::command]
pub fn get_today_date() -> String {
    today_date_string()
}

#[tauri::command]
pub fn list_tasks(state: State<'_, AppState>) -> Result<Vec<Task>, String> {
    state.db.list_tasks().map_err(|e| e.to_string())
}

#[tauri::command]
pub fn create_task(state: State<'_, AppState>, input: CreateTaskInput) -> Result<Task, String> {
    let today = today_date_string();
    state
        .db
        .create_task(input, &today)
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub fn update_task(state: State<'_, AppState>, input: UpdateTaskInput) -> Result<Task, String> {
    state.db.update_task(input).map_err(|e| e.to_string())
}

#[tauri::command]
pub fn set_task_focus(
    state: State<'_, AppState>,
    id: String,
    pick_for_today: bool,
) -> Result<Task, String> {
    let today = today_date_string();
    state
        .db
        .set_task_focus(&id, pick_for_today, &today)
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub fn toggle_task_complete(state: State<'_, AppState>, id: String) -> Result<Task, String> {
    state
        .db
        .toggle_task_complete(&id)
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub fn delete_task(state: State<'_, AppState>, id: String) -> Result<(), String> {
    state.db.delete_task(&id).map_err(|e| e.to_string())
}

#[tauri::command]
pub fn get_rollover_candidates(state: State<'_, AppState>) -> Result<Vec<Task>, String> {
    let today = today_date_string();
    state
        .db
        .get_rollover_candidates(&today)
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub fn resolve_rollover(
    state: State<'_, AppState>,
    accepted_ids: Vec<String>,
    dismissed_ids: Vec<String>,
) -> Result<Vec<Task>, String> {
    let today = today_date_string();
    state
        .db
        .resolve_rollover(&accepted_ids, &dismissed_ids, &today)
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub fn get_timer_settings(state: State<'_, AppState>) -> Result<TimerSettings, String> {
    state.db.get_timer_settings().map_err(|e| e.to_string())
}

#[tauri::command]
pub fn save_timer_settings(
    app: AppHandle,
    state: State<'_, AppState>,
    settings: TimerSettings,
) -> Result<TimerSettings, String> {
    let saved = state
        .db
        .save_timer_settings(&settings)
        .map_err(|e| e.to_string())?;
    let snap = {
        let mut timer = state.timer.lock().map_err(|_| "Timer lock poisoned")?;
        timer.update_settings(saved.clone());
        timer.snapshot(Utc::now().timestamp_millis())
    };
    let _ = app.emit("timer:state", snap);
    Ok(saved)
}

#[tauri::command]
pub fn get_sound_settings(state: State<'_, AppState>) -> Result<SoundSettings, String> {
    state.db.get_sound_settings().map_err(|e| e.to_string())
}

#[tauri::command]
pub fn save_sound_settings(
    state: State<'_, AppState>,
    settings: SoundSettings,
) -> Result<SoundSettings, String> {
    state
        .db
        .save_sound_settings(&settings)
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub fn get_timer_state(state: State<'_, AppState>) -> Result<TimerSnapshot, String> {
    let timer = state.timer.lock().map_err(|_| "Timer lock poisoned")?;
    Ok(timer.snapshot(Utc::now().timestamp_millis()))
}

#[tauri::command]
pub fn start_focus_session(
    app: AppHandle,
    state: State<'_, AppState>,
    task_id: String,
    phase: Option<TimerPhase>,
    mode: Option<String>,
    custom_seconds: Option<u64>,
) -> Result<TimerSnapshot, String> {
    // Ensure the linked task exists
    let _task = state.db.get_task(&task_id).map_err(|e| e.to_string())?;
    let now_ms = Utc::now().timestamp_millis();

    let mut timer = state.timer.lock().map_err(|_| "Timer lock poisoned")?;
    let chosen_phase = phase.unwrap_or_else(|| timer.phase());
    let chosen_mode = mode.unwrap_or_else(|| "pomodoro".to_string());
    let planned_seconds =
        custom_seconds.unwrap_or_else(|| timer.duration_for_phase(chosen_phase));
    let round_number = i64::from(timer.round_number());

    let db_session = state
        .db
        .create_session(
            &task_id,
            &chosen_mode,
            chosen_phase.as_str(),
            round_number,
            planned_seconds as i64,
            now_ms,
        )
        .map_err(|e| e.to_string())?;

    timer.start_session(
        task_id,
        db_session.id,
        chosen_phase,
        chosen_mode,
        planned_seconds,
        now_ms,
    )?;

    let snap = timer.snapshot(now_ms);
    drop(timer);
    let _ = app.emit("timer:state", snap.clone());
    Ok(snap)
}

#[tauri::command]
pub fn pause_timer(app: AppHandle, state: State<'_, AppState>) -> Result<TimerSnapshot, String> {
    let now_ms = Utc::now().timestamp_millis();
    let snap = {
        let mut timer = state.timer.lock().map_err(|_| "Timer lock poisoned")?;
        timer.pause(now_ms)?;
        timer.snapshot(now_ms)
    };
    let _ = app.emit("timer:state", snap.clone());
    Ok(snap)
}

#[tauri::command]
pub fn resume_timer(app: AppHandle, state: State<'_, AppState>) -> Result<TimerSnapshot, String> {
    let now_ms = Utc::now().timestamp_millis();
    let snap = {
        let mut timer = state.timer.lock().map_err(|_| "Timer lock poisoned")?;
        timer.resume(now_ms)?;
        timer.snapshot(now_ms)
    };
    let _ = app.emit("timer:state", snap.clone());
    Ok(snap)
}

#[tauri::command]
pub fn stop_timer_early(
    app: AppHandle,
    state: State<'_, AppState>,
    reason: String,
) -> Result<TimerSnapshot, String> {
    let trimmed = reason.trim();
    if trimmed.is_empty() {
        return Err("Please select or enter a brief reason for stopping early.".into());
    }
    let now_ms = Utc::now().timestamp_millis();
    let (stopped, snap) = {
        let mut timer = state.timer.lock().map_err(|_| "Timer lock poisoned")?;
        let stopped = timer.stop_early(now_ms)?;
        let snap = timer.snapshot(now_ms);
        (stopped, snap)
    };

    state
        .db
        .finish_session(
            &stopped.session_id,
            "quit_early",
            stopped.actual_seconds as i64,
            Some(trimmed),
            stopped.sleep_detected_seconds as i64,
            stopped.sleep_counted,
        )
        .map_err(|e| e.to_string())?;

    let _ = app.emit("timer:state", snap.clone());
    Ok(snap)
}

#[tauri::command]
pub fn resolve_sleep(
    app: AppHandle,
    state: State<'_, AppState>,
    count_time: bool,
) -> Result<TimerSnapshot, String> {
    let now_ms = Utc::now().timestamp_millis();
    let (outcome, snap) = {
        let mut timer = state.timer.lock().map_err(|_| "Timer lock poisoned")?;
        let outcome = timer.resolve_sleep(count_time, now_ms)?;
        let snap = timer.snapshot(now_ms);
        (outcome, snap)
    };

    if let TickOutcome::Completed(info) = outcome {
        emit_completion_effects(&app, &state.db, &info);
    }

    let _ = app.emit("timer:state", snap.clone());
    Ok(snap)
}

#[tauri::command]
pub fn set_timer_phase(
    app: AppHandle,
    state: State<'_, AppState>,
    phase: TimerPhase,
) -> Result<TimerSnapshot, String> {
    let now_ms = Utc::now().timestamp_millis();
    let snap = {
        let mut timer = state.timer.lock().map_err(|_| "Timer lock poisoned")?;
        timer.set_idle_phase(phase)?;
        timer.snapshot(now_ms)
    };
    let _ = app.emit("timer:state", snap.clone());
    Ok(snap)
}

#[tauri::command]
pub fn list_recent_sessions(
    state: State<'_, AppState>,
    limit: Option<i64>,
) -> Result<Vec<FocusSession>, String> {
    state
        .db
        .list_recent_sessions(limit.unwrap_or(20))
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub fn get_media_server_url(state: State<'_, AppState>) -> String {
    state.media_server_url.clone()
}

#[tauri::command]
pub fn read_pdf_file(path: String) -> Result<IpcResponse, String> {
    let trimmed = path.trim();
    if trimmed.is_empty() {
        return Err("MISSING:No PDF file path was provided.".into());
    }

    let bytes = std::fs::read(trimmed).map_err(|err| match err.kind() {
        ErrorKind::NotFound => {
            format!("MISSING:Could not find the PDF file at '{trimmed}'. It may have been moved, renamed, or deleted.")
        }
        ErrorKind::PermissionDenied => {
            format!("PERMISSION:LockIn does not have permission to read '{trimmed}'.")
        }
        _ => format!("READ_ERROR:Could not open '{trimmed}': {err}"),
    })?;

    // Basic PDF signature check (%PDF-)
    if bytes.len() < 5 || !bytes[..bytes.len().min(1024)].windows(5).any(|w| w == b"%PDF-") {
        return Err("INVALID_PDF:This file does not appear to be a valid PDF document.".into());
    }

    Ok(IpcResponse::new(bytes))
}

#[tauri::command]
pub fn attach_pdf_to_task(
    state: State<'_, AppState>,
    task_id: String,
    pdf_path: String,
) -> Result<Task, String> {
    state
        .db
        .attach_pdf_to_task(&task_id, &pdf_path)
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub fn update_pdf_progress(
    state: State<'_, AppState>,
    task_id: String,
    last_page: i64,
    page_goal: Option<i64>,
) -> Result<Task, String> {
    state
        .db
        .update_pdf_progress(&task_id, last_page, page_goal)
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub fn attach_youtube_to_task(
    state: State<'_, AppState>,
    task_id: String,
    youtube_url: String,
    youtube_id: String,
    is_playlist: bool,
    start_seconds: Option<f64>,
) -> Result<Task, String> {
    state
        .db
        .attach_youtube_to_task(&task_id, &youtube_url, &youtube_id, is_playlist, start_seconds)
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub fn update_youtube_progress(
    state: State<'_, AppState>,
    task_id: String,
    last_seconds: f64,
    speed: f64,
) -> Result<Task, String> {
    state
        .db
        .update_youtube_progress(&task_id, last_seconds, speed)
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub fn clear_task_resource(state: State<'_, AppState>, task_id: String) -> Result<Task, String> {
    state
        .db
        .clear_task_resource(&task_id)
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub fn list_notes_for_task(state: State<'_, AppState>, task_id: String) -> Result<Vec<Note>, String> {
    state
        .db
        .list_notes_for_task(&task_id)
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub fn create_note(state: State<'_, AppState>, input: CreateNoteInput) -> Result<Note, String> {
    state.db.create_note(input).map_err(|e| e.to_string())
}

#[tauri::command]
pub fn update_note(state: State<'_, AppState>, input: UpdateNoteInput) -> Result<Note, String> {
    state.db.update_note(input).map_err(|e| e.to_string())
}

#[tauri::command]
pub fn delete_note(state: State<'_, AppState>, id: String) -> Result<(), String> {
    state.db.delete_note(&id).map_err(|e| e.to_string())
}
