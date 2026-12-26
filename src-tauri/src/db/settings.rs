use chrono::Utc;
use rusqlite::{params, OptionalExtension};
use uuid::Uuid;

use super::models::{AppPreferences, FullExportBundle, SoundSettings, TimerSettings};
use super::{Database, DbError};

const TIMER_SETTINGS_KEY: &str = "timer_settings";
const SOUND_SETTINGS_KEY: &str = "sound_settings";
const APP_PREFS_KEY: &str = "app_preferences";
const GUARD_TOKEN_KEY: &str = "guard_pairing_token";
const VALID_TONES: &[&str] = &[
    "bell",
    "chime",
    "singing_bowl",
    "digital",
    "woodblock",
    "lofi",
];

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

    pub fn get_sound_settings(&self) -> Result<SoundSettings, DbError> {
        match self.get_setting(SOUND_SETTINGS_KEY)? {
            Some(raw) => serde_json::from_str(&raw)
                .map_err(|e| DbError::Validation(format!("Invalid sound settings JSON: {e}"))),
            None => Ok(SoundSettings::default()),
        }
    }

    pub fn save_sound_settings(&self, settings: &SoundSettings) -> Result<SoundSettings, DbError> {
        if !VALID_TONES.contains(&settings.tone.as_str()) {
            return Err(DbError::Validation(format!(
                "Unsupported tone '{}'.",
                settings.tone
            )));
        }
        if settings.volume > 100 {
            return Err(DbError::Validation(
                "Volume must be between 0 and 100.".into(),
            ));
        }

        let serialized = serde_json::to_string(settings)
            .map_err(|e| DbError::Validation(format!("Failed to serialize sound settings: {e}")))?;
        self.set_setting(SOUND_SETTINGS_KEY, &serialized)?;
        Ok(settings.clone())
    }

    pub fn get_app_preferences(&self) -> Result<AppPreferences, DbError> {
        match self.get_setting(APP_PREFS_KEY)? {
            Some(raw) => serde_json::from_str(&raw)
                .map_err(|e| DbError::Validation(format!("Invalid app preferences JSON: {e}"))),
            None => Ok(AppPreferences::default()),
        }
    }

    pub fn save_app_preferences(&self, prefs: &AppPreferences) -> Result<AppPreferences, DbError> {
        if prefs.theme != "dark" && prefs.theme != "light" {
            return Err(DbError::Validation(
                "Theme must be either 'dark' or 'light'.".into(),
            ));
        }
        let serialized = serde_json::to_string(prefs)
            .map_err(|e| DbError::Validation(format!("Failed to serialize preferences: {e}")))?;
        self.set_setting(APP_PREFS_KEY, &serialized)?;
        Ok(prefs.clone())
    }

    pub fn get_or_create_pairing_token(&self) -> Result<String, DbError> {
        if let Some(existing) = self.get_setting(GUARD_TOKEN_KEY)? {
            if !existing.trim().is_empty() {
                return Ok(existing);
            }
        }
        self.regenerate_pairing_token()
    }

    pub fn regenerate_pairing_token(&self) -> Result<String, DbError> {
        let token = format!(
            "{}{}",
            Uuid::new_v4().simple(),
            &Uuid::new_v4().simple().to_string()[..8]
        );
        self.set_setting(GUARD_TOKEN_KEY, &token)?;
        Ok(token)
    }

    pub fn export_all_data(&self) -> Result<FullExportBundle, DbError> {
        Ok(FullExportBundle {
            exported_at: Utc::now().timestamp_millis(),
            schema_version: self.current_schema_version()?,
            tasks: self.list_tasks()?,
            sessions: self.list_recent_sessions(10_000)?,
            notes: self.list_all_notes()?,
            parking_lot_items: self.list_parking_lot_items()?,
            blocked_items: self.list_blocked_items()?,
            timer_settings: self.get_timer_settings()?,
            sound_settings: self.get_sound_settings()?,
            app_preferences: self.get_app_preferences()?,
            study_plans: self.list_study_plans()?,
        })
    }

    pub fn delete_all_data(&self) -> Result<(), DbError> {
        self.with_conn(|conn| {
            conn.execute_batch(
                "DELETE FROM study_topics;
                 DELETE FROM study_plans;
                 DELETE FROM notes;
                 DELETE FROM task_pdfs;
                 DELETE FROM parking_lot_items;
                 DELETE FROM focus_sessions;
                 DELETE FROM blocked_items;
                 DELETE FROM tasks;
                 DELETE FROM settings;",
            )?;
            Ok(())
        })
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

    #[test]
    fn sound_settings_default_save_and_validate() {
        let db = Database::open_in_memory().unwrap();
        assert_eq!(db.get_sound_settings().unwrap(), SoundSettings::default());

        let custom = SoundSettings {
            enabled: true,
            tone: "singing_bowl".into(),
            volume: 85,
        };
        db.save_sound_settings(&custom).unwrap();
        assert_eq!(db.get_sound_settings().unwrap(), custom);

        let bad_tone = SoundSettings {
            tone: "airhorn".into(),
            ..custom.clone()
        };
        assert!(db.save_sound_settings(&bad_tone).is_err());

        let bad_vol = SoundSettings {
            volume: 150,
            ..custom
        };
        assert!(db.save_sound_settings(&bad_vol).is_err());
    }

    #[test]
    fn preferences_token_export_and_delete_all_work() {
        let db = Database::open_in_memory().unwrap();
        let token1 = db.get_or_create_pairing_token().unwrap();
        assert_eq!(db.get_or_create_pairing_token().unwrap(), token1);
        let token2 = db.regenerate_pairing_token().unwrap();
        assert_ne!(token1, token2);

        let prefs = AppPreferences {
            theme: "light".into(),
            parking_lot_shortcut: "CommandOrControl+Shift+L".into(),
            auto_check_updates: false,
        };
        db.save_app_preferences(&prefs).unwrap();
        assert_eq!(db.get_app_preferences().unwrap(), prefs);

        db.add_parking_lot_item("Pay bills", None).unwrap();
        let exported = db.export_all_data().unwrap();
        assert_eq!(exported.parking_lot_items.len(), 1);
        assert_eq!(exported.app_preferences.theme, "light");

        db.delete_all_data().unwrap();
        assert!(db.list_parking_lot_items().unwrap().is_empty());
        assert_eq!(db.get_app_preferences().unwrap(), AppPreferences::default());
    }
}
