use chrono::Utc;
use rusqlite::{params, Row};
use uuid::Uuid;

use super::models::FocusSession;
use super::{Database, DbError};

fn row_to_session(row: &Row<'_>) -> rusqlite::Result<FocusSession> {
    let sleep_counted_raw: Option<i64> = row.get("sleep_counted")?;
    Ok(FocusSession {
        id: row.get("id")?,
        task_id: row.get("task_id")?,
        mode: row.get("mode")?,
        phase: row.get("phase")?,
        round_number: row.get("round_number")?,
        planned_seconds: row.get("planned_seconds")?,
        actual_seconds: row.get("actual_seconds")?,
        started_at: row.get("started_at")?,
        ended_at: row.get("ended_at")?,
        status: row.get("status")?,
        quit_reason: row.get("quit_reason")?,
        sleep_detected_seconds: row.get("sleep_detected_seconds")?,
        sleep_counted: sleep_counted_raw.map(|v| v != 0),
        pages_start: row.get("pages_start")?,
        pages_end: row.get("pages_end")?,
    })
}

impl Database {
    pub fn create_session(
        &self,
        task_id: &str,
        mode: &str,
        phase: &str,
        round_number: i64,
        planned_seconds: i64,
        started_at_ms: i64,
    ) -> Result<FocusSession, DbError> {
        let id = Uuid::new_v4().to_string();
        self.with_conn(|conn| {
            conn.execute(
                "INSERT INTO focus_sessions (
                    id, task_id, mode, phase, round_number,
                    planned_seconds, actual_seconds, started_at, status
                ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, 0, ?7, 'running')",
                params![id, task_id, mode, phase, round_number, planned_seconds, started_at_ms],
            )?;
            conn.query_row(
                "SELECT * FROM focus_sessions WHERE id = ?1",
                params![id],
                row_to_session,
            )
            .map_err(DbError::from)
        })
    }

    pub fn finish_session(
        &self,
        session_id: &str,
        status: &str,
        actual_seconds: i64,
        quit_reason: Option<&str>,
        sleep_detected_seconds: i64,
        sleep_counted: Option<bool>,
    ) -> Result<FocusSession, DbError> {
        let ended_at = Utc::now().timestamp_millis();
        let sleep_flag: Option<i64> = sleep_counted.map(|b| if b { 1 } else { 0 });

        self.with_conn(|conn| {
            let affected = conn.execute(
                "UPDATE focus_sessions
                 SET status = ?1,
                     actual_seconds = ?2,
                     ended_at = ?3,
                     quit_reason = ?4,
                     sleep_detected_seconds = ?5,
                     sleep_counted = ?6
                 WHERE id = ?7",
                params![
                    status,
                    actual_seconds,
                    ended_at,
                    quit_reason,
                    sleep_detected_seconds,
                    sleep_flag,
                    session_id
                ],
            )?;
            if affected == 0 {
                return Err(DbError::NotFound(format!("Session {session_id} not found")));
            }
            conn.query_row(
                "SELECT * FROM focus_sessions WHERE id = ?1",
                params![session_id],
                row_to_session,
            )
            .map_err(DbError::from)
        })
    }

    pub fn list_recent_sessions(&self, limit: i64) -> Result<Vec<FocusSession>, DbError> {
        self.with_conn(|conn| {
            let mut stmt = conn.prepare(
                "SELECT * FROM focus_sessions ORDER BY started_at DESC LIMIT ?1",
            )?;
            let rows = stmt.query_map(params![limit], row_to_session)?;
            let mut out = Vec::new();
            for row in rows {
                out.push(row?);
            }
            Ok(out)
        })
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::db::models::CreateTaskInput;

    #[test]
    fn session_lifecycle_persists_quit_reason_and_sleep() {
        let db = Database::open_in_memory().unwrap();
        let task = db
            .create_task(
                CreateTaskInput {
                    title: "Study Rust".into(),
                    first_step: "Read chapter 1".into(),
                    focus_today: Some(true),
                    resource_type: None,
                    pdf_path: None,
                    youtube_url: None,
                },
                "2026-12-22",
            )
            .unwrap();

        let session = db
            .create_session(&task.id, "pomodoro", "work", 1, 1500, 1_700_000_000_000)
            .unwrap();
        assert_eq!(session.status, "running");

        let finished = db
            .finish_session(
                &session.id,
                "quit_early",
                420,
                Some("Interrupted"),
                120,
                Some(false),
            )
            .unwrap();

        assert_eq!(finished.status, "quit_early");
        assert_eq!(finished.actual_seconds, 420);
        assert_eq!(finished.quit_reason.as_deref(), Some("Interrupted"));
        assert_eq!(finished.sleep_detected_seconds, 120);
        assert_eq!(finished.sleep_counted, Some(false));
        assert!(finished.ended_at.is_some());
    }
}
