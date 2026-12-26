use std::sync::Mutex;
use std::time::Duration;

use chrono::Utc;
use serde::Serialize;
use sysinfo::System;
use tauri::{AppHandle, Emitter, Manager};
use tauri_plugin_autostart::MacosLauncher;
use tauri_plugin_global_shortcut::{GlobalShortcutExt, ShortcutState};
use tauri_plugin_notification::NotificationExt;

pub mod commands;
pub mod db;
pub mod guard;
pub mod media_server;
pub mod nudge;
pub mod timer;
pub mod tray;

use db::Database;
use guard::{detect_running_blocked_apps, start_guard_server, GuardState};
use media_server::MediaServer;
use nudge::{NudgeTracker, DEFAULT_NUDGE_DELAY_MS};
use timer::{CompletedSessionInfo, TickOutcome, TimerEngine, TimerPhase, TimerStatus};
use tray::{setup_tray, update_tray_status};

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ShortcutRegistrationStatus {
    pub registered: bool,
    pub shortcut: String,
    pub is_wayland: bool,
    pub message: String,
}

pub struct AppState {
    pub db: Database,
    pub timer: Mutex<TimerEngine>,
    pub nudge: Mutex<NudgeTracker>,
    pub guard: GuardState,
    pub shortcut_status: Mutex<ShortcutRegistrationStatus>,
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

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct BlockedAppWarningPayload {
    pub apps: Vec<String>,
}

pub fn is_linux_wayland() -> bool {
    cfg!(target_os = "linux")
        && std::env::var("XDG_SESSION_TYPE")
            .map(|v| v.eq_ignore_ascii_case("wayland"))
            .unwrap_or(false)
}

pub fn try_register_global_shortcut(
    app: &AppHandle,
    shortcut_str: &str,
) -> ShortcutRegistrationStatus {
    let wayland = is_linux_wayland();
    let trimmed = shortcut_str.trim().to_string();

    let _ = app.global_shortcut().unregister_all();

    if trimmed.is_empty() {
        return ShortcutRegistrationStatus {
            registered: false,
            shortcut: trimmed,
            is_wayland: wayland,
            message: "No global shortcut set. In-app shortcuts remain active.".into(),
        };
    }

    if wayland {
        return ShortcutRegistrationStatus {
            registered: false,
            shortcut: trimmed,
            is_wayland: true,
            message: "Wayland blocks apps from listening to global shortcuts. Use the Ubuntu Keyboard Custom Shortcut workaround below (`lockin --parking-lot`), or use Ctrl+Shift+P while LockIn is focused.".into(),
        };
    }

    match app.global_shortcut().register(trimmed.as_str()) {
        Ok(()) => ShortcutRegistrationStatus {
            registered: true,
            shortcut: trimmed.clone(),
            is_wayland: false,
            message: format!("Global shortcut '{trimmed}' is active."),
        },
        Err(err) => ShortcutRegistrationStatus {
            registered: false,
            shortcut: trimmed,
            is_wayland: false,
            message: format!(
                "Could not register global shortcut ({err}). Another app may be using it; in-app shortcuts still work."
            ),
        },
    }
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
        .plugin(tauri_plugin_single_instance::init(|app, args, _cwd| {
            if let Some(window) = app.get_webview_window("main") {
                let _ = window.show();
                let _ = window.unminimize();
                let _ = window.set_focus();
            }
            if args.iter().any(|a| a == "--parking-lot") {
                let _ = app.emit("tray:open-parking-lot", ());
            }
        }))
        .plugin(tauri_plugin_autostart::init(
            MacosLauncher::LaunchAgent,
            None,
        ))
        .plugin(
            tauri_plugin_global_shortcut::Builder::new()
                .with_handler(|app, _shortcut, event| {
                    if event.state == ShortcutState::Pressed {
                        if let Some(window) = app.get_webview_window("main") {
                            let _ = window.show();
                            let _ = window.unminimize();
                            let _ = window.set_focus();
                        }
                        let _ = app.emit("tray:open-parking-lot", ());
                    }
                })
                .build(),
        )
        .plugin(tauri_plugin_notification::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_process::init())
        .setup(|app| {
            // Inside Linux AppImages, linuxdeploy overrides GSETTINGS_SCHEMA_DIR so GTK3 on Wayland
            // can't read GNOME's wm button-layout and falls back to close-only ("menu:close").
            // Restore the host's GNOME button-layout (or ":minimize,maximize,close") so maximize works.
            #[cfg(target_os = "linux")]
            {
                use gtk::prelude::GtkSettingsExt;
                if let Some(gtk_settings) = gtk::Settings::default() {
                    let current = gtk_settings
                        .gtk_decoration_layout()
                        .map(|s| s.to_string())
                        .unwrap_or_default();
                    if !current.contains("maximize") {
                        let host_layout = std::process::Command::new("gsettings")
                            .env_remove("GSETTINGS_SCHEMA_DIR")
                            .args(["get", "org.gnome.desktop.wm.preferences", "button-layout"])
                            .output()
                            .ok()
                            .filter(|o| o.status.success())
                            .map(|o| {
                                String::from_utf8_lossy(&o.stdout)
                                    .trim()
                                    .trim_matches('\'')
                                    .to_string()
                            })
                            .filter(|s| s.contains("maximize"))
                            .unwrap_or_else(|| ":minimize,maximize,close".to_string());
                        gtk_settings.set_gtk_decoration_layout(Some(&host_layout));
                    }
                }
            }

            // Enable signed in-app updater whenever release updater config (pubkey + endpoints) is present.
            if app.config().plugins.0.contains_key("updater") {
                app.handle()
                    .plugin(tauri_plugin_updater::Builder::new().build())?;
            }
            let app_dir = app
                .path()
                .app_data_dir()
                .expect("Failed to resolve app data directory");
            let db_path = app_dir.join("lockin.db");
            let db = Database::open(&db_path).expect("Failed to open SQLite database");
            let _ = db.get_or_create_pairing_token();

            let settings = db.get_timer_settings().unwrap_or_default();
            let prefs = db.get_app_preferences().unwrap_or_default();
            let timer = Mutex::new(TimerEngine::new(settings));
            let nudge = Mutex::new(NudgeTracker::new(DEFAULT_NUDGE_DELAY_MS));
            let media_server =
                MediaServer::start().expect("Failed to start local YouTube media server");
            let guard_endpoint = start_guard_server(app.handle().clone())
                .unwrap_or_else(|_| "unavailable".to_string());
            let shortcut_status =
                try_register_global_shortcut(app.handle(), &prefs.parking_lot_shortcut);

            app.manage(AppState {
                db,
                timer,
                nudge,
                guard: GuardState::new(guard_endpoint),
                shortcut_status: Mutex::new(shortcut_status),
                media_server_url: media_server.base_url,
            });

            if let Err(err) = setup_tray(app.handle()) {
                eprintln!("LockIn tray setup skipped: {err}");
            }

            // If launched directly with `--parking-lot`, open quick capture once UI mounts
            if std::env::args().any(|a| a == "--parking-lot") {
                let handle = app.handle().clone();
                std::thread::spawn(move || {
                    std::thread::sleep(Duration::from_millis(800));
                    let _ = handle.emit("tray:open-parking-lot", ());
                });
            }

            // Background Rust loop: sleep-aware timer, tray updates, 10-min nudge, and app guard.
            let handle = app.handle().clone();
            std::thread::spawn(move || {
                let mut sys = System::new();
                let mut tick_count: u64 = 0;

                loop {
                    std::thread::sleep(Duration::from_millis(500));
                    tick_count = tick_count.wrapping_add(1);

                    let state = handle.state::<AppState>();
                    let now_ms = Utc::now().timestamp_millis();

                    let (is_active, is_running_work, active_session_id, outcome, snap_to_emit) = {
                        let Ok(mut engine) = state.timer.lock() else {
                            continue;
                        };
                        let active = engine.status() != TimerStatus::Idle;
                        if engine.status() != TimerStatus::Running {
                            (active, false, None, TickOutcome::NoChange, None)
                        } else {
                            let outcome = engine.tick(now_ms);
                            let snap = engine.snapshot(now_ms);
                            let running_work = snap.status == TimerStatus::Running
                                && snap.phase == TimerPhase::Work;
                            (
                                true,
                                running_work,
                                snap.session_id.clone(),
                                outcome,
                                Some(snap),
                            )
                        }
                    };

                    if let TickOutcome::Completed(ref info) = outcome {
                        emit_completion_effects(&handle, &state.db, info);
                    }

                    if let Some(ref snap) = snap_to_emit {
                        let _ = handle.emit("timer:state", snap.clone());
                        update_tray_status(&handle, snap);
                    }

                    // 10-minute start nudge (at most once per picked task)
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

                    // Distraction Guard: check running blocked apps every ~4s during Work sessions.
                    // Never closes apps automatically — only warns gently.
                    if is_running_work && tick_count % 8 == 0 {
                        state
                            .guard
                            .reset_if_new_session(active_session_id.as_deref());
                        if let Ok(blocked_apps) = state.db.list_enabled_blocked_values("app") {
                            let running = detect_running_blocked_apps(&mut sys, &blocked_apps);
                            let unsnoozed: Vec<String> = running
                                .into_iter()
                                .filter(|a| !state.guard.is_snoozed(a))
                                .collect();
                            if !unsnoozed.is_empty() {
                                let _ = handle.emit(
                                    "guard:app-warning",
                                    BlockedAppWarningPayload {
                                        apps: unsnoozed.clone(),
                                    },
                                );
                            }
                        }
                    }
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
            commands::add_task_pdfs,
            commands::remove_task_pdf,
            commands::update_task_pdf_progress,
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
            commands::list_blocked_items,
            commands::add_blocked_item,
            commands::toggle_blocked_item,
            commands::delete_blocked_item,
            commands::snooze_blocked_app,
            commands::get_guard_connection_info,
            commands::regenerate_guard_token,
            commands::get_app_preferences,
            commands::save_app_preferences,
            commands::get_shortcut_status,
            commands::get_autostart_enabled,
            commands::set_autostart_enabled,
            commands::export_all_data_to_file,
            commands::delete_all_data,
            commands::list_study_plans,
            commands::create_study_plan,
            commands::update_study_plan,
            commands::delete_study_plan,
            commands::add_study_topics,
            commands::toggle_study_topic,
            commands::set_study_topic_deadline,
            commands::set_study_topic_dates,
            commands::delete_study_topic,
            commands::send_topic_to_today,
        ])
        .run(tauri::generate_context!())
        .expect("error while running LockIn");
}
