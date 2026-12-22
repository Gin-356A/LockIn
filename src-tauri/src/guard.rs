//! Distraction Guard:
//! 1. Process-list monitor (`sysinfo`) — works honestly on Ubuntu Wayland and Windows
//!    without faking active-window detection. Never closes apps automatically.
//! 2. Local-only HTTP API (`127.0.0.1:47821`) for the Chrome & Firefox MV3 extension,
//!    protected by a secret pairing token and strict Origin checks.

use std::collections::HashSet;
use std::sync::{Arc, Mutex};
use std::thread;

use chrono::Utc;
use serde::Serialize;
use sysinfo::{ProcessRefreshKind, ProcessesToUpdate, System};
use tauri::{AppHandle, Manager};
use tiny_http::{Header, Method, Response, Server};

use crate::timer::{TimerPhase, TimerStatus};
use crate::AppState;

pub const DEFAULT_GUARD_PORT: u16 = 47821;

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct GuardStatusResponse {
    pub active_work_session: bool,
    pub task_title: Option<String>,
    pub remaining_seconds: u64,
    pub blocked_domains: Vec<String>,
}

/// Checks whether a running OS process name matches a user's blocked app entry.
pub fn process_matches_blocked(process_name: &str, blocked_app: &str) -> bool {
    let proc_lower = process_name.trim().to_lowercase();
    let proc_norm = proc_lower.strip_suffix(".exe").unwrap_or(&proc_lower);

    let target_lower = blocked_app.trim().to_lowercase();
    let target = target_lower.strip_suffix(".exe").unwrap_or(&target_lower);

    if target.is_empty() || proc_norm.is_empty() {
        return false;
    }

    proc_norm == target
        || proc_norm.starts_with(&format!("{target}-"))
        || proc_norm.starts_with(&format!("{target}_"))
        || (target.len() >= 4 && proc_norm.contains(target))
}

/// Scans running processes and returns any enabled blocked app names currently running.
pub fn detect_running_blocked_apps(
    sys: &mut System,
    blocked_apps: &[String],
) -> Vec<String> {
    if blocked_apps.is_empty() {
        return Vec::new();
    }
    sys.refresh_processes_specifics(
        ProcessesToUpdate::All,
        true,
        ProcessRefreshKind::nothing(),
    );

    let mut found = Vec::new();
    let mut seen = HashSet::new();

    for process in sys.processes().values() {
        let name = process.name().to_string_lossy();
        for blocked in blocked_apps {
            if !seen.contains(blocked) && process_matches_blocked(&name, blocked) {
                seen.insert(blocked.clone());
                found.push(blocked.clone());
            }
        }
    }
    found.sort();
    found
}

/// Validates Origin header so arbitrary websites cannot query LockIn's localhost guard API.
pub fn is_allowed_extension_origin(origin: Option<&str>) -> bool {
    match origin {
        None => true, // Extension service workers or non-browser local checks
        Some(o) => {
            o.starts_with("chrome-extension://") || o.starts_with("moz-extension://")
        }
    }
}

pub struct GuardState {
    pub snoozed_apps_for_session: Mutex<HashSet<String>>,
    pub last_session_id: Mutex<Option<String>>,
    pub endpoint_url: String,
}

impl GuardState {
    pub fn new(endpoint_url: String) -> Self {
        Self {
            snoozed_apps_for_session: Mutex::new(HashSet::new()),
            last_session_id: Mutex::new(None),
            endpoint_url,
        }
    }

    pub fn snooze_app(&self, app_name: &str) {
        if let Ok(mut set) = self.snoozed_apps_for_session.lock() {
            set.insert(app_name.to_lowercase());
        }
    }

    pub fn reset_if_new_session(&self, current_session_id: Option<&str>) {
        if let Ok(mut last) = self.last_session_id.lock() {
            if last.as_deref() != current_session_id {
                *last = current_session_id.map(ToString::to_string);
                if let Ok(mut set) = self.snoozed_apps_for_session.lock() {
                    set.clear();
                }
            }
        }
    }

    pub fn is_snoozed(&self, app_name: &str) -> bool {
        self.snoozed_apps_for_session
            .lock()
            .map(|s| s.contains(&app_name.to_lowercase()))
            .unwrap_or(false)
    }
}

fn add_cors_headers(resp: &mut Response<std::io::Cursor<Vec<u8>>>, origin: Option<&str>) {
    if let Some(o) = origin {
        if is_allowed_extension_origin(Some(o)) {
            if let Ok(h) = Header::from_bytes(&b"Access-Control-Allow-Origin"[..], o.as_bytes()) {
                resp.add_header(h);
            }
        }
    }
    if let Ok(h) = Header::from_bytes(
        &b"Access-Control-Allow-Headers"[..],
        &b"X-LockIn-Token, Content-Type"[..],
    ) {
        resp.add_header(h);
    }
    if let Ok(h) = Header::from_bytes(&b"Access-Control-Allow-Methods"[..], &b"GET, OPTIONS"[..]) {
        resp.add_header(h);
    }
    if let Ok(h) = Header::from_bytes(&b"Cache-Control"[..], &b"no-store"[..]) {
        resp.add_header(h);
    }
}

/// Starts the local-only extension bridge server strictly bound to `127.0.0.1`.
pub fn start_guard_server(app: AppHandle) -> Result<String, String> {
    let server = Server::http(("127.0.0.1", DEFAULT_GUARD_PORT))
        .or_else(|_| Server::http("127.0.0.1:0"))
        .map_err(|e| format!("Failed to bind local distraction guard server: {e}"))?;

    let port = server
        .server_addr()
        .to_ip()
        .map(|a| a.port())
        .ok_or_else(|| "Failed to inspect guard server port".to_string())?;
    let base_url = format!("http://127.0.0.1:{port}");

    let server = Arc::new(server);
    let server_clone = Arc::clone(&server);

    thread::spawn(move || {
        for request in server_clone.incoming_requests() {
            let origin = request
                .headers()
                .iter()
                .find(|h| h.field.as_str().as_str().eq_ignore_ascii_case("origin"))
                .map(|h| h.value.as_str().to_string());

            if !is_allowed_extension_origin(origin.as_deref()) {
                let resp = Response::from_string("Forbidden origin").with_status_code(403);
                let _ = request.respond(resp);
                continue;
            }

            if request.method() == &Method::Options {
                let mut resp = Response::from_string("");
                add_cors_headers(&mut resp, origin.as_deref());
                let _ = request.respond(resp);
                continue;
            }

            let path = request.url().split('?').next().unwrap_or("/");
            if path != "/v1/guard-status" {
                let mut resp = Response::from_string("Not found").with_status_code(404);
                add_cors_headers(&mut resp, origin.as_deref());
                let _ = request.respond(resp);
                continue;
            }

            let provided_token = request
                .headers()
                .iter()
                .find(|h| {
                    h.field
                        .as_str()
                        .as_str()
                        .eq_ignore_ascii_case("x-lockin-token")
                })
                .map(|h| h.value.as_str().trim().to_string());

            let state = app.state::<AppState>();
            let expected_token = state.db.get_or_create_pairing_token().unwrap_or_default();

            if provided_token.as_deref() != Some(expected_token.as_str()) || expected_token.is_empty()
            {
                let mut resp = Response::from_string(r#"{"error":"unauthorized"}"#)
                    .with_status_code(401);
                if let Ok(h) = Header::from_bytes(&b"Content-Type"[..], &b"application/json"[..]) {
                    resp.add_header(h);
                }
                add_cors_headers(&mut resp, origin.as_deref());
                let _ = request.respond(resp);
                continue;
            }

            let snap = state
                .timer
                .lock()
                .ok()
                .map(|t| t.snapshot(Utc::now().timestamp_millis()));

            let (active_work_session, task_title, remaining_seconds) = match snap {
                Some(s) if s.status == TimerStatus::Running && s.phase == TimerPhase::Work => {
                    let title = s
                        .task_id
                        .as_deref()
                        .and_then(|id| state.db.get_task(id).ok())
                        .map(|t| t.title);
                    (true, title, s.remaining_seconds)
                }
                Some(s) => (false, None, s.remaining_seconds),
                None => (false, None, 0),
            };

            let blocked_domains = state
                .db
                .list_enabled_blocked_values("website")
                .unwrap_or_default();

            let payload = GuardStatusResponse {
                active_work_session,
                task_title,
                remaining_seconds,
                blocked_domains,
            };

            let body = serde_json::to_string(&payload).unwrap_or_else(|_| "{}".to_string());
            let mut resp = Response::from_string(body);
            if let Ok(h) = Header::from_bytes(&b"Content-Type"[..], &b"application/json"[..]) {
                resp.add_header(h);
            }
            add_cors_headers(&mut resp, origin.as_deref());
            let _ = request.respond(resp);
        }
    });

    Ok(base_url)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn matches_process_names_across_linux_and_windows() {
        assert!(process_matches_blocked("Discord.exe", "discord"));
        assert!(process_matches_blocked("discord", "discord"));
        assert!(process_matches_blocked("steamwebhelper", "steam"));
        assert!(!process_matches_blocked("code", "discord"));
        assert!(!process_matches_blocked("firefox", "steam"));
    }

    #[test]
    fn origin_check_blocks_random_websites() {
        assert!(is_allowed_extension_origin(None));
        assert!(is_allowed_extension_origin(Some(
            "chrome-extension://abcdefghijklmnop"
        )));
        assert!(is_allowed_extension_origin(Some(
            "moz-extension://1234-5678"
        )));
        assert!(!is_allowed_extension_origin(Some("https://evil.example.com")));
        assert!(!is_allowed_extension_origin(Some("http://localhost:3000")));
    }
}
