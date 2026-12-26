use std::collections::HashMap;

use chrono::{DateTime, Duration, Local, NaiveDate, Utc};
use rusqlite::{params, Row};
use uuid::Uuid;

use super::models::{
    DailyReviewStats, DayFocusSummary, FocusSession, QuitReasonCount, StudyRoundLogItem,
};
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

    pub fn get_daily_review_stats(&self, today: &str) -> Result<DailyReviewStats, DbError> {
        let today_naive = NaiveDate::parse_from_str(today, "%Y-%m-%d")
            .map_err(|e| DbError::Validation(format!("Invalid date '{today}': {e}")))?;

        let mut last_7_dates = Vec::with_capacity(7);
        for offset in (0..7).rev() {
            let d = today_naive - Duration::days(offset);
            last_7_dates.push(d.format("%Y-%m-%d").to_string());
        }

        let mut day_focus_map: HashMap<String, (i64, i64)> = HashMap::new();
        for d in &last_7_dates {
            day_focus_map.insert(d.clone(), (0, 0));
        }

        let mut total_lifetime_focus_seconds: i64 = 0;
        let mut today_focus_seconds: i64 = 0;
        let mut today_completed_sessions: i64 = 0;
        let mut today_early_quits: i64 = 0;
        let mut reason_counts: HashMap<String, i64> = HashMap::new();

        self.with_conn(|conn| {
            let mut stmt = conn.prepare(
                "SELECT phase, status, actual_seconds, started_at, quit_reason
                 FROM focus_sessions
                 WHERE phase = 'work' AND status IN ('completed', 'quit_early')",
            )?;
            let rows = stmt.query_map([], |row| {
                Ok((
                    row.get::<_, String>(1)?,
                    row.get::<_, i64>(2)?,
                    row.get::<_, i64>(3)?,
                    row.get::<_, Option<String>>(4)?,
                ))
            })?;

            for row in rows {
                let (status, actual_seconds, started_at, quit_reason) = row?;
                let secs = actual_seconds.max(0);
                total_lifetime_focus_seconds += secs;

                let day_str = DateTime::from_timestamp_millis(started_at)
                    .map(|dt| dt.with_timezone(&Local).format("%Y-%m-%d").to_string())
                    .unwrap_or_default();

                if let Some(entry) = day_focus_map.get_mut(&day_str) {
                    entry.0 += secs;
                    if status == "completed" {
                        entry.1 += 1;
                    }
                }

                if day_str == today {
                    today_focus_seconds += secs;
                    if status == "completed" {
                        today_completed_sessions += 1;
                    } else if status == "quit_early" {
                        today_early_quits += 1;
                        let label = quit_reason
                            .map(|r| r.trim().to_string())
                            .filter(|r| !r.is_empty())
                            .unwrap_or_else(|| "Unspecified".to_string());
                        *reason_counts.entry(label).or_insert(0) += 1;
                    }
                }
            }

            Ok(())
        })?;

        let today_tasks_done: i64 = self.with_conn(|conn| {
            let mut stmt = conn.prepare(
                "SELECT completed_at FROM tasks WHERE status = 'done' AND completed_at IS NOT NULL",
            )?;
            let rows = stmt.query_map([], |r| r.get::<_, i64>(0))?;
            let mut count = 0;
            for item in rows {
                let ts = item?;
                let day_str = DateTime::from_timestamp_millis(ts)
                    .map(|dt| dt.with_timezone(&Local).format("%Y-%m-%d").to_string())
                    .unwrap_or_default();
                if day_str == today {
                    count += 1;
                }
            }
            Ok(count)
        })?;

        let mut today_quit_reasons: Vec<QuitReasonCount> = reason_counts
            .into_iter()
            .map(|(reason, count)| QuitReasonCount { reason, count })
            .collect();
        today_quit_reasons.sort_by(|a, b| b.count.cmp(&a.count).then_with(|| a.reason.cmp(&b.reason)));

        let last_7_days: Vec<DayFocusSummary> = last_7_dates
            .into_iter()
            .map(|date| {
                let (focus_seconds, completed_sessions) =
                    day_focus_map.get(&date).copied().unwrap_or((0, 0));
                DayFocusSummary {
                    date,
                    focus_seconds,
                    completed_sessions,
                }
            })
            .collect();

        let recent_rounds: Vec<StudyRoundLogItem> = self.with_conn(|conn| {
            let mut stmt = conn.prepare(
                "SELECT s.id, s.task_id, COALESCE(t.title, 'Deleted task') AS task_title,
                        s.mode, s.round_number, s.planned_seconds, s.actual_seconds,
                        s.started_at, s.ended_at, s.status, s.quit_reason
                 FROM focus_sessions s
                 LEFT JOIN tasks t ON t.id = s.task_id
                 WHERE s.phase = 'work' AND s.status IN ('completed', 'quit_early')
                 ORDER BY s.started_at DESC
                 LIMIT 40",
            )?;
            let rows = stmt.query_map([], |row| {
                Ok(StudyRoundLogItem {
                    id: row.get(0)?,
                    task_id: row.get(1)?,
                    task_title: row.get(2)?,
                    mode: row.get(3)?,
                    round_number: row.get(4)?,
                    planned_seconds: row.get(5)?,
                    actual_seconds: row.get(6)?,
                    started_at: row.get(7)?,
                    ended_at: row.get(8)?,
                    status: row.get(9)?,
                    quit_reason: row.get(10)?,
                })
            })?;
            let mut rounds = Vec::new();
            for item in rows {
                rounds.push(item?);
            }
            Ok(rounds)
        })?;

        Ok(DailyReviewStats {
            today_date: today.to_string(),
            total_lifetime_focus_seconds,
            today_focus_seconds,
            today_completed_sessions,
            today_tasks_done,
            today_early_quits,
            today_quit_reasons,
            last_7_days,
            recent_rounds,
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
                    deadline: None,
                    resource_type: None,
                    pdf_path: None,
                    pdf_paths: None,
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

    #[test]
    fn daily_review_aggregates_lifetime_hours_today_and_7_day_chart() {
        let db = Database::open_in_memory().unwrap();
        let today = Local::now().format("%Y-%m-%d").to_string();
        let now_ms = Utc::now().timestamp_millis();

        let task = db
            .create_task(
                CreateTaskInput {
                    title: "Study Algorithms".into(),
                    first_step: "Open chapter 3".into(),
                    focus_today: Some(true),
                    deadline: None,
                    resource_type: None,
                    pdf_path: None,
                    pdf_paths: None,
                    youtube_url: None,
                },
                &today,
            )
            .unwrap();
        db.toggle_task_complete(&task.id).unwrap();

        let s1 = db
            .create_session(&task.id, "pomodoro", "work", 1, 1500, now_ms)
            .unwrap();
        db.finish_session(&s1.id, "completed", 1500, None, 0, None)
            .unwrap();

        let s2 = db
            .create_session(&task.id, "pomodoro", "work", 2, 1500, now_ms)
            .unwrap();
        db.finish_session(&s2.id, "quit_early", 300, Some("Interrupted"), 0, None)
            .unwrap();

        // Break sessions should not count toward study hours
        let b1 = db
            .create_session(&task.id, "pomodoro", "short_break", 1, 300, now_ms)
            .unwrap();
        db.finish_session(&b1.id, "completed", 300, None, 0, None)
            .unwrap();

        let stats = db.get_daily_review_stats(&today).unwrap();
        assert_eq!(stats.total_lifetime_focus_seconds, 1800);
        assert_eq!(stats.today_focus_seconds, 1800);
        assert_eq!(stats.today_completed_sessions, 1);
        assert_eq!(stats.today_tasks_done, 1);
        assert_eq!(stats.today_early_quits, 1);
        assert_eq!(stats.today_quit_reasons.len(), 1);
        assert_eq!(stats.today_quit_reasons[0].reason, "Interrupted");
        assert_eq!(stats.last_7_days.len(), 7);
        assert_eq!(stats.last_7_days[6].focus_seconds, 1800);
        assert_eq!(stats.recent_rounds.len(), 2);
        assert_eq!(stats.recent_rounds[0].task_title, "Study Algorithms");
    }

    #[test]
    fn recent_rounds_log_orders_newest_first_and_excludes_breaks_and_running() {
        let db = Database::open_in_memory().unwrap();
        let today = Local::now().format("%Y-%m-%d").to_string();
        let base_ms = Utc::now().timestamp_millis() - 10_000;

        let t1 = db
            .create_task(
                CreateTaskInput {
                    title: "OS Chapter 4".into(),
                    first_step: "Open PDF".into(),
                    focus_today: Some(true),
                    deadline: None,
                    resource_type: None,
                    pdf_path: None,
                    pdf_paths: None,
                    youtube_url: None,
                },
                &today,
            )
            .unwrap();
        let t2 = db
            .create_task(
                CreateTaskInput {
                    title: "Linear Algebra".into(),
                    first_step: "Solve Q1".into(),
                    focus_today: Some(false),
                    deadline: None,
                    resource_type: None,
                    pdf_path: None,
                    pdf_paths: None,
                    youtube_url: None,
                },
                &today,
            )
            .unwrap();

        let r1 = db
            .create_session(&t1.id, "five_min", "work", 1, 300, base_ms)
            .unwrap();
        db.finish_session(&r1.id, "completed", 300, None, 0, None)
            .unwrap();

        let r2 = db
            .create_session(&t2.id, "pomodoro", "work", 1, 1500, base_ms + 5000)
            .unwrap();
        db.finish_session(&r2.id, "quit_early", 600, Some("Fatigue"), 0, None)
            .unwrap();

        // Still-running session and break session must NOT appear in the finished round log
        let _running = db
            .create_session(&t1.id, "pomodoro", "work", 2, 1500, base_ms + 7000)
            .unwrap();
        let brk = db
            .create_session(&t1.id, "pomodoro", "short_break", 1, 300, base_ms + 6000)
            .unwrap();
        db.finish_session(&brk.id, "completed", 300, None, 0, None)
            .unwrap();

        let stats = db.get_daily_review_stats(&today).unwrap();
        assert_eq!(stats.recent_rounds.len(), 2);

        // Newest first (r2 then r1)
        assert_eq!(stats.recent_rounds[0].id, r2.id);
        assert_eq!(stats.recent_rounds[0].task_title, "Linear Algebra");
        assert_eq!(stats.recent_rounds[0].status, "quit_early");
        assert_eq!(stats.recent_rounds[0].actual_seconds, 600);
        assert_eq!(stats.recent_rounds[0].planned_seconds, 1500);
        assert_eq!(stats.recent_rounds[0].quit_reason.as_deref(), Some("Fatigue"));

        assert_eq!(stats.recent_rounds[1].id, r1.id);
        assert_eq!(stats.recent_rounds[1].task_title, "OS Chapter 4");
        assert_eq!(stats.recent_rounds[1].mode, "five_min");
        assert_eq!(stats.recent_rounds[1].status, "completed");
    }
}
