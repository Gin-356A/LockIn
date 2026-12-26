use std::io::ErrorKind;

use chrono::Utc;
use serde::Serialize;
use tauri::{ipc::Response as IpcResponse, AppHandle, Emitter, State};
use tauri_plugin_autostart::ManagerExt as AutostartManagerExt;

use crate::db::models::{
    AppPreferences, BlockedItem, CreateNoteInput, CreateStudyPlanInput, CreateTaskInput,
    DailyReviewStats, FocusSession, Note, ParkingLotItem, SoundSettings, StudyPlanWithTopics,
    StudyTopic, Task, TimerSettings, UpdateNoteInput, UpdateStudyPlanInput, UpdateTaskInput,
};
use crate::db::tasks::today_date_string;
use crate::timer::{TickOutcome, TimerPhase, TimerSnapshot, TimerStatus};
use crate::tray::update_tray_status;
use crate::{
    emit_completion_effects, try_register_global_shortcut, AppState, ShortcutRegistrationStatus,
};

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
    let created = state
        .db
        .create_task(input, &today)
        .map_err(|e| e.to_string())?;
    if created.focus_date.as_deref() == Some(today.as_str()) {
        if let Ok(mut nudge) = state.nudge.lock() {
            nudge.arm(
                created.id.clone(),
                created.title.clone(),
                created.first_step.clone(),
                Utc::now().timestamp_millis(),
            );
        }
    }
    Ok(created)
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
    let updated = state
        .db
        .set_task_focus(&id, pick_for_today, &today)
        .map_err(|e| e.to_string())?;

    if let Ok(mut nudge) = state.nudge.lock() {
        if pick_for_today && updated.status == "todo" {
            nudge.arm(
                updated.id.clone(),
                updated.title.clone(),
                updated.first_step.clone(),
                Utc::now().timestamp_millis(),
            );
        } else {
            nudge.cancel_if_task(&updated.id);
        }
    }

    Ok(updated)
}

#[tauri::command]
pub fn toggle_task_complete(state: State<'_, AppState>, id: String) -> Result<Task, String> {
    let updated = state
        .db
        .toggle_task_complete(&id)
        .map_err(|e| e.to_string())?;
    if updated.status == "done" {
        if let Ok(mut nudge) = state.nudge.lock() {
            nudge.cancel_if_task(&updated.id);
        }
    }
    Ok(updated)
}

#[tauri::command]
pub fn delete_task(app: AppHandle, state: State<'_, AppState>, id: String) -> Result<(), String> {
    if let Ok(mut nudge) = state.nudge.lock() {
        nudge.cancel_if_task(&id);
    }
    state.db.delete_task(&id).map_err(|e| e.to_string())?;
    let reset_snap = {
        let mut timer = state.timer.lock().map_err(|_| "Timer lock poisoned")?;
        if timer.reset_if_task(&id) {
            Some(timer.snapshot(Utc::now().timestamp_millis()))
        } else {
            None
        }
    };
    if let Some(snap) = reset_snap {
        let _ = app.emit("timer:state", snap.clone());
        update_tray_status(&app, &snap);
    }
    Ok(())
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
    if timer.status() != TimerStatus::Idle {
        return Err("A focus session is already active. Pause or stop it first.".into());
    }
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
    if let Ok(mut nudge) = state.nudge.lock() {
        nudge.cancel();
    }
    let _ = app.emit("timer:state", snap.clone());
    update_tray_status(&app, &snap);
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
    update_tray_status(&app, &snap);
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
    update_tray_status(&app, &snap);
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
    update_tray_status(&app, &snap);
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
    update_tray_status(&app, &snap);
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
pub fn add_task_pdfs(
    state: State<'_, AppState>,
    task_id: String,
    pdf_paths: Vec<String>,
) -> Result<Task, String> {
    state
        .db
        .add_task_pdfs(&task_id, &pdf_paths)
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub fn remove_task_pdf(
    state: State<'_, AppState>,
    task_id: String,
    pdf_id: String,
) -> Result<Task, String> {
    state
        .db
        .remove_task_pdf(&task_id, &pdf_id)
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub fn update_task_pdf_progress(
    state: State<'_, AppState>,
    task_id: String,
    pdf_id: String,
    last_page: i64,
    page_goal: Option<i64>,
) -> Result<Task, String> {
    state
        .db
        .update_task_pdf_progress(&task_id, &pdf_id, last_page, page_goal)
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

#[tauri::command]
pub fn arm_start_nudge(state: State<'_, AppState>, task_id: String) -> Result<(), String> {
    let task = state.db.get_task(&task_id).map_err(|e| e.to_string())?;
    if task.status != "todo" {
        return Ok(());
    }
    if let Ok(mut nudge) = state.nudge.lock() {
        nudge.arm(
            task.id,
            task.title,
            task.first_step,
            Utc::now().timestamp_millis(),
        );
    }
    Ok(())
}

#[tauri::command]
pub fn list_parking_lot_items(state: State<'_, AppState>) -> Result<Vec<ParkingLotItem>, String> {
    state.db.list_parking_lot_items().map_err(|e| e.to_string())
}

#[tauri::command]
pub fn add_parking_lot_item(
    state: State<'_, AppState>,
    content: String,
    session_id: Option<String>,
) -> Result<ParkingLotItem, String> {
    state
        .db
        .add_parking_lot_item(&content, session_id.as_deref())
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub fn update_parking_lot_item(
    state: State<'_, AppState>,
    id: String,
    content: String,
) -> Result<ParkingLotItem, String> {
    state
        .db
        .update_parking_lot_item(&id, &content)
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub fn set_parking_lot_reviewed(
    state: State<'_, AppState>,
    id: String,
    reviewed: bool,
) -> Result<ParkingLotItem, String> {
    state
        .db
        .set_parking_lot_reviewed(&id, reviewed)
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub fn convert_parking_lot_to_task(
    state: State<'_, AppState>,
    item_id: String,
    first_step: String,
) -> Result<Task, String> {
    let item = state
        .db
        .get_parking_lot_item(&item_id)
        .map_err(|e| e.to_string())?;
    let today = today_date_string();
    let created = state
        .db
        .create_task(
            CreateTaskInput {
                title: item.content,
                first_step,
                focus_today: Some(false),
                deadline: None,
                resource_type: None,
                pdf_path: None,
                pdf_paths: None,
                youtube_url: None,
            },
            &today,
        )
        .map_err(|e| e.to_string())?;

    state
        .db
        .mark_parking_lot_converted(&item_id, &created.id)
        .map_err(|e| e.to_string())?;
    Ok(created)
}

#[tauri::command]
pub fn delete_parking_lot_item(state: State<'_, AppState>, id: String) -> Result<(), String> {
    state
        .db
        .delete_parking_lot_item(&id)
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub fn get_daily_review_stats(state: State<'_, AppState>) -> Result<DailyReviewStats, String> {
    let today = today_date_string();
    state
        .db
        .get_daily_review_stats(&today)
        .map_err(|e| e.to_string())
}

// --- Stage 4: Distraction Guard, Settings, Autostart, Shortcuts, Export/Delete ---

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct GuardConnectionInfo {
    pub endpoint_url: String,
    pub pairing_token: String,
}

#[tauri::command]
pub fn list_blocked_items(state: State<'_, AppState>) -> Result<Vec<BlockedItem>, String> {
    state.db.list_blocked_items().map_err(|e| e.to_string())
}

#[tauri::command]
pub fn add_blocked_item(
    state: State<'_, AppState>,
    kind: String,
    value: String,
) -> Result<BlockedItem, String> {
    state
        .db
        .add_blocked_item(&kind, &value)
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub fn toggle_blocked_item(
    state: State<'_, AppState>,
    id: String,
    enabled: bool,
) -> Result<BlockedItem, String> {
    state
        .db
        .toggle_blocked_item(&id, enabled)
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub fn delete_blocked_item(state: State<'_, AppState>, id: String) -> Result<(), String> {
    state.db.delete_blocked_item(&id).map_err(|e| e.to_string())
}

#[tauri::command]
pub fn snooze_blocked_app(state: State<'_, AppState>, app_name: String) {
    state.guard.snooze_app(&app_name);
}

#[tauri::command]
pub fn get_guard_connection_info(
    state: State<'_, AppState>,
) -> Result<GuardConnectionInfo, String> {
    let token = state
        .db
        .get_or_create_pairing_token()
        .map_err(|e| e.to_string())?;
    Ok(GuardConnectionInfo {
        endpoint_url: state.guard.endpoint_url.clone(),
        pairing_token: token,
    })
}

#[tauri::command]
pub fn regenerate_guard_token(state: State<'_, AppState>) -> Result<GuardConnectionInfo, String> {
    let token = state
        .db
        .regenerate_pairing_token()
        .map_err(|e| e.to_string())?;
    Ok(GuardConnectionInfo {
        endpoint_url: state.guard.endpoint_url.clone(),
        pairing_token: token,
    })
}

#[tauri::command]
pub fn get_app_preferences(state: State<'_, AppState>) -> Result<AppPreferences, String> {
    state.db.get_app_preferences().map_err(|e| e.to_string())
}

#[tauri::command]
pub fn save_app_preferences(
    app: AppHandle,
    state: State<'_, AppState>,
    prefs: AppPreferences,
) -> Result<AppPreferences, String> {
    let saved = state
        .db
        .save_app_preferences(&prefs)
        .map_err(|e| e.to_string())?;

    let status = try_register_global_shortcut(&app, &saved.parking_lot_shortcut);
    if let Ok(mut guard) = state.shortcut_status.lock() {
        *guard = status;
    }

    Ok(saved)
}

#[tauri::command]
pub fn get_shortcut_status(
    state: State<'_, AppState>,
) -> Result<ShortcutRegistrationStatus, String> {
    state
        .shortcut_status
        .lock()
        .map(|s| s.clone())
        .map_err(|_| "Shortcut status lock poisoned".to_string())
}

#[tauri::command]
pub fn get_autostart_enabled(app: AppHandle) -> Result<bool, String> {
    app.autolaunch()
        .is_enabled()
        .map_err(|e| format!("Could not read start-on-login state: {e}"))
}

#[tauri::command]
pub fn set_autostart_enabled(app: AppHandle, enabled: bool) -> Result<bool, String> {
    if enabled {
        app.autolaunch()
            .enable()
            .map_err(|e| format!("Could not enable start-on-login: {e}"))?;
    } else {
        app.autolaunch()
            .disable()
            .map_err(|e| format!("Could not disable start-on-login: {e}"))?;
    }
    app.autolaunch()
        .is_enabled()
        .map_err(|e| format!("Could not verify start-on-login state: {e}"))
}

#[tauri::command]
pub fn export_all_data_to_file(
    state: State<'_, AppState>,
    path: String,
) -> Result<String, String> {
    let bundle = state.db.export_all_data().map_err(|e| e.to_string())?;
    let json = serde_json::to_string_pretty(&bundle)
        .map_err(|e| format!("Failed to serialize export JSON: {e}"))?;
    std::fs::write(&path, json).map_err(|e| format!("Failed to write export file: {e}"))?;
    Ok(path)
}

#[tauri::command]
pub fn delete_all_data(app: AppHandle, state: State<'_, AppState>) -> Result<(), String> {
    state.db.delete_all_data().map_err(|e| e.to_string())?;

    // Reset in-memory timer & nudge cleanly
    let default_timer = TimerSettings::default();
    let snap = {
        let mut timer = state.timer.lock().map_err(|_| "Timer lock poisoned")?;
        *timer = crate::timer::TimerEngine::new(default_timer);
        timer.snapshot(Utc::now().timestamp_millis())
    };
    if let Ok(mut nudge) = state.nudge.lock() {
        nudge.cancel();
    }
    let _ = app.emit("timer:state", snap.clone());
    update_tray_status(&app, &snap);
    Ok(())
}

// --- Study Plans (Topics + Deadlines) ---

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SendTopicResult {
    pub task: Task,
    pub added_to_today: bool,
}

#[tauri::command]
pub fn list_study_plans(state: State<'_, AppState>) -> Result<Vec<StudyPlanWithTopics>, String> {
    state.db.list_study_plans().map_err(|e| e.to_string())
}

#[tauri::command]
pub fn create_study_plan(
    state: State<'_, AppState>,
    input: CreateStudyPlanInput,
) -> Result<StudyPlanWithTopics, String> {
    state
        .db
        .create_study_plan(input)
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub fn update_study_plan(
    state: State<'_, AppState>,
    input: UpdateStudyPlanInput,
) -> Result<StudyPlanWithTopics, String> {
    state
        .db
        .update_study_plan(input)
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub fn delete_study_plan(state: State<'_, AppState>, plan_id: String) -> Result<(), String> {
    state
        .db
        .delete_study_plan(&plan_id)
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub fn add_study_topics(
    state: State<'_, AppState>,
    plan_id: String,
    titles: Vec<String>,
) -> Result<StudyPlanWithTopics, String> {
    state
        .db
        .add_study_topics(&plan_id, &titles)
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub fn toggle_study_topic(
    state: State<'_, AppState>,
    topic_id: String,
) -> Result<StudyTopic, String> {
    state
        .db
        .toggle_study_topic(&topic_id)
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub fn set_study_topic_deadline(
    state: State<'_, AppState>,
    topic_id: String,
    deadline: Option<String>,
) -> Result<StudyTopic, String> {
    state
        .db
        .set_study_topic_deadline(&topic_id, deadline.as_deref())
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub fn set_study_topic_dates(
    state: State<'_, AppState>,
    topic_id: String,
    start_date: Option<String>,
    deadline: Option<String>,
) -> Result<StudyTopic, String> {
    state
        .db
        .set_study_topic_dates(&topic_id, start_date.as_deref(), deadline.as_deref())
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub fn delete_study_topic(state: State<'_, AppState>, topic_id: String) -> Result<(), String> {
    state
        .db
        .delete_study_topic(&topic_id)
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub fn send_topic_to_today(
    state: State<'_, AppState>,
    topic_id: String,
    first_step: String,
) -> Result<SendTopicResult, String> {
    let today = today_date_string();
    let (task, added_to_today) = state
        .db
        .send_topic_to_today(&topic_id, &first_step, &today)
        .map_err(|e| e.to_string())?;
    if added_to_today {
        if let Ok(mut nudge) = state.nudge.lock() {
            nudge.arm(
                task.id.clone(),
                task.title.clone(),
                task.first_step.clone(),
                Utc::now().timestamp_millis(),
            );
        }
    }
    Ok(SendTopicResult {
        task,
        added_to_today,
    })
}
