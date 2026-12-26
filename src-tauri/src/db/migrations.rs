use chrono::Utc;
use rusqlite::Connection;

use super::DbError;

struct Migration {
    version: i64,
    sql: &'static str,
}

const MIGRATIONS: &[Migration] = &[Migration {
    version: 1,
    sql: r#"
        CREATE TABLE IF NOT EXISTS tasks (
            id                    TEXT PRIMARY KEY,
            title                 TEXT NOT NULL,
            first_step            TEXT NOT NULL,
            status                TEXT NOT NULL DEFAULT 'todo',
            focus_date            TEXT,
            rollover_offered_on   TEXT,
            resource_type         TEXT NOT NULL DEFAULT 'none',
            pdf_path              TEXT,
            pdf_last_page         INTEGER NOT NULL DEFAULT 1,
            pdf_page_goal         INTEGER,
            youtube_url           TEXT,
            youtube_id            TEXT,
            youtube_is_playlist   INTEGER NOT NULL DEFAULT 0,
            youtube_last_seconds  REAL NOT NULL DEFAULT 0,
            youtube_speed         REAL NOT NULL DEFAULT 1.0,
            created_at            INTEGER NOT NULL,
            updated_at            INTEGER NOT NULL,
            completed_at          INTEGER
        );

        CREATE INDEX IF NOT EXISTS idx_tasks_focus_date ON tasks(focus_date);
        CREATE INDEX IF NOT EXISTS idx_tasks_status ON tasks(status);

        CREATE TABLE IF NOT EXISTS focus_sessions (
            id                      TEXT PRIMARY KEY,
            task_id                 TEXT NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
            mode                    TEXT NOT NULL,
            phase                   TEXT NOT NULL,
            round_number            INTEGER NOT NULL DEFAULT 1,
            planned_seconds         INTEGER NOT NULL,
            actual_seconds          INTEGER NOT NULL DEFAULT 0,
            started_at              INTEGER NOT NULL,
            ended_at                INTEGER,
            status                  TEXT NOT NULL,
            quit_reason             TEXT,
            sleep_detected_seconds  INTEGER NOT NULL DEFAULT 0,
            sleep_counted           INTEGER,
            pages_start             INTEGER,
            pages_end               INTEGER
        );

        CREATE INDEX IF NOT EXISTS idx_sessions_task_id ON focus_sessions(task_id);
        CREATE INDEX IF NOT EXISTS idx_sessions_started_at ON focus_sessions(started_at);

        CREATE TABLE IF NOT EXISTS notes (
            id                      TEXT PRIMARY KEY,
            task_id                 TEXT NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
            session_id              TEXT REFERENCES focus_sessions(id) ON DELETE SET NULL,
            source_type             TEXT NOT NULL,
            page_number             INTEGER,
            video_timestamp_seconds REAL,
            content                 TEXT NOT NULL,
            created_at              INTEGER NOT NULL,
            updated_at              INTEGER NOT NULL
        );

        CREATE INDEX IF NOT EXISTS idx_notes_task_id ON notes(task_id);

        CREATE TABLE IF NOT EXISTS parking_lot_items (
            id                TEXT PRIMARY KEY,
            session_id        TEXT REFERENCES focus_sessions(id) ON DELETE SET NULL,
            content           TEXT NOT NULL,
            reviewed          INTEGER NOT NULL DEFAULT 0,
            converted_task_id TEXT REFERENCES tasks(id) ON DELETE SET NULL,
            created_at        INTEGER NOT NULL
        );

        CREATE TABLE IF NOT EXISTS blocked_items (
            id          TEXT PRIMARY KEY,
            kind        TEXT NOT NULL,
            value       TEXT NOT NULL,
            enabled     INTEGER NOT NULL DEFAULT 1,
            created_at  INTEGER NOT NULL,
            UNIQUE(kind, value)
        );

        CREATE TABLE IF NOT EXISTS settings (
            key         TEXT PRIMARY KEY,
            value       TEXT NOT NULL
        );
    "#,
},
Migration {
    version: 2,
    sql: r#"
        CREATE TABLE IF NOT EXISTS study_plans (
            id          TEXT PRIMARY KEY,
            title       TEXT NOT NULL,
            deadline    TEXT,
            notes       TEXT,
            created_at  INTEGER NOT NULL,
            updated_at  INTEGER NOT NULL
        );

        CREATE TABLE IF NOT EXISTS study_topics (
            id              TEXT PRIMARY KEY,
            plan_id         TEXT NOT NULL REFERENCES study_plans(id) ON DELETE CASCADE,
            title           TEXT NOT NULL,
            position        INTEGER NOT NULL DEFAULT 0,
            completed       INTEGER NOT NULL DEFAULT 0,
            completed_at    INTEGER,
            linked_task_id  TEXT REFERENCES tasks(id) ON DELETE SET NULL,
            created_at      INTEGER NOT NULL
        );

        CREATE INDEX IF NOT EXISTS idx_study_topics_plan ON study_topics(plan_id, position);
    "#,
},
Migration {
    version: 3,
    sql: r#"
        ALTER TABLE tasks ADD COLUMN deadline TEXT;
        ALTER TABLE study_topics ADD COLUMN deadline TEXT;

        CREATE INDEX IF NOT EXISTS idx_tasks_deadline ON tasks(deadline);
        CREATE INDEX IF NOT EXISTS idx_study_topics_deadline ON study_topics(deadline);
    "#,
},
Migration {
    version: 4,
    sql: r#"
        ALTER TABLE study_plans ADD COLUMN start_date TEXT;
        ALTER TABLE study_topics ADD COLUMN start_date TEXT;

        CREATE INDEX IF NOT EXISTS idx_study_plans_start_date ON study_plans(start_date);
        CREATE INDEX IF NOT EXISTS idx_study_topics_start_date ON study_topics(start_date);

        CREATE TABLE IF NOT EXISTS task_pdfs (
            id          TEXT PRIMARY KEY,
            task_id     TEXT NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
            path        TEXT NOT NULL,
            last_page   INTEGER NOT NULL DEFAULT 1,
            page_goal   INTEGER,
            position    INTEGER NOT NULL DEFAULT 0,
            created_at  INTEGER NOT NULL
        );

        CREATE INDEX IF NOT EXISTS idx_task_pdfs_task ON task_pdfs(task_id, position);

        ALTER TABLE notes ADD COLUMN pdf_id TEXT REFERENCES task_pdfs(id) ON DELETE SET NULL;
        CREATE INDEX IF NOT EXISTS idx_notes_pdf_id ON notes(pdf_id);

        INSERT INTO task_pdfs (id, task_id, path, last_page, page_goal, position, created_at)
        SELECT 'legacy-' || id, id, pdf_path, MAX(1, pdf_last_page), pdf_page_goal, 0, created_at
        FROM tasks
        WHERE resource_type = 'pdf' AND pdf_path IS NOT NULL AND TRIM(pdf_path) != '';

        UPDATE notes
        SET pdf_id = 'legacy-' || task_id
        WHERE source_type = 'pdf'
          AND pdf_id IS NULL
          AND EXISTS (SELECT 1 FROM task_pdfs WHERE id = 'legacy-' || notes.task_id);
    "#,
}];

pub fn run_migrations(conn: &mut Connection) -> Result<i64, DbError> {
    conn.execute_batch(
        "CREATE TABLE IF NOT EXISTS schema_migrations (
            version     INTEGER PRIMARY KEY,
            applied_at  INTEGER NOT NULL
        );",
    )?;

    let current_version: i64 = conn
        .query_row(
            "SELECT COALESCE(MAX(version), 0) FROM schema_migrations",
            [],
            |row| row.get(0),
        )?;

    let mut latest = current_version;

    for migration in MIGRATIONS {
        if migration.version > current_version {
            let tx = conn.transaction()?;
            tx.execute_batch(migration.sql)?;
            tx.execute(
                "INSERT INTO schema_migrations (version, applied_at) VALUES (?1, ?2)",
                rusqlite::params![migration.version, Utc::now().timestamp_millis()],
            )?;
            tx.commit()?;
            latest = migration.version;
        }
    }

    Ok(latest)
}
