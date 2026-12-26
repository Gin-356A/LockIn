use std::path::Path;
use std::sync::Mutex;

use rusqlite::Connection;
use thiserror::Error;

pub mod guard;
pub mod migrations;
pub mod models;
pub mod notes;
pub mod parking_lot;
pub mod plans;
pub mod sessions;
pub mod settings;
pub mod tasks;

#[derive(Debug, Error)]
pub enum DbError {
    #[error("Database error: {0}")]
    Sqlite(#[from] rusqlite::Error),
    #[error("Validation error: {0}")]
    Validation(String),
    #[error("Not found: {0}")]
    NotFound(String),
    #[error("Database lock poisoned")]
    LockPoisoned,
}

impl serde::Serialize for DbError {
    fn serialize<S>(&self, serializer: S) -> Result<S::Ok, S::Error>
    where
        S: serde::Serializer,
    {
        serializer.serialize_str(&self.to_string())
    }
}

pub struct Database {
    conn: Mutex<Connection>,
}

impl Database {
    pub fn open(path: &Path) -> Result<Self, DbError> {
        if let Some(parent) = path.parent() {
            std::fs::create_dir_all(parent).map_err(|e| {
                DbError::Validation(format!("Failed to create database directory: {e}"))
            })?;
        }
        let mut conn = Connection::open(path)?;
        conn.execute_batch(
            "PRAGMA foreign_keys = ON;
             PRAGMA journal_mode = WAL;
             PRAGMA busy_timeout = 5000;",
        )?;
        migrations::run_migrations(&mut conn)?;
        Ok(Self {
            conn: Mutex::new(conn),
        })
    }

    pub fn open_in_memory() -> Result<Self, DbError> {
        let mut conn = Connection::open_in_memory()?;
        conn.execute_batch("PRAGMA foreign_keys = ON;")?;
        migrations::run_migrations(&mut conn)?;
        Ok(Self {
            conn: Mutex::new(conn),
        })
    }

    pub fn with_conn<T>(&self, f: impl FnOnce(&Connection) -> Result<T, DbError>) -> Result<T, DbError> {
        let guard = self.conn.lock().map_err(|_| DbError::LockPoisoned)?;
        f(&guard)
    }

    pub fn current_schema_version(&self) -> Result<i64, DbError> {
        self.with_conn(|conn| {
            let v: i64 = conn.query_row(
                "SELECT COALESCE(MAX(version), 0) FROM schema_migrations",
                [],
                |r| r.get(0),
            )?;
            Ok(v)
        })
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn migrations_are_idempotent() {
        let db = Database::open_in_memory().expect("open in-memory db");
        assert_eq!(db.current_schema_version().unwrap(), 4);

        // Running migrations again should not error or bump version unexpectedly
        {
            let mut guard = db.conn.lock().unwrap();
            let v = migrations::run_migrations(&mut guard).unwrap();
            assert_eq!(v, 4);
        }
        assert_eq!(db.current_schema_version().unwrap(), 4);
    }

    #[test]
    fn migration_v3_adds_deadlines_without_losing_v2_data() {
        let mut conn = Connection::open_in_memory().unwrap();
        conn.execute_batch("PRAGMA foreign_keys = ON;").unwrap();
        // Simulate an existing v2 database before v3 migration runs
        conn.execute_batch(
            "CREATE TABLE schema_migrations (version INTEGER PRIMARY KEY, applied_at INTEGER NOT NULL);
             CREATE TABLE tasks (
                id TEXT PRIMARY KEY, title TEXT NOT NULL, first_step TEXT NOT NULL,
                status TEXT NOT NULL DEFAULT 'todo', focus_date TEXT, rollover_offered_on TEXT,
                resource_type TEXT NOT NULL DEFAULT 'none', pdf_path TEXT,
                pdf_last_page INTEGER NOT NULL DEFAULT 1, pdf_page_goal INTEGER,
                youtube_url TEXT, youtube_id TEXT, youtube_is_playlist INTEGER NOT NULL DEFAULT 0,
                youtube_last_seconds REAL NOT NULL DEFAULT 0, youtube_speed REAL NOT NULL DEFAULT 1.0,
                created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL, completed_at INTEGER
             );
             CREATE TABLE study_plans (
                id TEXT PRIMARY KEY, title TEXT NOT NULL, deadline TEXT, notes TEXT,
                created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL
             );
             CREATE TABLE study_topics (
                id TEXT PRIMARY KEY, plan_id TEXT NOT NULL REFERENCES study_plans(id) ON DELETE CASCADE,
                title TEXT NOT NULL, position INTEGER NOT NULL DEFAULT 0,
                completed INTEGER NOT NULL DEFAULT 0, completed_at INTEGER,
                linked_task_id TEXT REFERENCES tasks(id) ON DELETE SET NULL,
                created_at INTEGER NOT NULL
             );
             CREATE TABLE notes (
                id TEXT PRIMARY KEY, task_id TEXT NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
                session_id TEXT, source_type TEXT NOT NULL, page_number INTEGER,
                video_timestamp_seconds REAL, content TEXT NOT NULL,
                created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL
             );
             INSERT INTO schema_migrations VALUES (1, 1000), (2, 1000);
             INSERT INTO tasks (id, title, first_step, resource_type, pdf_path, pdf_last_page, created_at, updated_at)
               VALUES ('t1', 'Existing task', 'Open notes', 'pdf', '/tmp/agile.pdf', 7, 1000, 1000);
             INSERT INTO notes (id, task_id, source_type, page_number, content, created_at, updated_at)
               VALUES ('n1', 't1', 'pdf', 7, 'Sprint notes', 1000, 1000);
             INSERT INTO study_plans (id, title, deadline, created_at, updated_at)
               VALUES ('p1', 'Existing plan', '2027-02-01', 1000, 1000);
             INSERT INTO study_topics (id, plan_id, title, created_at)
               VALUES ('tp1', 'p1', 'Existing topic', 1000);",
        )
        .unwrap();

        let version = migrations::run_migrations(&mut conn).unwrap();
        assert_eq!(version, 4);

        let task_deadline: Option<String> = conn
            .query_row("SELECT deadline FROM tasks WHERE id = 't1'", [], |r| r.get(0))
            .unwrap();
        let topic_deadline: Option<String> = conn
            .query_row("SELECT deadline FROM study_topics WHERE id = 'tp1'", [], |r| r.get(0))
            .unwrap();
        let plan_start: Option<String> = conn
            .query_row("SELECT start_date FROM study_plans WHERE id = 'p1'", [], |r| r.get(0))
            .unwrap();
        let backfilled_pdf: (String, String, i64) = conn
            .query_row(
                "SELECT id, path, last_page FROM task_pdfs WHERE task_id = 't1'",
                [],
                |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?)),
            )
            .unwrap();
        let note_pdf_id: Option<String> = conn
            .query_row("SELECT pdf_id FROM notes WHERE id = 'n1'", [], |r| r.get(0))
            .unwrap();

        assert_eq!(task_deadline, None);
        assert_eq!(topic_deadline, None);
        assert_eq!(plan_start, None);
        assert_eq!(backfilled_pdf, ("legacy-t1".to_string(), "/tmp/agile.pdf".to_string(), 7));
        assert_eq!(note_pdf_id.as_deref(), Some("legacy-t1"));
    }
}
