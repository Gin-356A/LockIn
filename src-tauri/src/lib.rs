use std::sync::Mutex;
use std::time::Duration;

use chrono::Utc;
use serde::Serialize;
use tauri::{AppHandle, Emitter, Manager};
use tauri_plugin_notification::NotificationExt;

pub mod commands;
pub mod db;
pub mod media_server;
pub mod nudge;
pub mod timer;

use db::Database;
use media_server::MediaServer;
use nudge::{NudgeTracker, DEFAULT_NUDGE_DELAY_MS};
use timer::{CompletedSessionInfo, TickOutcome, TimerEngine, TimerStatus};

pub struct AppState {
    pub db: Database,
    pub timer: Mutex<TimerEngine>,
    pub nudge: Mutex<NudgeTracker>,
    pub media_server_url: String,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct TimerCompletedPayload {
    pub session_id: String,
    pub task_id: String,
    pub mode: String,
    pub completed_phase: String,
    pub next_phase: String,
    pub actual_seconds: u64,
    pub remaining_full_work_seconds: u64,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct NudgeEventPayload {
    pub task_id: String,
    pub task_title: String,
    pub first_step: String,
}

pub fn emit_completion_effects(app: &AppHandle, db: &Database, info: &CompletedSessionInfo) {
    let _ = db.finish_session(
        &info.session_id,
        "completed",
        info.actual_seconds as i64,
        None,
        info.sleep_detected_seconds as i64,
        info.sleep_counted,
    );

    let payload = TimerCompletedPayload {
        session_id: info.session_id.clone(),
        task_id: info.task_id.clone(),
        mode: info.mode.clone(),
        completed_phase: info.completed_phase.as_str().to_string(),
        next_phase: info.next_phase.as_str().to_string(),
        actual_seconds: info.actual_seconds,
        remaining_full_work_seconds: info.remaining_full_work_seconds,
    };
    let _ = app.emit("timer:completed", payload);

    let (title, body) = if info.mode == "five_min" {
        (
            "5 minutes done!".to_string(),
            "You started — continue for the remaining focus time or take a break.".to_string(),
        )
    } else {
        (
            format!("{} complete", info.completed_phase.label()),
            format!("Ready for {}.", info.next_phase.label()),
        )
    };
    let _ = app.notification().builder().title(title).body(body).show();
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_notification::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_opener::init())
        .setup(|app| {
            let app_dir = app
                .path()
                .app_data_dir()
                .expect("Failed to resolve app data directory");
            let db_path = app_dir.join("lockin.db");
            let db = Database::open(&db_path).expect("Failed to open SQLite database");
            let settings = db.get_timer_settings().unwrap_or_default();
            let timer = Mutex::new(TimerEngine::new(settings));
            let nudge = Mutex::new(NudgeTracker::new(DEFAULT_NUDGE_DELAY_MS));
            let media_server = MediaServer::start()
                .expect("Failed to start local YouTube media server");

            app.manage(AppState {
                db,
                timer,
                nudge,
                media_server_url: media_server.base_url,
            });

            // Background Rust timer & 10-minute nudge loop: accurate across minimize & sleep.
            let handle = app.handle().clone();
            std::thread::spawn(move || loop {
                std::thread::sleep(Duration::from_millis(500));
                let state = handle.state::<AppState>();
                let now_ms = Utc::now().timestamp_millis();

                let (is_active, outcome, snap_to_emit) = {
                    let Ok(mut engine) = state.timer.lock() else {
                        continue;
                    };
                    let active = engine.status() != TimerStatus::Idle;
                    if engine.status() != TimerStatus::Running {
                        (active, TickOutcome::NoChange, None)
                    } else {
                        let outcome = engine.tick(now_ms);
                        let snap = engine.snapshot(now_ms);
                        (true, outcome, Some(snap))
                    }
                };

                if let TickOutcome::Completed(ref info) = outcome {
                    emit_completion_effects(&handle, &state.db, info);
                }

                if let Some(snap) = snap_to_emit {
                    let _ = handle.emit("timer:state", snap);
                }

                // Check 10-minute start nudge (sends at most one reminder per picked task)
                let fired_nudge = state
                    .nudge
                    .lock()
                    .ok()
                    .and_then(|mut tracker| tracker.poll(now_ms, is_active));

                if let Some(nudge_info) = fired_nudge {
                    let _ = handle.emit(
                        "nudge:reminder",
                        NudgeEventPayload {
                            task_id: nudge_info.task_id.clone(),
                            task_title: nudge_info.task_title.clone(),
                            first_step: nudge_info.first_step.clone(),
                        },
                    );
                    let _ = handle
                        .notification()
                        .builder()
                        .title(format!("Ready to start '{}'?", nudge_info.task_title))
                        .body(format!(
                            "First step: {} — even just 5 minutes counts.",
                            nudge_info.first_step
                        ))
                        .show();
                }
            });

            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            commands::get_platform_info,
            commands::get_today_date,
            commands::list_tasks,
            commands::create_task,
            commands::update_task,
            commands::set_task_focus,
            commands::toggle_task_complete,
            commands::delete_task,
            commands::get_rollover_candidates,
            commands::resolve_rollover,
            commands::get_timer_settings,
            commands::save_timer_settings,
            commands::get_sound_settings,
            commands::save_sound_settings,
            commands::get_timer_state,
            commands::start_focus_session,
            commands::pause_timer,
            commands::resume_timer,
            commands::stop_timer_early,
            commands::resolve_sleep,
            commands::set_timer_phase,
            commands::list_recent_sessions,
            commands::get_media_server_url,
            commands::read_pdf_file,
            commands::attach_pdf_to_task,
            commands::update_pdf_progress,
            commands::attach_youtube_to_task,
            commands::update_youtube_progress,
            commands::clear_task_resource,
            commands::list_notes_for_task,
            commands::create_note,
            commands::update_note,
            commands::delete_note,
            commands::arm_start_nudge,
            commands::list_parking_lot_items,
            commands::add_parking_lot_item,
            commands::update_parking_lot_item,
            commands::set_parking_lot_reviewed,
            commands::convert_parking_lot_to_task,
            commands::delete_parking_lot_item,
            commands::get_daily_review_stats,
        ])
        .run(tauri::generate_context!())
        .expect("error while running LockIn");
}
