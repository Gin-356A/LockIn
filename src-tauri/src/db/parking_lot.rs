use chrono::Utc;
use rusqlite::{params, OptionalExtension, Row};
use uuid::Uuid;

use super::models::ParkingLotItem;
use super::{Database, DbError};

fn row_to_item(row: &Row<'_>) -> rusqlite::Result<ParkingLotItem> {
    Ok(ParkingLotItem {
        id: row.get("id")?,
        session_id: row.get("session_id")?,
        content: row.get("content")?,
        reviewed: row.get::<_, i64>("reviewed")? != 0,
        converted_task_id: row.get("converted_task_id")?,
        created_at: row.get("created_at")?,
    })
}

impl Database {
    pub fn list_parking_lot_items(&self) -> Result<Vec<ParkingLotItem>, DbError> {
        self.with_conn(|conn| {
            let mut stmt = conn.prepare(
                "SELECT * FROM parking_lot_items
                 ORDER BY reviewed ASC, created_at DESC",
            )?;
            let rows = stmt.query_map([], row_to_item)?;
            let mut items = Vec::new();
            for r in rows {
                items.push(r?);
            }
            Ok(items)
        })
    }

    pub fn get_parking_lot_item(&self, id: &str) -> Result<ParkingLotItem, DbError> {
        self.with_conn(|conn| {
            conn.query_row(
                "SELECT * FROM parking_lot_items WHERE id = ?1",
                params![id],
                row_to_item,
            )
            .optional()?
            .ok_or_else(|| DbError::NotFound(format!("Parking lot item {id} not found")))
        })
    }

    pub fn add_parking_lot_item(
        &self,
        content: &str,
        session_id: Option<&str>,
    ) -> Result<ParkingLotItem, DbError> {
        let trimmed = content.trim();
        if trimmed.is_empty() {
            return Err(DbError::Validation(
                "Write down the thought before saving it.".into(),
            ));
        }

        let id = Uuid::new_v4().to_string();
        let now = Utc::now().timestamp_millis();

        self.with_conn(|conn| {
            conn.execute(
                "INSERT INTO parking_lot_items (id, session_id, content, reviewed, created_at)
                 VALUES (?1, ?2, ?3, 0, ?4)",
                params![id, session_id, trimmed, now],
            )?;
            Ok(())
        })?;

        self.get_parking_lot_item(&id)
    }

    pub fn update_parking_lot_item(
        &self,
        id: &str,
        content: &str,
    ) -> Result<ParkingLotItem, DbError> {
        let trimmed = content.trim();
        if trimmed.is_empty() {
            return Err(DbError::Validation("Thought cannot be empty.".into()));
        }

        self.with_conn(|conn| {
            let affected = conn.execute(
                "UPDATE parking_lot_items SET content = ?1 WHERE id = ?2",
                params![trimmed, id],
            )?;
            if affected == 0 {
                return Err(DbError::NotFound(format!("Parking lot item {id} not found")));
            }
            Ok(())
        })?;

        self.get_parking_lot_item(id)
    }

    pub fn set_parking_lot_reviewed(
        &self,
        id: &str,
        reviewed: bool,
    ) -> Result<ParkingLotItem, DbError> {
        self.with_conn(|conn| {
            let affected = conn.execute(
                "UPDATE parking_lot_items SET reviewed = ?1 WHERE id = ?2",
                params![if reviewed { 1i64 } else { 0i64 }, id],
            )?;
            if affected == 0 {
                return Err(DbError::NotFound(format!("Parking lot item {id} not found")));
            }
            Ok(())
        })?;

        self.get_parking_lot_item(id)
    }

    pub fn mark_parking_lot_converted(
        &self,
        id: &str,
        task_id: &str,
    ) -> Result<ParkingLotItem, DbError> {
        self.with_conn(|conn| {
            let affected = conn.execute(
                "UPDATE parking_lot_items
                 SET reviewed = 1, converted_task_id = ?1
                 WHERE id = ?2",
                params![task_id, id],
            )?;
            if affected == 0 {
                return Err(DbError::NotFound(format!("Parking lot item {id} not found")));
            }
            Ok(())
        })?;

        self.get_parking_lot_item(id)
    }

    pub fn delete_parking_lot_item(&self, id: &str) -> Result<(), DbError> {
        self.with_conn(|conn| {
            let affected = conn.execute("DELETE FROM parking_lot_items WHERE id = ?1", params![id])?;
            if affected == 0 {
                return Err(DbError::NotFound(format!("Parking lot item {id} not found")));
            }
            Ok(())
        })
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parking_lot_crud_and_review_ordering() {
        let db = Database::open_in_memory().unwrap();

        let item1 = db.add_parking_lot_item("Call Alex back", None).unwrap();
        let item2 = db.add_parking_lot_item("Check electricity bill", None).unwrap();
        assert!(!item1.reviewed);

        let edited = db
            .update_parking_lot_item(&item1.id, "Call Alex at 6pm")
            .unwrap();
        assert_eq!(edited.content, "Call Alex at 6pm");

        db.set_parking_lot_reviewed(&item2.id, true).unwrap();

        let all = db.list_parking_lot_items().unwrap();
        assert_eq!(all.len(), 2);
        // Unreviewed items appear first
        assert_eq!(all[0].id, item1.id);
        assert!(all[1].reviewed);

        db.delete_parking_lot_item(&item1.id).unwrap();
        assert_eq!(db.list_parking_lot_items().unwrap().len(), 1);
    }
}
