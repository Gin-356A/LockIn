//! System tray icon with live timer status, quick Parking Lot trigger, and Show/Hide.
//!
//! Note for Ubuntu GNOME Wayland:
//! GNOME Shell requires `gnome-shell-extension-appindicator` enabled +
//! `libayatana-appindicator3-dev` (installed by default on standard Ubuntu Desktop).

use std::sync::Mutex;

use tauri::menu::{MenuBuilder, MenuItem};
use tauri::tray::TrayIconBuilder;
use tauri::{AppHandle, Emitter, Manager};

use crate::timer::{TimerSnapshot, TimerStatus};

pub struct TrayState {
    status_item: MenuItem<tauri::Wry>,
    last_label: Mutex<String>,
}

fn format_mmss(total_seconds: u64) -> String {
    let mins = total_seconds / 60;
    let secs = total_seconds % 60;
    format!("{mins:02}:{secs:02}")
}

pub fn status_label_for_snapshot(snap: &TimerSnapshot) -> String {
    match snap.status {
        TimerStatus::Idle => "LockIn — Idle".to_string(),
        TimerStatus::Running => {
            format!("{} · {} left", snap.phase.label(), format_mmss(snap.remaining_seconds))
        }
        TimerStatus::Paused => {
            format!("Paused · {} left", format_mmss(snap.remaining_seconds))
        }
        TimerStatus::AwaitingSleepDecision => "LockIn — Welcome back".to_string(),
    }
}

pub fn setup_tray(app: &AppHandle) -> Result<(), String> {
    let status_item = MenuItem::with_id(app, "status", "LockIn — Idle", false, None::<&str>)
        .map_err(|e| format!("Failed to create tray status item: {e}"))?;
    let show_item = MenuItem::with_id(app, "toggle", "Show / Hide LockIn", true, None::<&str>)
        .map_err(|e| format!("Failed to create tray show item: {e}"))?;
    let park_item = MenuItem::with_id(app, "park", "Park a thought", true, None::<&str>)
        .map_err(|e| format!("Failed to create tray park item: {e}"))?;
    let quit_item = MenuItem::with_id(app, "quit", "Quit LockIn", true, None::<&str>)
        .map_err(|e| format!("Failed to create tray quit item: {e}"))?;

    let menu = MenuBuilder::new(app)
        .item(&status_item)
        .separator()
        .item(&show_item)
        .item(&park_item)
        .separator()
        .item(&quit_item)
        .build()
        .map_err(|e| format!("Failed to build tray menu: {e}"))?;

    let mut builder = TrayIconBuilder::with_id("main-tray")
        .menu(&menu)
        .tooltip("LockIn — Idle")
        .show_menu_on_left_click(true)
        .on_menu_event(|app, event| match event.id().as_ref() {
            "toggle" => {
                if let Some(window) = app.get_webview_window("main") {
                    if window.is_visible().unwrap_or(false) {
                        let _ = window.hide();
                    } else {
                        let _ = window.show();
                        let _ = window.unminimize();
                        let _ = window.set_focus();
                    }
                }
            }
            "park" => {
                if let Some(window) = app.get_webview_window("main") {
                    let _ = window.show();
                    let _ = window.unminimize();
                    let _ = window.set_focus();
                }
                let _ = app.emit("tray:open-parking-lot", ());
            }
            "quit" => {
                app.exit(0);
            }
            _ => {}
        });

    if let Some(icon) = app.default_window_icon() {
        builder = builder.icon(icon.clone());
    }

    builder
        .build(app)
        .map_err(|e| format!("Failed to build tray icon: {e}"))?;

    app.manage(TrayState {
        status_item,
        last_label: Mutex::new("LockIn — Idle".to_string()),
    });

    Ok(())
}

pub fn update_tray_status(app: &AppHandle, snap: &TimerSnapshot) {
    let label = status_label_for_snapshot(snap);
    let Some(tray_state) = app.try_state::<TrayState>() else {
        return;
    };

    if let Ok(mut last) = tray_state.last_label.lock() {
        if *last == label {
            return;
        }
        *last = label.clone();
    }

    let _ = tray_state.status_item.set_text(&label);
    if let Some(tray) = app.tray_by_id("main-tray") {
        let _ = tray.set_tooltip(Some(&label));
    }
}
