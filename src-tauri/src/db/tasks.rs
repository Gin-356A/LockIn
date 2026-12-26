use chrono::{Local, Utc};
use rusqlite::{params, OptionalExtension, Row};
use uuid::Uuid;

use super::models::{CreateTaskInput, Task, TaskPdf, UpdateTaskInput};
use super::plans::validate_deadline;
use super::{Database, DbError};

pub const MAX_DAILY_FOCUS_TASKS: i64 = 3;

pub fn today_date_string() -> String {
    Local::now().format("%Y-%m-%d").to_string()
}

fn row_to_task_pdf(row: &Row<'_>) -> rusqlite::Result<TaskPdf> {
    Ok(TaskPdf {
        id: row.get("id")?,
        task_id: row.get("task_id")?,
        path: row.get("path")?,
        last_page: row.get("last_page")?,
        page_goal: row.get("page_goal")?,
        position: row.get("position")?,
        created_at: row.get("created_at")?,
    })
}

fn load_pdfs_for_task(
    conn: &rusqlite::Connection,
    task_id: &str,
) -> Result<Vec<TaskPdf>, DbError> {
    let mut stmt = conn.prepare(
        "SELECT id, task_id, path, last_page, page_goal, position, created_at
         FROM task_pdfs
         WHERE task_id = ?1
         ORDER BY position ASC, created_at ASC",
    )?;
    let rows = stmt.query_map(params![task_id], row_to_task_pdf)?;
    let mut out = Vec::new();
    for item in rows {
        out.push(item?);
    }
    Ok(out)
}

fn sync_primary_pdf_columns(
    conn: &rusqlite::Connection,
    task_id: &str,
    now: i64,
) -> Result<(), DbError> {
    let pdfs = load_pdfs_for_task(conn, task_id)?;
    if let Some(first) = pdfs.first() {
        conn.execute(
            "UPDATE tasks
             SET resource_type = 'pdf',
                 pdf_path = ?1,
                 pdf_last_page = ?2,
                 pdf_page_goal = ?3,
                 updated_at = ?4
             WHERE id = ?5",
            params![first.path, first.last_page, first.page_goal, now, task_id],
        )?;
    } else {
        conn.execute(
            "UPDATE tasks
             SET resource_type = CASE WHEN resource_type = 'pdf' THEN 'none' ELSE resource_type END,
                 pdf_path = NULL,
                 pdf_last_page = 1,
                 pdf_page_goal = NULL,
                 updated_at = ?1
             WHERE id = ?2",
            params![now, task_id],
        )?;
    }
    Ok(())
}

fn normalize_pdf_paths(
    pdf_paths: Option<Vec<String>>,
    single_pdf: Option<String>,
) -> Vec<String> {
    let raw_list = match pdf_paths {
        Some(list) => list,
        None => single_pdf.into_iter().collect(),
    };
    let mut seen = Vec::new();
    for raw in raw_list {
        let trimmed = raw.trim().to_string();
        if !trimmed.is_empty() && !seen.contains(&trimmed) {
            seen.push(trimmed);
        }
    }
    seen
}

fn row_to_task(row: &Row<'_>) -> rusqlite::Result<Task> {
    Ok(Task {
        id: row.get("id")?,
        title: row.get("title")?,
        first_step: row.get("first_step")?,
        status: row.get("status")?,
        focus_date: row.get("focus_date")?,
        deadline: row.get("deadline")?,
        rollover_offered_on: row.get("rollover_offered_on")?,
        resource_type: row.get("resource_type")?,
        pdf_path: row.get("pdf_path")?,
        pdf_last_page: row.get("pdf_last_page")?,
        pdf_page_goal: row.get("pdf_page_goal")?,
        pdfs: Vec::new(),
        youtube_url: row.get("youtube_url")?,
        youtube_id: row.get("youtube_id")?,
        youtube_is_playlist: row.get::<_, i64>("youtube_is_playlist")? != 0,
        youtube_last_seconds: row.get("youtube_last_seconds")?,
        youtube_speed: row.get("youtube_speed")?,
        created_at: row.get("created_at")?,
        updated_at: row.get("updated_at")?,
        completed_at: row.get("completed_at")?,
    })
}

fn validate_task_fields(title: &str, first_step: &str) -> Result<(String, String), DbError> {
    let title = title.trim().to_string();
    let first_step = first_step.trim().to_string();
    if title.is_empty() {
        return Err(DbError::Validation("Task title is required.".into()));
    }
    if first_step.is_empty() {
        return Err(DbError::Validation(
            "A small first step is required so starting feels easy.".into(),
        ));
    }
    Ok((title, first_step))
}

impl Database {
    pub fn list_tasks(&self) -> Result<Vec<Task>, DbError> {
        self.with_conn(|conn| {
            let mut stmt = conn.prepare(
                "SELECT * FROM tasks
                 WHERE status != 'archived'
                 ORDER BY
                   CASE WHEN status = 'todo' THEN 0 ELSE 1 END,
                   created_at DESC",
            )?;
            let rows = stmt.query_map([], row_to_task)?;
            let mut tasks = Vec::new();
            for item in rows {
                let mut task = item?;
                task.pdfs = load_pdfs_for_task(conn, &task.id)?;
                tasks.push(task);
            }
            Ok(tasks)
        })
    }

    pub fn get_task(&self, id: &str) -> Result<Task, DbError> {
        self.with_conn(|conn| {
            let mut task = conn
                .query_row("SELECT * FROM tasks WHERE id = ?1", params![id], row_to_task)
                .optional()?
                .ok_or_else(|| DbError::NotFound(format!("Task {id} not found")))?;
            task.pdfs = load_pdfs_for_task(conn, &task.id)?;
            Ok(task)
        })
    }

    pub fn count_focus_tasks_for_date(&self, date: &str) -> Result<i64, DbError> {
        self.with_conn(|conn| {
            let count: i64 = conn.query_row(
                "SELECT COUNT(*) FROM tasks WHERE focus_date = ?1 AND status != 'archived'",
                params![date],
                |r| r.get(0),
            )?;
            Ok(count)
        })
    }

    pub fn create_task(&self, input: CreateTaskInput, today: &str) -> Result<Task, DbError> {
        let (title, first_step) = validate_task_fields(&input.title, &input.first_step)?;
        let focus_today = input.focus_today.unwrap_or(false);

        if focus_today {
            let current_count = self.count_focus_tasks_for_date(today)?;
            if current_count >= MAX_DAILY_FOCUS_TASKS {
                return Err(DbError::Validation(format!(
                    "You can pick at most {MAX_DAILY_FOCUS_TASKS} focus tasks per day. Unpick one first or save this task for later."
                )));
            }
        }

        let id = Uuid::new_v4().to_string();
        let now = Utc::now().timestamp_millis();
        let focus_date = if focus_today {
            Some(today.to_string())
        } else {
            None
        };
        let deadline = validate_deadline(input.deadline.as_deref())?;
        let resource_type = input.resource_type.unwrap_or_else(|| "none".to_string());
        let pdf_list = if resource_type == "pdf" {
            normalize_pdf_paths(input.pdf_paths, input.pdf_path)
        } else {
            Vec::new()
        };
        let primary_pdf = pdf_list.first().cloned();

        self.with_conn(|conn| {
            conn.execute(
                "INSERT INTO tasks (
                    id, title, first_step, status, focus_date, deadline, resource_type,
                    pdf_path, youtube_url, created_at, updated_at
                ) VALUES (?1, ?2, ?3, 'todo', ?4, ?5, ?6, ?7, ?8, ?9, ?10)",
                params![
                    id,
                    title,
                    first_step,
                    focus_date,
                    deadline,
                    resource_type,
                    primary_pdf,
                    input.youtube_url,
                    now,
                    now
                ],
            )?;
            for (idx, path) in pdf_list.iter().enumerate() {
                let pdf_id = Uuid::new_v4().to_string();
                conn.execute(
                    "INSERT INTO task_pdfs (id, task_id, path, last_page, page_goal, position, created_at)
                     VALUES (?1, ?2, ?3, 1, NULL, ?4, ?5)",
                    params![pdf_id, id, path, idx as i64, now],
                )?;
            }
            Ok(())
        })?;

        self.get_task(&id)
    }

    pub fn update_task(&self, input: UpdateTaskInput) -> Result<Task, DbError> {
        let (title, first_step) = validate_task_fields(&input.title, &input.first_step)?;
        let deadline = validate_deadline(input.deadline.as_deref())?;
        let now = Utc::now().timestamp_millis();
        let resource_type = input.resource_type.unwrap_or_else(|| "none".to_string());
        let explicit_pdf_paths = input.pdf_paths.map(|paths| normalize_pdf_paths(Some(paths), None));
        let legacy_single_pdf = input.pdf_path.clone();

        self.with_conn(|conn| {
            let affected = conn.execute(
                "UPDATE tasks
                 SET title = ?1, first_step = ?2, deadline = ?3, resource_type = ?4,
                     youtube_url = ?5, updated_at = ?6
                 WHERE id = ?7",
                params![
                    title,
                    first_step,
                    deadline,
                    resource_type,
                    input.youtube_url,
                    now,
                    input.id
                ],
            )?;
            if affected == 0 {
                return Err(DbError::NotFound(format!("Task {} not found", input.id)));
            }

            if resource_type != "pdf" {
                conn.execute("DELETE FROM task_pdfs WHERE task_id = ?1", params![input.id])?;
                conn.execute(
                    "UPDATE tasks SET pdf_path = NULL, pdf_last_page = 1, pdf_page_goal = NULL WHERE id = ?1",
                    params![input.id],
                )?;
            } else {
                let existing = load_pdfs_for_task(conn, &input.id)?;
                let desired_opt = if let Some(paths) = explicit_pdf_paths {
                    Some(paths)
                } else if existing.is_empty() && legacy_single_pdf.is_some() {
                    Some(normalize_pdf_paths(None, legacy_single_pdf))
                } else {
                    None
                };

                if let Some(desired) = desired_opt {
                    for old in &existing {
                        if !desired.contains(&old.path) {
                            conn.execute("DELETE FROM task_pdfs WHERE id = ?1", params![old.id])?;
                        }
                    }
                    for (idx, path) in desired.iter().enumerate() {
                        if let Some(found) = existing.iter().find(|p| &p.path == path) {
                            conn.execute(
                                "UPDATE task_pdfs SET position = ?1 WHERE id = ?2",
                                params![idx as i64, found.id],
                            )?;
                        } else {
                            let pdf_id = Uuid::new_v4().to_string();
                            conn.execute(
                                "INSERT INTO task_pdfs (id, task_id, path, last_page, page_goal, position, created_at)
                                 VALUES (?1, ?2, ?3, 1, NULL, ?4, ?5)",
                                params![pdf_id, input.id, path, idx as i64, now],
                            )?;
                        }
                    }
                    sync_primary_pdf_columns(conn, &input.id, now)?;
                }
            }
            Ok(())
        })?;

        self.get_task(&input.id)
    }

    pub fn set_task_focus(
        &self,
        id: &str,
        pick_for_today: bool,
        today: &str,
    ) -> Result<Task, DbError> {
        let existing = self.get_task(id)?;
        let now = Utc::now().timestamp_millis();

        if pick_for_today {
            if existing.focus_date.as_deref() != Some(today) {
                let current_count = self.count_focus_tasks_for_date(today)?;
                if current_count >= MAX_DAILY_FOCUS_TASKS {
                    return Err(DbError::Validation(format!(
                        "You already have {MAX_DAILY_FOCUS_TASKS} focus tasks for today. Remove one before adding another."
                    )));
                }
            }
            self.with_conn(|conn| {
                conn.execute(
                    "UPDATE tasks SET focus_date = ?1, rollover_offered_on = ?1, updated_at = ?2 WHERE id = ?3",
                    params![today, now, id],
                )?;
                Ok(())
            })?;
        } else {
            self.with_conn(|conn| {
                conn.execute(
                    "UPDATE tasks SET focus_date = NULL, updated_at = ?1 WHERE id = ?2",
                    params![now, id],
                )?;
                Ok(())
            })?;
        }

        self.get_task(id)
    }

    pub fn toggle_task_complete(&self, id: &str) -> Result<Task, DbError> {
        let existing = self.get_task(id)?;
        let now = Utc::now().timestamp_millis();
        let (new_status, completed_at) = if existing.status == "done" {
            ("todo", None)
        } else {
            ("done", Some(now))
        };

        self.with_conn(|conn| {
            conn.execute(
                "UPDATE tasks SET status = ?1, completed_at = ?2, updated_at = ?3 WHERE id = ?4",
                params![new_status, completed_at, now, id],
            )?;
            Ok(())
        })?;

        self.get_task(id)
    }

    pub fn delete_task(&self, id: &str) -> Result<(), DbError> {
        self.with_conn(|conn| {
            let affected = conn.execute("DELETE FROM tasks WHERE id = ?1", params![id])?;
            if affected == 0 {
                return Err(DbError::NotFound(format!("Task {id} not found")));
            }
            Ok(())
        })
    }

    /// Returns unfinished focus tasks from previous days that have not yet been offered today.
    /// These are NEVER silently added to today's focus list.
    pub fn get_rollover_candidates(&self, today: &str) -> Result<Vec<Task>, DbError> {
        self.with_conn(|conn| {
            let mut stmt = conn.prepare(
                "SELECT * FROM tasks
                 WHERE status = 'todo'
                   AND focus_date IS NOT NULL
                   AND focus_date < ?1
                   AND (rollover_offered_on IS NULL OR rollover_offered_on < ?1)
                 ORDER BY focus_date DESC, created_at ASC",
            )?;
            let rows = stmt.query_map(params![today], row_to_task)?;
            let mut out = Vec::new();
            for row in rows {
                out.push(row?);
            }
            Ok(out)
        })
    }

    /// Resolve rollover prompt: accepted IDs move to today's focus (up to 3 total),
    /// dismissed IDs return to the backlog (focus_date = NULL). All are marked offered today.
    pub fn resolve_rollover(
        &self,
        accepted_ids: &[String],
        dismissed_ids: &[String],
        today: &str,
    ) -> Result<Vec<Task>, DbError> {
        let current_today = self.count_focus_tasks_for_date(today)?;
        if current_today + (accepted_ids.len() as i64) > MAX_DAILY_FOCUS_TASKS {
            return Err(DbError::Validation(format!(
                "You can pick at most {MAX_DAILY_FOCUS_TASKS} focus tasks per day (you already have {current_today} today)."
            )));
        }

        let now = Utc::now().timestamp_millis();
        self.with_conn(|conn| {
            for id in accepted_ids {
                conn.execute(
                    "UPDATE tasks
                     SET focus_date = ?1, rollover_offered_on = ?1, updated_at = ?2
                     WHERE id = ?3 AND status = 'todo'",
                    params![today, now, id],
                )?;
            }
            for id in dismissed_ids {
                conn.execute(
                    "UPDATE tasks
                     SET focus_date = NULL, rollover_offered_on = ?1, updated_at = ?2
                     WHERE id = ?3",
                    params![today, now, id],
                )?;
            }
            Ok(())
        })?;

        self.list_tasks()
    }

    pub fn attach_pdf_to_task(&self, task_id: &str, pdf_path: &str) -> Result<Task, DbError> {
        let trimmed = pdf_path.trim();
        if trimmed.is_empty() {
            return Err(DbError::Validation("PDF file path cannot be empty.".into()));
        }
        self.add_task_pdfs(task_id, &[trimmed.to_string()])
    }

    pub fn add_task_pdfs(&self, task_id: &str, pdf_paths: &[String]) -> Result<Task, DbError> {
        let cleaned = normalize_pdf_paths(Some(pdf_paths.to_vec()), None);
        if cleaned.is_empty() {
            return Err(DbError::Validation("Select at least one PDF file.".into()));
        }
        let _ = self.get_task(task_id)?;
        let now = Utc::now().timestamp_millis();

        self.with_conn(|conn| {
            let existing = load_pdfs_for_task(conn, task_id)?;
            let mut next_pos = existing
                .iter()
                .map(|p| p.position)
                .max()
                .map(|m| m + 1)
                .unwrap_or(0);

            for path in cleaned {
                if existing.iter().any(|p| p.path == path) {
                    continue;
                }
                let pdf_id = Uuid::new_v4().to_string();
                conn.execute(
                    "INSERT INTO task_pdfs (id, task_id, path, last_page, page_goal, position, created_at)
                     VALUES (?1, ?2, ?3, 1, NULL, ?4, ?5)",
                    params![pdf_id, task_id, path, next_pos, now],
                )?;
                next_pos += 1;
            }
            sync_primary_pdf_columns(conn, task_id, now)?;
            Ok(())
        })?;

        self.get_task(task_id)
    }

    pub fn remove_task_pdf(&self, task_id: &str, pdf_id: &str) -> Result<Task, DbError> {
        let now = Utc::now().timestamp_millis();
        self.with_conn(|conn| {
            let affected = conn.execute(
                "DELETE FROM task_pdfs WHERE id = ?1 AND task_id = ?2",
                params![pdf_id, task_id],
            )?;
            if affected == 0 {
                return Err(DbError::NotFound(format!("PDF {pdf_id} not found for task {task_id}")));
            }
            sync_primary_pdf_columns(conn, task_id, now)?;
            Ok(())
        })?;

        self.get_task(task_id)
    }

    pub fn update_task_pdf_progress(
        &self,
        task_id: &str,
        pdf_id: &str,
        last_page: i64,
        page_goal: Option<i64>,
    ) -> Result<Task, DbError> {
        if last_page < 1 {
            return Err(DbError::Validation("Page number must be at least 1.".into()));
        }
        if let Some(goal) = page_goal {
            if goal < 1 {
                return Err(DbError::Validation("Page goal must be at least 1.".into()));
            }
        }
        let now = Utc::now().timestamp_millis();

        self.with_conn(|conn| {
            let affected = conn.execute(
                "UPDATE task_pdfs
                 SET last_page = ?1,
                     page_goal = ?2
                 WHERE id = ?3 AND task_id = ?4",
                params![last_page, page_goal, pdf_id, task_id],
            )?;
            if affected == 0 {
                return Err(DbError::NotFound(format!("PDF {pdf_id} not found for task {task_id}")));
            }
            sync_primary_pdf_columns(conn, task_id, now)?;
            Ok(())
        })?;

        self.get_task(task_id)
    }

    pub fn update_pdf_progress(
        &self,
        task_id: &str,
        last_page: i64,
        page_goal: Option<i64>,
    ) -> Result<Task, DbError> {
        if last_page < 1 {
            return Err(DbError::Validation("Page number must be at least 1.".into()));
        }
        if let Some(goal) = page_goal {
            if goal < 1 {
                return Err(DbError::Validation("Page goal must be at least 1.".into()));
            }
        }
        let now = Utc::now().timestamp_millis();

        self.with_conn(|conn| {
            let pdfs = load_pdfs_for_task(conn, task_id)?;
            if let Some(first) = pdfs.first() {
                conn.execute(
                    "UPDATE task_pdfs SET last_page = ?1, page_goal = ?2 WHERE id = ?3",
                    params![last_page, page_goal, first.id],
                )?;
            }
            let affected = conn.execute(
                "UPDATE tasks
                 SET pdf_last_page = ?1,
                     pdf_page_goal = ?2,
                     updated_at = ?3
                 WHERE id = ?4",
                params![last_page, page_goal, now, task_id],
            )?;
            if affected == 0 {
                return Err(DbError::NotFound(format!("Task {task_id} not found")));
            }
            Ok(())
        })?;

        self.get_task(task_id)
    }

    pub fn attach_youtube_to_task(
        &self,
        task_id: &str,
        youtube_url: &str,
        youtube_id: &str,
        is_playlist: bool,
        start_seconds: Option<f64>,
    ) -> Result<Task, DbError> {
        let url = youtube_url.trim();
        let yt_id = youtube_id.trim();
        if url.is_empty() || yt_id.is_empty() {
            return Err(DbError::Validation("Valid YouTube link and ID are required.".into()));
        }
        let existing = self.get_task(task_id)?;
        let same_video = existing.youtube_id.as_deref() == Some(yt_id)
            && existing.youtube_is_playlist == is_playlist;
        let next_seconds = if same_video {
            existing.youtube_last_seconds.max(0.0)
        } else {
            start_seconds.unwrap_or(0.0).max(0.0)
        };
        let now = Utc::now().timestamp_millis();

        self.with_conn(|conn| {
            conn.execute(
                "UPDATE tasks
                 SET resource_type = 'youtube',
                     youtube_url = ?1,
                     youtube_id = ?2,
                     youtube_is_playlist = ?3,
                     youtube_last_seconds = ?4,
                     updated_at = ?5
                 WHERE id = ?6",
                params![
                    url,
                    yt_id,
                    if is_playlist { 1i64 } else { 0i64 },
                    next_seconds,
                    now,
                    task_id
                ],
            )?;
            Ok(())
        })?;

        self.get_task(task_id)
    }

    pub fn update_youtube_progress(
        &self,
        task_id: &str,
        last_seconds: f64,
        speed: f64,
    ) -> Result<Task, DbError> {
        if last_seconds < 0.0 {
            return Err(DbError::Validation("Timestamp cannot be negative.".into()));
        }
        if !(0.25..=3.0).contains(&speed) {
            return Err(DbError::Validation(
                "Playback speed must be between 0.25x and 3.0x.".into(),
            ));
        }
        let now = Utc::now().timestamp_millis();

        self.with_conn(|conn| {
            let affected = conn.execute(
                "UPDATE tasks
                 SET youtube_last_seconds = ?1,
                     youtube_speed = ?2,
                     updated_at = ?3
                 WHERE id = ?4",
                params![last_seconds, speed, now, task_id],
            )?;
            if affected == 0 {
                return Err(DbError::NotFound(format!("Task {task_id} not found")));
            }
            Ok(())
        })?;

        self.get_task(task_id)
    }

    pub fn clear_task_resource(&self, task_id: &str) -> Result<Task, DbError> {
        let now = Utc::now().timestamp_millis();
        self.with_conn(|conn| {
            conn.execute("DELETE FROM task_pdfs WHERE task_id = ?1", params![task_id])?;
            let affected = conn.execute(
                "UPDATE tasks
                 SET resource_type = 'none',
                     pdf_path = NULL,
                     pdf_last_page = 1,
                     pdf_page_goal = NULL,
                     youtube_url = NULL,
                     youtube_id = NULL,
                     youtube_is_playlist = 0,
                     updated_at = ?1
                 WHERE id = ?2",
                params![now, task_id],
            )?;
            if affected == 0 {
                return Err(DbError::NotFound(format!("Task {task_id} not found")));
            }
            Ok(())
        })?;

        self.get_task(task_id)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn sample_input(title: &str, focus_today: bool) -> CreateTaskInput {
        CreateTaskInput {
            title: title.to_string(),
            first_step: "Open notebook and write the heading".to_string(),
            focus_today: Some(focus_today),
            deadline: None,
            resource_type: None,
            pdf_path: None,
            pdf_paths: None,
            youtube_url: None,
        }
    }

    #[test]
    fn crud_and_validation_work() {
        let db = Database::open_in_memory().unwrap();
        let today = "2026-12-22";

        // Reject blank title or first step
        let bad = db.create_task(
            CreateTaskInput {
                title: "   ".into(),
                first_step: "Step 1".into(),
                focus_today: Some(false),
                deadline: None,
                resource_type: None,
                pdf_path: None,
                pdf_paths: None,
                youtube_url: None,
            },
            today,
        );
        assert!(bad.is_err());

        let bad_step = db.create_task(
            CreateTaskInput {
                title: "Read chapter 3".into(),
                first_step: "".into(),
                focus_today: Some(false),
                deadline: None,
                resource_type: None,
                pdf_path: None,
                pdf_paths: None,
                youtube_url: None,
            },
            today,
        );
        assert!(bad_step.is_err());

        // Create, edit, complete, delete
        let created = db.create_task(sample_input("Read chapter 3", true), today).unwrap();
        assert_eq!(created.focus_date.as_deref(), Some(today));
        assert_eq!(created.status, "todo");

        let updated = db
            .update_task(UpdateTaskInput {
                id: created.id.clone(),
                title: "Read chapter 4".into(),
                first_step: "Open PDF to page 40".into(),
                deadline: Some("2027-01-05".into()),
                resource_type: None,
                pdf_path: None,
                pdf_paths: None,
                youtube_url: None,
            })
            .unwrap();
        assert_eq!(updated.title, "Read chapter 4");
        assert_eq!(updated.deadline.as_deref(), Some("2027-01-05"));

        // Clear deadline & reject invalid date format
        let cleared = db
            .update_task(UpdateTaskInput {
                id: created.id.clone(),
                title: "Read chapter 4".into(),
                first_step: "Open PDF to page 40".into(),
                deadline: Some("  ".into()),
                resource_type: None,
                pdf_path: None,
                pdf_paths: None,
                youtube_url: None,
            })
            .unwrap();
        assert_eq!(cleared.deadline, None);

        let bad_date = db.create_task(
            CreateTaskInput {
                title: "Bad date task".into(),
                first_step: "Open book".into(),
                focus_today: Some(false),
                deadline: Some("22-12-2026".into()),
                resource_type: None,
                pdf_path: None,
                pdf_paths: None,
                youtube_url: None,
            },
            today,
        );
        assert!(bad_date.is_err());

        let done = db.toggle_task_complete(&created.id).unwrap();
        assert_eq!(done.status, "done");
        assert!(done.completed_at.is_some());

        db.delete_task(&created.id).unwrap();
        assert!(db.list_tasks().unwrap().is_empty());
    }

    #[test]
    fn enforces_max_three_focus_tasks_per_day() {
        let db = Database::open_in_memory().unwrap();
        let today = "2026-12-22";

        let t1 = db.create_task(sample_input("Task 1", true), today).unwrap();
        let _t2 = db.create_task(sample_input("Task 2", true), today).unwrap();
        let _t3 = db.create_task(sample_input("Task 3", true), today).unwrap();

        // 4th focus task should fail
        let fourth = db.create_task(sample_input("Task 4", true), today);
        assert!(fourth.is_err());

        // Creating as backlog succeeds, then picking for today fails until a slot is freed
        let t4 = db.create_task(sample_input("Task 4", false), today).unwrap();
        assert!(db.set_task_focus(&t4.id, true, today).is_err());

        // Unpicking t1 frees a slot
        db.set_task_focus(&t1.id, false, today).unwrap();
        let picked = db.set_task_focus(&t4.id, true, today).unwrap();
        assert_eq!(picked.focus_date.as_deref(), Some(today));
    }

    #[test]
    fn unfinished_tasks_offered_next_day_not_added_silently() {
        let db = Database::open_in_memory().unwrap();
        let yesterday = "2026-12-21";
        let today = "2026-12-22";

        let unfinished = db
            .create_task(sample_input("Finish lab report", true), yesterday)
            .unwrap();
        let finished = db
            .create_task(sample_input("Email advisor", true), yesterday)
            .unwrap();
        db.toggle_task_complete(&finished.id).unwrap();

        // On the next day, today's focus count is STILL 0 (not added silently!)
        assert_eq!(db.count_focus_tasks_for_date(today).unwrap(), 0);

        // Only the unfinished task is offered for rollover
        let candidates = db.get_rollover_candidates(today).unwrap();
        assert_eq!(candidates.len(), 1);
        assert_eq!(candidates[0].id, unfinished.id);

        // Accepting moves it to today and clears the rollover prompt for today
        db.resolve_rollover(&[unfinished.id.clone()], &[], today)
            .unwrap();
        assert_eq!(db.count_focus_tasks_for_date(today).unwrap(), 1);
        assert!(db.get_rollover_candidates(today).unwrap().is_empty());
    }

    #[test]
    fn dismissing_rollover_keeps_task_in_backlog() {
        let db = Database::open_in_memory().unwrap();
        let yesterday = "2026-12-21";
        let today = "2026-12-22";

        let t = db
            .create_task(sample_input("Clean desk", true), yesterday)
            .unwrap();
        db.resolve_rollover(&[], &[t.id.clone()], today).unwrap();

        let refreshed = db.get_task(&t.id).unwrap();
        assert_eq!(refreshed.focus_date, None);
        assert_eq!(refreshed.status, "todo");
        assert!(db.get_rollover_candidates(today).unwrap().is_empty());
    }

    #[test]
    fn pdf_and_youtube_attachments_persist_progress() {
        let db = Database::open_in_memory().unwrap();
        let t = db
            .create_task(sample_input("Study Networking", true), "2026-12-22")
            .unwrap();

        let with_pdf = db
            .attach_pdf_to_task(&t.id, "/home/user/networking.pdf")
            .unwrap();
        assert_eq!(with_pdf.resource_type, "pdf");
        assert_eq!(with_pdf.pdf_last_page, 1);

        let progressed = db.update_pdf_progress(&t.id, 18, Some(25)).unwrap();
        assert_eq!(progressed.pdf_last_page, 18);
        assert_eq!(progressed.pdf_page_goal, Some(25));

        let with_yt = db
            .attach_youtube_to_task(
                &t.id,
                "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
                "dQw4w9WgXcQ",
                false,
                Some(42.0),
            )
            .unwrap();
        assert_eq!(with_yt.resource_type, "youtube");
        assert_eq!(with_yt.youtube_last_seconds, 42.0);

        let yt_prog = db.update_youtube_progress(&t.id, 315.5, 1.5).unwrap();
        assert_eq!(yt_prog.youtube_last_seconds, 315.5);
        assert_eq!(yt_prog.youtube_speed, 1.5);

        let cleared = db.clear_task_resource(&t.id).unwrap();
        assert_eq!(cleared.resource_type, "none");
        assert_eq!(cleared.pdf_path, None);
        assert!(cleared.pdfs.is_empty());
        assert_eq!(cleared.youtube_id, None);
    }

    #[test]
    fn multiple_pdfs_per_task_persist_independent_progress_and_remove_cleanly() {
        let db = Database::open_in_memory().unwrap();
        let t = db
            .create_task(
                CreateTaskInput {
                    title: "Operating Systems".into(),
                    first_step: "Read slides 1 and textbook ch4".into(),
                    focus_today: Some(true),
                    deadline: None,
                    resource_type: Some("pdf".into()),
                    pdf_path: None,
                    pdf_paths: Some(vec![
                        "/tmp/slides.pdf".into(),
                        "/tmp/textbook.pdf".into(),
                        "/tmp/slides.pdf".into(), // duplicate ignored
                    ]),
                    youtube_url: None,
                },
                "2026-12-26",
            )
            .unwrap();

        assert_eq!(t.resource_type, "pdf");
        assert_eq!(t.pdfs.len(), 2);
        assert_eq!(t.pdf_path.as_deref(), Some("/tmp/slides.pdf"));

        // Independent progress per PDF
        let p1_id = t.pdfs[0].id.clone();
        let p2_id = t.pdfs[1].id.clone();
        let after_p1 = db.update_task_pdf_progress(&t.id, &p1_id, 12, Some(20)).unwrap();
        let after_p2 = db.update_task_pdf_progress(&t.id, &p2_id, 45, None).unwrap();
        assert_eq!(after_p1.pdfs[0].last_page, 12);
        assert_eq!(after_p2.pdfs[0].last_page, 12);
        assert_eq!(after_p2.pdfs[1].last_page, 45);

        // Append a third PDF
        let with_three = db
            .add_task_pdfs(&t.id, &["/tmp/lab.pdf".into(), "/tmp/slides.pdf".into()])
            .unwrap();
        assert_eq!(with_three.pdfs.len(), 3);

        // Remove first PDF -> primary pdf_path advances to second PDF cleanly
        let after_rm = db.remove_task_pdf(&t.id, &p1_id).unwrap();
        assert_eq!(after_rm.pdfs.len(), 2);
        assert_eq!(after_rm.pdf_path.as_deref(), Some("/tmp/textbook.pdf"));
        assert_eq!(after_rm.pdf_last_page, 45);

        // Removing all remaining PDFs resets resource_type back to "none"
        let after_rm2 = db.remove_task_pdf(&t.id, &p2_id).unwrap();
        let last_id = after_rm2.pdfs[0].id.clone();
        let empty = db.remove_task_pdf(&t.id, &last_id).unwrap();
        assert!(empty.pdfs.is_empty());
        assert_eq!(empty.resource_type, "none");
        assert_eq!(empty.pdf_path, None);
    }
}
