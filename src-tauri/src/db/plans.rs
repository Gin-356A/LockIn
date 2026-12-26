use chrono::{NaiveDate, Utc};
use rusqlite::{params, OptionalExtension, Row};
use uuid::Uuid;

use super::models::{
    CreateStudyPlanInput, CreateTaskInput, StudyPlanWithTopics, StudyTopic, Task,
    UpdateStudyPlanInput,
};
use super::tasks::MAX_DAILY_FOCUS_TASKS;
use super::{Database, DbError};

fn row_to_topic(row: &Row<'_>) -> rusqlite::Result<StudyTopic> {
    Ok(StudyTopic {
        id: row.get("id")?,
        plan_id: row.get("plan_id")?,
        title: row.get("title")?,
        start_date: row.get("start_date")?,
        deadline: row.get("deadline")?,
        position: row.get("position")?,
        completed: row.get::<_, i64>("completed")? != 0,
        completed_at: row.get("completed_at")?,
        linked_task_id: row.get("linked_task_id")?,
        created_at: row.get("created_at")?,
    })
}

pub(crate) fn validate_deadline(deadline: Option<&str>) -> Result<Option<String>, DbError> {
    let Some(raw) = deadline.map(str::trim).filter(|s| !s.is_empty()) else {
        return Ok(None);
    };
    NaiveDate::parse_from_str(raw, "%Y-%m-%d")
        .map_err(|_| DbError::Validation("Date must be a valid YYYY-MM-DD date.".into()))?;
    Ok(Some(raw.to_string()))
}

pub(crate) fn validate_date_range(
    start_date: Option<&str>,
    deadline: Option<&str>,
) -> Result<(Option<String>, Option<String>), DbError> {
    let start = validate_deadline(start_date)?;
    let end = validate_deadline(deadline)?;
    if let (Some(s), Some(e)) = (&start, &end) {
        if s > e {
            return Err(DbError::Validation(
                "Start date cannot be after the deadline.".into(),
            ));
        }
    }
    Ok((start, end))
}

impl Database {
    pub fn list_study_plans(&self) -> Result<Vec<StudyPlanWithTopics>, DbError> {
        self.with_conn(|conn| {
            let mut plan_stmt = conn.prepare(
                "SELECT id, title, start_date, deadline, notes, created_at, updated_at
                 FROM study_plans
                 ORDER BY
                   CASE WHEN deadline IS NULL THEN 1 ELSE 0 END,
                   deadline ASC,
                   created_at DESC",
            )?;

            let plans_raw: Vec<(
                String,
                String,
                Option<String>,
                Option<String>,
                Option<String>,
                i64,
                i64,
            )> = plan_stmt
                .query_map([], |r| {
                    Ok((
                        r.get(0)?,
                        r.get(1)?,
                        r.get(2)?,
                        r.get(3)?,
                        r.get(4)?,
                        r.get(5)?,
                        r.get(6)?,
                    ))
                })?
                .collect::<Result<_, _>>()?;

            let mut topic_stmt = conn.prepare(
                "SELECT * FROM study_topics
                 WHERE plan_id = ?1
                 ORDER BY position ASC, created_at ASC",
            )?;

            let mut out = Vec::with_capacity(plans_raw.len());
            for (id, title, start_date, deadline, notes, created_at, updated_at) in plans_raw {
                let topics: Vec<StudyTopic> = topic_stmt
                    .query_map(params![id], row_to_topic)?
                    .collect::<Result<_, _>>()?;
                out.push(StudyPlanWithTopics {
                    id,
                    title,
                    start_date,
                    deadline,
                    notes,
                    created_at,
                    updated_at,
                    topics,
                });
            }
            Ok(out)
        })
    }

    pub fn get_study_plan(&self, plan_id: &str) -> Result<StudyPlanWithTopics, DbError> {
        self.list_study_plans()?
            .into_iter()
            .find(|p| p.id == plan_id)
            .ok_or_else(|| DbError::NotFound(format!("Study plan {plan_id} not found")))
    }

    pub fn create_study_plan(
        &self,
        input: CreateStudyPlanInput,
    ) -> Result<StudyPlanWithTopics, DbError> {
        let title = input.title.trim().to_string();
        if title.is_empty() {
            return Err(DbError::Validation("Plan title is required.".into()));
        }
        let (start_date, deadline) =
            validate_date_range(input.start_date.as_deref(), input.deadline.as_deref())?;
        let notes = input
            .notes
            .map(|n| n.trim().to_string())
            .filter(|n| !n.is_empty());

        let id = Uuid::new_v4().to_string();
        let now = Utc::now().timestamp_millis();

        self.with_conn(|conn| {
            conn.execute(
                "INSERT INTO study_plans (id, title, start_date, deadline, notes, created_at, updated_at)
                 VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)",
                params![id, title, start_date, deadline, notes, now, now],
            )?;
            Ok(())
        })?;

        if let Some(topics) = input.initial_topics {
            let cleaned: Vec<String> = topics
                .into_iter()
                .map(|t| t.trim().to_string())
                .filter(|t| !t.is_empty())
                .collect();
            if !cleaned.is_empty() {
                self.add_study_topics(&id, &cleaned)?;
            }
        }

        self.get_study_plan(&id)
    }

    pub fn update_study_plan(
        &self,
        input: UpdateStudyPlanInput,
    ) -> Result<StudyPlanWithTopics, DbError> {
        let title = input.title.trim().to_string();
        if title.is_empty() {
            return Err(DbError::Validation("Plan title is required.".into()));
        }
        let (start_date, deadline) =
            validate_date_range(input.start_date.as_deref(), input.deadline.as_deref())?;
        let notes = input
            .notes
            .map(|n| n.trim().to_string())
            .filter(|n| !n.is_empty());
        let now = Utc::now().timestamp_millis();

        self.with_conn(|conn| {
            let affected = conn.execute(
                "UPDATE study_plans
                 SET title = ?1, start_date = ?2, deadline = ?3, notes = ?4, updated_at = ?5
                 WHERE id = ?6",
                params![title, start_date, deadline, notes, now, input.id],
            )?;
            if affected == 0 {
                return Err(DbError::NotFound(format!(
                    "Study plan {} not found",
                    input.id
                )));
            }
            Ok(())
        })?;

        self.get_study_plan(&input.id)
    }

    pub fn delete_study_plan(&self, plan_id: &str) -> Result<(), DbError> {
        self.with_conn(|conn| {
            let affected = conn.execute("DELETE FROM study_plans WHERE id = ?1", params![plan_id])?;
            if affected == 0 {
                return Err(DbError::NotFound(format!("Study plan {plan_id} not found")));
            }
            Ok(())
        })
    }

    pub fn add_study_topics(
        &self,
        plan_id: &str,
        titles: &[String],
    ) -> Result<StudyPlanWithTopics, DbError> {
        let cleaned: Vec<String> = titles
            .iter()
            .map(|t| t.trim().to_string())
            .filter(|t| !t.is_empty())
            .collect();
        if cleaned.is_empty() {
            return Err(DbError::Validation("Enter at least one topic.".into()));
        }

        let now = Utc::now().timestamp_millis();
        self.with_conn(|conn| {
            let max_pos: i64 = conn.query_row(
                "SELECT COALESCE(MAX(position), -1) FROM study_topics WHERE plan_id = ?1",
                params![plan_id],
                |r| r.get(0),
            )?;
            for (idx, title) in cleaned.iter().enumerate() {
                let topic_id = Uuid::new_v4().to_string();
                let pos = max_pos + 1 + (idx as i64);
                conn.execute(
                    "INSERT INTO study_topics (id, plan_id, title, position, completed, created_at)
                     VALUES (?1, ?2, ?3, ?4, 0, ?5)",
                    params![topic_id, plan_id, title, pos, now],
                )?;
            }
            conn.execute(
                "UPDATE study_plans SET updated_at = ?1 WHERE id = ?2",
                params![now, plan_id],
            )?;
            Ok(())
        })?;

        self.get_study_plan(plan_id)
    }

    pub fn toggle_study_topic(&self, topic_id: &str) -> Result<StudyTopic, DbError> {
        let now = Utc::now().timestamp_millis();
        self.with_conn(|conn| {
            let current: Option<i64> = conn
                .query_row(
                    "SELECT completed FROM study_topics WHERE id = ?1",
                    params![topic_id],
                    |r| r.get(0),
                )
                .optional()?;
            let Some(was_done) = current else {
                return Err(DbError::NotFound(format!("Topic {topic_id} not found")));
            };
            let (next_done, completed_at) = if was_done != 0 {
                (0i64, None)
            } else {
                (1i64, Some(now))
            };
            conn.execute(
                "UPDATE study_topics SET completed = ?1, completed_at = ?2 WHERE id = ?3",
                params![next_done, completed_at, topic_id],
            )?;
            conn.query_row(
                "SELECT * FROM study_topics WHERE id = ?1",
                params![topic_id],
                row_to_topic,
            )
            .map_err(DbError::from)
        })
    }

    pub fn set_study_topic_deadline(
        &self,
        topic_id: &str,
        deadline: Option<&str>,
    ) -> Result<StudyTopic, DbError> {
        let existing_start: Option<String> = self.with_conn(|conn| {
            conn.query_row(
                "SELECT start_date FROM study_topics WHERE id = ?1",
                params![topic_id],
                |r| r.get(0),
            )
            .optional()?
            .ok_or_else(|| DbError::NotFound(format!("Topic {topic_id} not found")))
        })?;
        self.set_study_topic_dates(topic_id, existing_start.as_deref(), deadline)
    }

    pub fn set_study_topic_dates(
        &self,
        topic_id: &str,
        start_date: Option<&str>,
        deadline: Option<&str>,
    ) -> Result<StudyTopic, DbError> {
        let (validated_start, validated_deadline) = validate_date_range(start_date, deadline)?;
        let now = Utc::now().timestamp_millis();
        self.with_conn(|conn| {
            let plan_id: Option<String> = conn
                .query_row(
                    "SELECT plan_id FROM study_topics WHERE id = ?1",
                    params![topic_id],
                    |r| r.get(0),
                )
                .optional()?;
            let Some(plan_id) = plan_id else {
                return Err(DbError::NotFound(format!("Topic {topic_id} not found")));
            };
            conn.execute(
                "UPDATE study_topics SET start_date = ?1, deadline = ?2 WHERE id = ?3",
                params![validated_start, validated_deadline, topic_id],
            )?;
            conn.execute(
                "UPDATE study_plans SET updated_at = ?1 WHERE id = ?2",
                params![now, plan_id],
            )?;
            conn.query_row(
                "SELECT * FROM study_topics WHERE id = ?1",
                params![topic_id],
                row_to_topic,
            )
            .map_err(DbError::from)
        })
    }

    pub fn delete_study_topic(&self, topic_id: &str) -> Result<(), DbError> {
        self.with_conn(|conn| {
            let affected = conn.execute("DELETE FROM study_topics WHERE id = ?1", params![topic_id])?;
            if affected == 0 {
                return Err(DbError::NotFound(format!("Topic {topic_id} not found")));
            }
            Ok(())
        })
    }

    /// Creates a task from an uncovered topic and adds it to Today's Focus if a slot is open
    /// (otherwise places it in the task list so nothing fails unexpectedly).
    pub fn send_topic_to_today(
        &self,
        topic_id: &str,
        first_step: &str,
        today: &str,
    ) -> Result<(Task, bool), DbError> {
        let (plan_title, topic_title, topic_deadline, plan_deadline): (
            String,
            String,
            Option<String>,
            Option<String>,
        ) = self.with_conn(|conn| {
            conn.query_row(
                "SELECT p.title, t.title, t.deadline, p.deadline
                 FROM study_topics t
                 JOIN study_plans p ON p.id = t.plan_id
                 WHERE t.id = ?1",
                params![topic_id],
                |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?, r.get(3)?)),
            )
            .optional()?
            .ok_or_else(|| DbError::NotFound(format!("Topic {topic_id} not found")))
        })?;

        let focus_count = self.count_focus_tasks_for_date(today)?;
        let can_focus_today = focus_count < MAX_DAILY_FOCUS_TASKS;
        let effective_deadline = topic_deadline.or(plan_deadline);

        let created = self.create_task(
            CreateTaskInput {
                title: format!("{plan_title}: {topic_title}"),
                first_step: first_step.to_string(),
                focus_today: Some(can_focus_today),
                deadline: effective_deadline,
                resource_type: None,
                pdf_path: None,
                pdf_paths: None,
                youtube_url: None,
            },
            today,
        )?;

        self.with_conn(|conn| {
            conn.execute(
                "UPDATE study_topics SET linked_task_id = ?1 WHERE id = ?2",
                params![created.id, topic_id],
            )?;
            Ok(())
        })?;

        Ok((created, can_focus_today))
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn study_plans_and_topics_crud_and_send_to_today() {
        let db = Database::open_in_memory().unwrap();
        let today = "2026-12-22";

        let plan = db
            .create_study_plan(CreateStudyPlanInput {
                title: "Operating Systems Midterm".into(),
                start_date: Some("2026-12-26".into()),
                deadline: Some("2027-01-15".into()),
                notes: Some("Focus on chapters 1-5".into()),
                initial_topics: Some(vec![
                    "Processes".into(),
                    "Threads".into(),
                    "CPU Scheduling".into(),
                ]),
            })
            .unwrap();
        assert_eq!(plan.topics.len(), 3);
        assert_eq!(plan.start_date.as_deref(), Some("2026-12-26"));
        assert_eq!(plan.deadline.as_deref(), Some("2027-01-15"));

        // Reject plan where start_date is after deadline
        assert!(db
            .create_study_plan(CreateStudyPlanInput {
                title: "Invalid range".into(),
                start_date: Some("2027-02-01".into()),
                deadline: Some("2027-01-15".into()),
                notes: None,
                initial_topics: None,
            })
            .is_err());

        // Set topic start date + deadline and reject inverted range
        let topic_dates = db
            .set_study_topic_dates(&plan.topics[0].id, Some("2026-12-28"), Some("2027-01-03"))
            .unwrap();
        assert_eq!(topic_dates.start_date.as_deref(), Some("2026-12-28"));
        assert_eq!(topic_dates.deadline.as_deref(), Some("2027-01-03"));
        assert!(db
            .set_study_topic_dates(&plan.topics[0].id, Some("2027-01-10"), Some("2027-01-03"))
            .is_err());

        // Toggle first topic complete
        let toggled = db.toggle_study_topic(&plan.topics[0].id).unwrap();
        assert!(toggled.completed);
        assert!(toggled.completed_at.is_some());

        // Set per-topic deadline, validate bad date rejection, and verify send_topic_to_today inherits it
        let with_deadline = db
            .set_study_topic_deadline(&plan.topics[1].id, Some("2027-01-04"))
            .unwrap();
        assert_eq!(with_deadline.deadline.as_deref(), Some("2027-01-04"));
        assert!(db
            .set_study_topic_deadline(&plan.topics[1].id, Some("not-a-date"))
            .is_err());

        // Send second topic to Today's Focus (should inherit topic's own deadline)
        let (task, added_to_today) = db
            .send_topic_to_today(
                &plan.topics[1].id,
                "Read first 2 pages on threads",
                today,
            )
            .unwrap();
        assert!(added_to_today);
        assert_eq!(task.title, "Operating Systems Midterm: Threads");
        assert_eq!(task.focus_date.as_deref(), Some(today));
        assert_eq!(task.deadline.as_deref(), Some("2027-01-04"));

        // Clearing topic deadline works and third topic falls back to plan deadline when sent
        let cleared_topic = db
            .set_study_topic_deadline(&plan.topics[1].id, None)
            .unwrap();
        assert_eq!(cleared_topic.deadline, None);

        let (task2, _) = db
            .send_topic_to_today(&plan.topics[2].id, "Skim scheduling notes", today)
            .unwrap();
        assert_eq!(task2.deadline.as_deref(), Some("2027-01-15"));

        // Add more topics & cascade delete plan
        let updated = db
            .add_study_topics(&plan.id, &["Deadlocks".into()])
            .unwrap();
        assert_eq!(updated.topics.len(), 4);

        db.delete_study_plan(&plan.id).unwrap();
        assert!(db.list_study_plans().unwrap().is_empty());
    }
}
