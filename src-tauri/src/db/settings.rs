use rusqlite::{params, OptionalExtension};

use super::models::TimerSettings;
use super::{Database, DbError};

const TIMER_SETTINGS_KEY: &str = "timer_settings";

impl Database {
    pub fn get_setting(&self, key: &str) -> Result<Option<String>, DbError> {
        self.with_conn(|conn| {
            conn.query_row(
                "SELECT value FROM settings WHERE key = ?1",
                params![key],
                |r| r.get(0),
            )
            .optional()
            .map_err(DbError::from)
        })
    }

    pub fn set_setting(&self, key: &str, value: &str) -> Result<(), DbError> {
        self.with_conn(|conn| {
            conn.execute(
                "INSERT INTO settings (key, value) VALUES (?1, ?2)
                 ON CONFLICT(key) DO UPDATE SET value = excluded.value",
                params![key, value],
            )?;
            Ok(())
        })
    }

    pub fn get_timer_settings(&self) -> Result<TimerSettings, DbError> {
        match self.get_setting(TIMER_SETTINGS_KEY)? {
            Some(raw) => serde_json::from_str(&raw)
                .map_err(|e| DbError::Validation(format!("Invalid timer settings JSON: {e}"))),
            None => Ok(TimerSettings::default()),
        }
    }

    pub fn save_timer_settings(&self, settings: &TimerSettings) -> Result<TimerSettings, DbError> {
        if settings.work_minutes == 0 || settings.work_minutes > 180 {
            return Err(DbError::Validation(
                "Work duration must be between 1 and 180 minutes.".into(),
            ));
        }
        if settings.short_break_minutes == 0 || settings.short_break_minutes > 60 {
            return Err(DbError::Validation(
                "Short break must be between 1 and 60 minutes.".into(),
            ));
        }
        if settings.long_break_minutes == 0 || settings.long_break_minutes > 90 {
            return Err(DbError::Validation(
                "Long break must be between 1 and 90 minutes.".into(),
            ));
        }
        if settings.rounds_before_long_break == 0 || settings.rounds_before_long_break > 12 {
            return Err(DbError::Validation(
                "Rounds before long break must be between 1 and 12.".into(),
            ));
        }

        let serialized = serde_json::to_string(settings)
            .map_err(|e| DbError::Validation(format!("Failed to serialize settings: {e}")))?;
        self.set_setting(TIMER_SETTINGS_KEY, &serialized)?;
        Ok(settings.clone())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn timer_settings_default_save_and_validate() {
        let db = Database::open_in_memory().unwrap();
        assert_eq!(db.get_timer_settings().unwrap(), TimerSettings::default());

        let custom = TimerSettings {
            work_minutes: 30,
            short_break_minutes: 6,
            long_break_minutes: 20,
            rounds_before_long_break: 3,
        };
        db.save_timer_settings(&custom).unwrap();
        assert_eq!(db.get_timer_settings().unwrap(), custom);

        let invalid = TimerSettings {
            work_minutes: 0,
            ..custom
        };
        assert!(db.save_timer_settings(&invalid).is_err());
    }
}
