//! 10-minute start nudge tracker.
//!
//! If the user picks a focus task and doesn't start a focus session within
//! `NUDGE_DELAY_MS` (default 10 minutes), emits a single gentle reminder
//! and never nags repeatedly for the same armed task.

pub const DEFAULT_NUDGE_DELAY_MS: i64 = 10 * 60 * 1000;

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct PendingNudge {
    pub task_id: String,
    pub task_title: String,
    pub first_step: String,
    pub armed_at_ms: i64,
    pub sent: bool,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct NudgePayload {
    pub task_id: String,
    pub task_title: String,
    pub first_step: String,
}

pub struct NudgeTracker {
    pending: Option<PendingNudge>,
    delay_ms: i64,
}

impl NudgeTracker {
    pub fn new(delay_ms: i64) -> Self {
        Self {
            pending: None,
            delay_ms,
        }
    }

    /// Arm a single reminder for a newly picked/selected task.
    pub fn arm(&mut self, task_id: String, task_title: String, first_step: String, now_ms: i64) {
        self.pending = Some(PendingNudge {
            task_id,
            task_title,
            first_step,
            armed_at_ms: now_ms,
            sent: false,
        });
    }

    /// Cancel any pending reminder (called whenever a focus session starts or task is completed/deleted).
    pub fn cancel(&mut self) {
        self.pending = None;
    }

    pub fn cancel_if_task(&mut self, task_id: &str) {
        if self.pending.as_ref().map(|p| p.task_id.as_str()) == Some(task_id) {
            self.pending = None;
        }
    }

    /// Check if the 10-minute wait elapsed; returns `Some(NudgePayload)` at most ONCE.
    pub fn poll(&mut self, now_ms: i64, session_active: bool) -> Option<NudgePayload> {
        if session_active {
            self.pending = None;
            return None;
        }
        let pending = self.pending.as_mut()?;
        if pending.sent {
            return None;
        }
        if now_ms.saturating_sub(pending.armed_at_ms) >= self.delay_ms {
            pending.sent = true;
            return Some(NudgePayload {
                task_id: pending.task_id.clone(),
                task_title: pending.task_title.clone(),
                first_step: pending.first_step.clone(),
            });
        }
        None
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn fires_once_after_ten_minutes_and_never_repeats() {
        let mut tracker = NudgeTracker::new(DEFAULT_NUDGE_DELAY_MS);
        let t0 = 1_700_000_000_000;
        tracker.arm("t1".into(), "Read paper".into(), "Open page 1".into(), t0);

        // Before 10 min -> nothing
        assert!(tracker.poll(t0 + 9 * 60 * 1000, false).is_none());

        // At 10 min -> fires once
        let fired = tracker.poll(t0 + 10 * 60 * 1000, false);
        assert!(fired.is_some());
        assert_eq!(fired.unwrap().task_id, "t1");

        // Later polls do NOT fire again
        assert!(tracker.poll(t0 + 25 * 60 * 1000, false).is_none());
    }

    #[test]
    fn cancels_immediately_if_session_starts() {
        let mut tracker = NudgeTracker::new(DEFAULT_NUDGE_DELAY_MS);
        let t0 = 1_700_000_000_000;
        tracker.arm("t1".into(), "Read paper".into(), "Open page 1".into(), t0);

        // Session became active -> cancels pending nudge
        assert!(tracker.poll(t0 + 10 * 60 * 1000, true).is_none());
        assert!(tracker.poll(t0 + 15 * 60 * 1000, false).is_none());
    }
}
