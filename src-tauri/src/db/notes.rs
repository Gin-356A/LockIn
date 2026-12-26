use chrono::Utc;
use rusqlite::{params, OptionalExtension, Row};
use uuid::Uuid;

use super::models::{CreateNoteInput, Note, UpdateNoteInput};
use super::{Database, DbError};

fn row_to_note(row: &Row<'_>) -> rusqlite::Result<Note> {
    Ok(Note {
        id: row.get("id")?,
        task_id: row.get("task_id")?,
        session_id: row.get("session_id")?,
        pdf_id: row.get("pdf_id")?,
        source_type: row.get("source_type")?,
        page_number: row.get("page_number")?,
        video_timestamp_seconds: row.get("video_timestamp_seconds")?,
        content: row.get("content")?,
        created_at: row.get("created_at")?,
        updated_at: row.get("updated_at")?,
    })
}

impl Database {
    pub fn list_notes_for_task(&self, task_id: &str) -> Result<Vec<Note>, DbError> {
        self.with_conn(|conn| {
            let mut stmt = conn.prepare(
                "SELECT * FROM notes
                 WHERE task_id = ?1
                 ORDER BY created_at DESC",
            )?;
            let rows = stmt.query_map(params![task_id], row_to_note)?;
            let mut out = Vec::new();
            for item in rows {
                out.push(item?);
            }
            Ok(out)
        })
    }

    pub fn list_all_notes(&self) -> Result<Vec<Note>, DbError> {
        self.with_conn(|conn| {
            let mut stmt = conn.prepare("SELECT * FROM notes ORDER BY created_at DESC")?;
            let rows = stmt.query_map([], row_to_note)?;
            let mut out = Vec::new();
            for item in rows {
                out.push(item?);
            }
            Ok(out)
        })
    }

    pub fn get_note(&self, id: &str) -> Result<Note, DbError> {
        self.with_conn(|conn| {
            conn.query_row("SELECT * FROM notes WHERE id = ?1", params![id], row_to_note)
                .optional()?
                .ok_or_else(|| DbError::NotFound(format!("Note {id} not found")))
        })
    }

    pub fn create_note(&self, input: CreateNoteInput) -> Result<Note, DbError> {
        let content = input.content.trim().to_string();
        if content.is_empty() {
            return Err(DbError::Validation("Note content cannot be empty.".into()));
        }
        let source_type = match input.source_type.as_str() {
            "pdf" | "youtube" | "general" => input.source_type,
            other => {
                return Err(DbError::Validation(format!(
                    "Invalid note source_type '{other}'."
                )))
            }
        };

        let id = Uuid::new_v4().to_string();
        let now = Utc::now().timestamp_millis();

        self.with_conn(|conn| {
            conn.execute(
                "INSERT INTO notes (
                    id, task_id, session_id, pdf_id, source_type,
                    page_number, video_timestamp_seconds, content,
                    created_at, updated_at
                ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10)",
                params![
                    id,
                    input.task_id,
                    input.session_id,
                    input.pdf_id,
                    source_type,
                    input.page_number,
                    input.video_timestamp_seconds,
                    content,
                    now,
                    now
                ],
            )?;
            Ok(())
        })?;

        self.get_note(&id)
    }

    pub fn update_note(&self, input: UpdateNoteInput) -> Result<Note, DbError> {
        let content = input.content.trim().to_string();
        if content.is_empty() {
            return Err(DbError::Validation("Note content cannot be empty.".into()));
        }
        let now = Utc::now().timestamp_millis();

        self.with_conn(|conn| {
            let affected = conn.execute(
                "UPDATE notes SET content = ?1, updated_at = ?2 WHERE id = ?3",
                params![content, now, input.id],
            )?;
            if affected == 0 {
                return Err(DbError::NotFound(format!("Note {} not found", input.id)));
            }
            Ok(())
        })?;

        self.get_note(&input.id)
    }

    pub fn delete_note(&self, id: &str) -> Result<(), DbError> {
        self.with_conn(|conn| {
            let affected = conn.execute("DELETE FROM notes WHERE id = ?1", params![id])?;
            if affected == 0 {
                return Err(DbError::NotFound(format!("Note {id} not found")));
            }
            Ok(())
        })
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::db::models::CreateTaskInput;

    #[test]
    fn notes_crud_and_cascade_delete() {
        let db = Database::open_in_memory().unwrap();
        let task = db
            .create_task(
                CreateTaskInput {
                    title: "Read Linear Algebra".into(),
                    first_step: "Open chapter 2".into(),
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

        let pdf_note = db
            .create_note(CreateNoteInput {
                task_id: task.id.clone(),
                session_id: None,
                pdf_id: None,
                source_type: "pdf".into(),
                page_number: Some(14),
                video_timestamp_seconds: None,
                content: "Eigenvalues stay invariant under similarity transforms".into(),
            })
            .unwrap();
        assert_eq!(pdf_note.page_number, Some(14));

        let yt_note = db
            .create_note(CreateNoteInput {
                task_id: task.id.clone(),
                session_id: None,
                pdf_id: None,
                source_type: "youtube".into(),
                page_number: None,
                video_timestamp_seconds: Some(185.5),
                content: "Great visual intuition for determinant".into(),
            })
            .unwrap();
        assert_eq!(yt_note.video_timestamp_seconds, Some(185.5));

        let edited = db
            .update_note(UpdateNoteInput {
                id: pdf_note.id.clone(),
                content: "Updated note text".into(),
            })
            .unwrap();
        assert_eq!(edited.content, "Updated note text");

        assert_eq!(db.list_notes_for_task(&task.id).unwrap().len(), 2);

        db.delete_note(&yt_note.id).unwrap();
        assert_eq!(db.list_notes_for_task(&task.id).unwrap().len(), 1);

        // Deleting task cascades to remaining notes
        db.delete_task(&task.id).unwrap();
        assert!(db.list_notes_for_task(&task.id).unwrap().is_empty());
    }
}
