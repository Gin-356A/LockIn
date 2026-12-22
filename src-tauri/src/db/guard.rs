use chrono::Utc;
use rusqlite::{params, OptionalExtension, Row};
use uuid::Uuid;

use super::models::BlockedItem;
use super::{Database, DbError};

fn row_to_blocked(row: &Row<'_>) -> rusqlite::Result<BlockedItem> {
    Ok(BlockedItem {
        id: row.get("id")?,
        kind: row.get("kind")?,
        value: row.get("value")?,
        enabled: row.get::<_, i64>("enabled")? != 0,
        created_at: row.get("created_at")?,
    })
}

pub fn normalize_blocked_value(kind: &str, raw: &str) -> Result<String, DbError> {
    let trimmed = raw.trim().to_lowercase();
    if trimmed.is_empty() {
        return Err(DbError::Validation("Value cannot be empty.".into()));
    }

    match kind {
        "app" => {
            let cleaned = trimmed.strip_suffix(".exe").unwrap_or(&trimmed).trim();
            if cleaned.is_empty() {
                return Err(DbError::Validation("Enter an app name (e.g. discord, steam).".into()));
            }
            Ok(cleaned.to_string())
        }
        "website" => {
            let no_scheme = trimmed
                .strip_prefix("https://")
                .or_else(|| trimmed.strip_prefix("http://"))
                .unwrap_or(&trimmed);
            let host = no_scheme
                .split('/')
                .next()
                .unwrap_or("")
                .split(':')
                .next()
                .unwrap_or("")
                .trim_start_matches("www.");
            if host.is_empty() || !host.contains('.') {
                return Err(DbError::Validation(
                    "Enter a valid domain (e.g. reddit.com, youtube.com, x.com).".into(),
                ));
            }
            Ok(host.to_string())
        }
        other => Err(DbError::Validation(format!("Invalid blocked item kind '{other}'."))),
    }
}

impl Database {
    pub fn list_blocked_items(&self) -> Result<Vec<BlockedItem>, DbError> {
        self.with_conn(|conn| {
            let mut stmt = conn.prepare(
                "SELECT * FROM blocked_items ORDER BY kind ASC, value ASC",
            )?;
            let rows = stmt.query_map([], row_to_blocked)?;
            let mut out = Vec::new();
            for row in rows {
                out.push(row?);
            }
            Ok(out)
        })
    }

    pub fn list_enabled_blocked_values(&self, kind: &str) -> Result<Vec<String>, DbError> {
        self.with_conn(|conn| {
            let mut stmt = conn.prepare(
                "SELECT value FROM blocked_items WHERE kind = ?1 AND enabled = 1 ORDER BY value ASC",
            )?;
            let rows = stmt.query_map(params![kind], |r| r.get::<_, String>(0))?;
            let mut out = Vec::new();
            for row in rows {
                out.push(row?);
            }
            Ok(out)
        })
    }

    pub fn add_blocked_item(&self, kind: &str, raw_value: &str) -> Result<BlockedItem, DbError> {
        let value = normalize_blocked_value(kind, raw_value)?;
        let id = Uuid::new_v4().to_string();
        let now = Utc::now().timestamp_millis();

        self.with_conn(|conn| {
            let exists: Option<String> = conn
                .query_row(
                    "SELECT id FROM blocked_items WHERE kind = ?1 AND value = ?2",
                    params![kind, value],
                    |r| r.get(0),
                )
                .optional()?;
            if exists.is_some() {
                return Err(DbError::Validation(format!(
                    "'{value}' is already in your blocked {kind} list."
                )));
            }

            conn.execute(
                "INSERT INTO blocked_items (id, kind, value, enabled, created_at)
                 VALUES (?1, ?2, ?3, 1, ?4)",
                params![id, kind, value, now],
            )?;
            conn.query_row(
                "SELECT * FROM blocked_items WHERE id = ?1",
                params![id],
                row_to_blocked,
            )
            .map_err(DbError::from)
        })
    }

    pub fn toggle_blocked_item(&self, id: &str, enabled: bool) -> Result<BlockedItem, DbError> {
        self.with_conn(|conn| {
            let affected = conn.execute(
                "UPDATE blocked_items SET enabled = ?1 WHERE id = ?2",
                params![if enabled { 1i64 } else { 0i64 }, id],
            )?;
            if affected == 0 {
                return Err(DbError::NotFound(format!("Blocked item {id} not found")));
            }
            conn.query_row(
                "SELECT * FROM blocked_items WHERE id = ?1",
                params![id],
                row_to_blocked,
            )
            .map_err(DbError::from)
        })
    }

    pub fn delete_blocked_item(&self, id: &str) -> Result<(), DbError> {
        self.with_conn(|conn| {
            let affected = conn.execute("DELETE FROM blocked_items WHERE id = ?1", params![id])?;
            if affected == 0 {
                return Err(DbError::NotFound(format!("Blocked item {id} not found")));
            }
            Ok(())
        })
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn normalizes_and_manages_blocked_apps_and_websites() {
        let db = Database::open_in_memory().unwrap();

        let site = db
            .add_blocked_item("website", "https://www.YouTube.com/watch?v=123")
            .unwrap();
        assert_eq!(site.value, "youtube.com");

        let app = db.add_blocked_item("app", "Discord.EXE").unwrap();
        assert_eq!(app.value, "discord");

        // Duplicate rejected cleanly
        assert!(db.add_blocked_item("app", "discord").is_err());

        db.toggle_blocked_item(&site.id, false).unwrap();
        assert!(db.list_enabled_blocked_values("website").unwrap().is_empty());
        assert_eq!(
            db.list_enabled_blocked_values("app").unwrap(),
            vec!["discord".to_string()]
        );

        db.delete_blocked_item(&app.id).unwrap();
        assert_eq!(db.list_blocked_items().unwrap().len(), 1);
    }
}
