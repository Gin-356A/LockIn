use serde::{Deserialize, Serialize};

use crate::db::models::TimerSettings;

/// Wall-clock jump threshold that indicates the machine slept or was suspended.
pub const SLEEP_THRESHOLD_MS: i64 = 30_000;

#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub enum TimerPhase {
    Work,
    ShortBreak,
    LongBreak,
}

impl TimerPhase {
    pub fn as_str(&self) -> &'static str {
        match self {
            TimerPhase::Work => "work",
            TimerPhase::ShortBreak => "short_break",
            TimerPhase::LongBreak => "long_break",
        }
    }

    pub fn label(&self) -> &'static str {
        match self {
            TimerPhase::Work => "Focus",
            TimerPhase::ShortBreak => "Short Break",
            TimerPhase::LongBreak => "Long Break",
        }
    }
}

#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub enum TimerStatus {
    Idle,
    Running,
    Paused,
    AwaitingSleepDecision,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct TimerSnapshot {
    pub status: TimerStatus,
    pub phase: TimerPhase,
    pub mode: String,
    pub task_id: Option<String>,
    pub session_id: Option<String>,
    pub round_number: u32,
    pub rounds_before_long_break: u32,
    pub planned_seconds: u64,
    pub elapsed_seconds: u64,
    pub remaining_seconds: u64,
    pub pending_sleep_seconds: u64,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct CompletedSessionInfo {
    pub session_id: String,
    pub task_id: String,
    pub mode: String,
    pub completed_phase: TimerPhase,
    pub next_phase: TimerPhase,
    pub actual_seconds: u64,
    pub remaining_full_work_seconds: u64,
    pub sleep_detected_seconds: u64,
    pub sleep_counted: Option<bool>,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct StoppedSessionInfo {
    pub session_id: String,
    pub actual_seconds: u64,
    pub sleep_detected_seconds: u64,
    pub sleep_counted: Option<bool>,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum TickOutcome {
    NoChange,
    Ticked,
    SleepDetected { sleep_seconds: u64 },
    Completed(CompletedSessionInfo),
}

pub struct TimerEngine {
    settings: TimerSettings,
    status: TimerStatus,
    phase: TimerPhase,
    mode: String,
    task_id: Option<String>,
    session_id: Option<String>,
    round_number: u32,
    planned_seconds: u64,
    accumulated_ms: u64,
    segment_start_wall_ms: Option<i64>,
    last_tick_wall_ms: Option<i64>,
    pending_sleep_seconds: u64,
    sleep_detected_seconds: u64,
    sleep_counted: Option<bool>,
}

impl TimerEngine {
    pub fn new(settings: TimerSettings) -> Self {
        let planned_seconds = u64::from(settings.work_minutes) * 60;
        Self {
            settings,
            status: TimerStatus::Idle,
            phase: TimerPhase::Work,
            mode: "pomodoro".to_string(),
            task_id: None,
            session_id: None,
            round_number: 1,
            planned_seconds,
            accumulated_ms: 0,
            segment_start_wall_ms: None,
            last_tick_wall_ms: None,
            pending_sleep_seconds: 0,
            sleep_detected_seconds: 0,
            sleep_counted: None,
        }
    }

    pub fn update_settings(&mut self, settings: TimerSettings) {
        self.settings = settings;
        if self.status == TimerStatus::Idle {
            self.planned_seconds = self.duration_for_phase(self.phase);
        }
    }

    pub fn settings(&self) -> &TimerSettings {
        &self.settings
    }

    pub fn phase(&self) -> TimerPhase {
        self.phase
    }

    pub fn round_number(&self) -> u32 {
        self.round_number
    }

    pub fn status(&self) -> TimerStatus {
        self.status
    }

    pub fn duration_for_phase(&self, phase: TimerPhase) -> u64 {
        match phase {
            TimerPhase::Work => u64::from(self.settings.work_minutes) * 60,
            TimerPhase::ShortBreak => u64::from(self.settings.short_break_minutes) * 60,
            TimerPhase::LongBreak => u64::from(self.settings.long_break_minutes) * 60,
        }
    }

    fn current_elapsed_ms(&self, now_wall_ms: i64) -> u64 {
        match (self.status, self.segment_start_wall_ms) {
            (TimerStatus::Running, Some(start_ms)) => {
                let delta = now_wall_ms.saturating_sub(start_ms).max(0) as u64;
                self.accumulated_ms.saturating_add(delta)
            }
            _ => self.accumulated_ms,
        }
    }

    pub fn snapshot(&self, now_wall_ms: i64) -> TimerSnapshot {
        let elapsed_ms = self.current_elapsed_ms(now_wall_ms);
        let planned_ms = self.planned_seconds * 1000;
        let clamped_elapsed_ms = elapsed_ms.min(planned_ms);
        let remaining_ms = planned_ms.saturating_sub(clamped_elapsed_ms);

        TimerSnapshot {
            status: self.status,
            phase: self.phase,
            mode: self.mode.clone(),
            task_id: self.task_id.clone(),
            session_id: self.session_id.clone(),
            round_number: self.round_number,
            rounds_before_long_break: self.settings.rounds_before_long_break,
            planned_seconds: self.planned_seconds,
            elapsed_seconds: clamped_elapsed_ms / 1000,
            remaining_seconds: (remaining_ms + 999) / 1000,
            pending_sleep_seconds: self.pending_sleep_seconds,
        }
    }

    pub fn start_session(
        &mut self,
        task_id: String,
        session_id: String,
        phase: TimerPhase,
        mode: String,
        planned_seconds: u64,
        now_wall_ms: i64,
    ) -> Result<(), String> {
        if self.status != TimerStatus::Idle {
            return Err("A focus session is already active. Pause or stop it first.".into());
        }
        self.task_id = Some(task_id);
        self.session_id = Some(session_id);
        self.phase = phase;
        self.mode = mode;
        self.planned_seconds = planned_seconds;
        self.accumulated_ms = 0;
        self.segment_start_wall_ms = Some(now_wall_ms);
        self.last_tick_wall_ms = Some(now_wall_ms);
        self.pending_sleep_seconds = 0;
        self.sleep_detected_seconds = 0;
        self.sleep_counted = None;
        self.status = TimerStatus::Running;
        Ok(())
    }

    pub fn pause(&mut self, now_wall_ms: i64) -> Result<(), String> {
        if self.status != TimerStatus::Running {
            return Err("Timer is not running.".into());
        }
        self.accumulated_ms = self.current_elapsed_ms(now_wall_ms);
        self.segment_start_wall_ms = None;
        self.last_tick_wall_ms = None;
        self.status = TimerStatus::Paused;
        Ok(())
    }

    pub fn resume(&mut self, now_wall_ms: i64) -> Result<(), String> {
        if self.status != TimerStatus::Paused {
            return Err("Timer is not paused.".into());
        }
        self.segment_start_wall_ms = Some(now_wall_ms);
        self.last_tick_wall_ms = Some(now_wall_ms);
        self.status = TimerStatus::Running;
        Ok(())
    }

    pub fn tick(&mut self, now_wall_ms: i64) -> TickOutcome {
        if self.status != TimerStatus::Running {
            return TickOutcome::NoChange;
        }

        let last_wall = self.last_tick_wall_ms.unwrap_or(now_wall_ms);
        let wall_gap_ms = now_wall_ms.saturating_sub(last_wall);

        // Detect system sleep/suspend via large wall-clock jump between regular ticks.
        if wall_gap_ms >= SLEEP_THRESHOLD_MS {
            if let Some(start_ms) = self.segment_start_wall_ms {
                let pre_sleep_delta = last_wall.saturating_sub(start_ms).max(0) as u64;
                self.accumulated_ms = self.accumulated_ms.saturating_add(pre_sleep_delta);
            }
            let sleep_seconds = (wall_gap_ms / 1000) as u64;
            self.pending_sleep_seconds = sleep_seconds;
            self.segment_start_wall_ms = None;
            self.last_tick_wall_ms = None;
            self.status = TimerStatus::AwaitingSleepDecision;
            return TickOutcome::SleepDetected { sleep_seconds };
        }

        // Guard against backward clock adjustments (e.g., NTP sync)
        if now_wall_ms < last_wall {
            self.last_tick_wall_ms = Some(now_wall_ms);
            return TickOutcome::Ticked;
        }

        self.last_tick_wall_ms = Some(now_wall_ms);
        let elapsed_ms = self.current_elapsed_ms(now_wall_ms);
        if elapsed_ms >= self.planned_seconds * 1000 {
            let info = self.complete_current_phase();
            return TickOutcome::Completed(info);
        }

        TickOutcome::Ticked
    }

    pub fn resolve_sleep(
        &mut self,
        count_time: bool,
        now_wall_ms: i64,
    ) -> Result<TickOutcome, String> {
        if self.status != TimerStatus::AwaitingSleepDecision {
            return Err("No pending sleep decision.".into());
        }

        let sleep_secs = self.pending_sleep_seconds;
        self.sleep_detected_seconds = self.sleep_detected_seconds.saturating_add(sleep_secs);
        self.sleep_counted = Some(count_time);
        self.pending_sleep_seconds = 0;

        if count_time {
            self.accumulated_ms = self.accumulated_ms.saturating_add(sleep_secs * 1000);
            if self.accumulated_ms >= self.planned_seconds * 1000 {
                let info = self.complete_current_phase();
                return Ok(TickOutcome::Completed(info));
            }
        }

        // Resume cleanly from now with exact remaining time
        self.segment_start_wall_ms = Some(now_wall_ms);
        self.last_tick_wall_ms = Some(now_wall_ms);
        self.status = TimerStatus::Running;
        Ok(TickOutcome::Ticked)
    }

    pub fn stop_early(&mut self, now_wall_ms: i64) -> Result<StoppedSessionInfo, String> {
        if self.status == TimerStatus::Idle {
            return Err("No active session to stop.".into());
        }

        let elapsed_ms = self.current_elapsed_ms(now_wall_ms);
        let session_id = self
            .session_id
            .take()
            .ok_or_else(|| "Missing active session id.".to_string())?;

        let info = StoppedSessionInfo {
            session_id,
            actual_seconds: elapsed_ms / 1000,
            sleep_detected_seconds: self.sleep_detected_seconds,
            sleep_counted: self.sleep_counted,
        };

        self.status = TimerStatus::Idle;
        self.task_id = None;
        self.accumulated_ms = 0;
        self.segment_start_wall_ms = None;
        self.last_tick_wall_ms = None;
        self.pending_sleep_seconds = 0;
        self.sleep_detected_seconds = 0;
        self.sleep_counted = None;
        self.planned_seconds = self.duration_for_phase(self.phase);

        Ok(info)
    }

    pub fn reset_if_task(&mut self, task_id: &str) -> bool {
        if self.task_id.as_deref() == Some(task_id) {
            self.status = TimerStatus::Idle;
            self.task_id = None;
            self.session_id = None;
            self.accumulated_ms = 0;
            self.segment_start_wall_ms = None;
            self.last_tick_wall_ms = None;
            self.pending_sleep_seconds = 0;
            self.sleep_detected_seconds = 0;
            self.sleep_counted = None;
            self.planned_seconds = self.duration_for_phase(self.phase);
            return true;
        }
        false
    }

    pub fn set_idle_phase(&mut self, phase: TimerPhase) -> Result<(), String> {
        if self.status != TimerStatus::Idle {
            return Err("Stop the current session before switching phase.".into());
        }
        self.phase = phase;
        self.planned_seconds = self.duration_for_phase(phase);
        self.accumulated_ms = 0;
        Ok(())
    }

    fn complete_current_phase(&mut self) -> CompletedSessionInfo {
        let completed_phase = self.phase;
        let completed_mode = self.mode.clone();
        let session_id = self.session_id.take().unwrap_or_default();
        let task_id = self.task_id.take().unwrap_or_default();
        let actual_seconds = self.planned_seconds;
        let sleep_detected_seconds = self.sleep_detected_seconds;
        let sleep_counted = self.sleep_counted;

        let full_work_secs = self.duration_for_phase(TimerPhase::Work);
        let remaining_full_work_seconds = if completed_mode == "five_min" && completed_phase == TimerPhase::Work {
            full_work_secs.saturating_sub(actual_seconds)
        } else {
            0
        };

        let next_phase = match completed_phase {
            TimerPhase::Work if completed_mode == "five_min" => TimerPhase::Work,
            TimerPhase::Work => {
                if self.round_number >= self.settings.rounds_before_long_break {
                    TimerPhase::LongBreak
                } else {
                    TimerPhase::ShortBreak
                }
            }
            TimerPhase::ShortBreak => {
                self.round_number += 1;
                TimerPhase::Work
            }
            TimerPhase::LongBreak => {
                self.round_number = 1;
                TimerPhase::Work
            }
        };

        self.status = TimerStatus::Idle;
        self.phase = next_phase;
        self.mode = "pomodoro".to_string();
        self.planned_seconds = self.duration_for_phase(next_phase);
        self.accumulated_ms = 0;
        self.segment_start_wall_ms = None;
        self.last_tick_wall_ms = None;
        self.pending_sleep_seconds = 0;
        self.sleep_detected_seconds = 0;
        self.sleep_counted = None;

        CompletedSessionInfo {
            session_id,
            task_id,
            mode: completed_mode,
            completed_phase,
            next_phase,
            actual_seconds,
            remaining_full_work_seconds,
            sleep_detected_seconds,
            sleep_counted,
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn test_settings() -> TimerSettings {
        TimerSettings {
            work_minutes: 25,
            short_break_minutes: 5,
            long_break_minutes: 15,
            rounds_before_long_break: 4,
        }
    }

    #[test]
    fn countdown_pause_resume_and_completion() {
        let mut engine = TimerEngine::new(test_settings());
        let t0 = 1_700_000_000_000;

        engine
            .start_session("task-1".into(), "sess-1".into(), TimerPhase::Work, "pomodoro".into(), 60, t0)
            .unwrap();

        // Advance 20 seconds in 1-second ticks
        for sec in 1..=20 {
            assert_eq!(engine.tick(t0 + sec * 1000), TickOutcome::Ticked);
        }
        let snap = engine.snapshot(t0 + 20_000);
        assert_eq!(snap.elapsed_seconds, 20);
        assert_eq!(snap.remaining_seconds, 40);

        // Pause for 5 minutes (300s) — remaining time must NOT decrease
        engine.pause(t0 + 20_000).unwrap();
        let t_resume = t0 + 320_000;
        assert_eq!(engine.tick(t_resume), TickOutcome::NoChange);
        assert_eq!(engine.snapshot(t_resume).remaining_seconds, 40);

        // Resume and finish remaining 40 seconds
        engine.resume(t_resume).unwrap();
        for sec in 1..40 {
            assert_eq!(engine.tick(t_resume + sec * 1000), TickOutcome::Ticked);
        }
        match engine.tick(t_resume + 40_000) {
            TickOutcome::Completed(info) => {
                assert_eq!(info.completed_phase, TimerPhase::Work);
                assert_eq!(info.next_phase, TimerPhase::ShortBreak);
                assert_eq!(info.actual_seconds, 60);
            }
            other => panic!("Expected completion, got {other:?}"),
        }
        assert_eq!(engine.phase(), TimerPhase::ShortBreak);
        assert_eq!(engine.status(), TimerStatus::Idle);
    }

    #[test]
    fn four_work_rounds_trigger_long_break_then_reset() {
        let mut engine = TimerEngine::new(test_settings());
        let mut now = 1_700_000_000_000;

        for expected_round in 1..=4 {
            assert_eq!(engine.phase(), TimerPhase::Work);
            assert_eq!(engine.round_number(), expected_round);
            engine
                .start_session("t".into(), format!("w-{expected_round}"), TimerPhase::Work, "pomodoro".into(), 10, now)
                .unwrap();
            now += 10_000;
            let outcome = engine.tick(now);
            match outcome {
                TickOutcome::Completed(info) => {
                    if expected_round < 4 {
                        assert_eq!(info.next_phase, TimerPhase::ShortBreak);
                    } else {
                        assert_eq!(info.next_phase, TimerPhase::LongBreak);
                    }
                }
                other => panic!("Expected work completion, got {other:?}"),
            }

            // Complete the break
            let break_phase = engine.phase();
            engine
                .start_session("t".into(), format!("b-{expected_round}"), break_phase, "pomodoro".into(), 10, now)
                .unwrap();
            now += 10_000;
            assert!(matches!(engine.tick(now), TickOutcome::Completed(_)));
        }

        // After long break, round resets back to 1
        assert_eq!(engine.phase(), TimerPhase::Work);
        assert_eq!(engine.round_number(), 1);
    }

    #[test]
    fn detects_sleep_and_respects_discard_choice() {
        let mut engine = TimerEngine::new(test_settings());
        let t0 = 1_700_000_000_000;

        engine
            .start_session("t".into(), "s".into(), TimerPhase::Work, "pomodoro".into(), 600, t0)
            .unwrap();

        // Work 60s normally (10s ticks, all < 30s threshold)
        for i in 1..=6 {
            assert_eq!(engine.tick(t0 + i * 10_000), TickOutcome::Ticked);
        }

        // Laptop sleeps for 10 minutes (600s)
        let wake_time = t0 + 60_000 + 600_000;
        assert_eq!(
            engine.tick(wake_time),
            TickOutcome::SleepDetected { sleep_seconds: 600 }
        );
        assert_eq!(engine.status(), TimerStatus::AwaitingSleepDecision);
        assert_eq!(engine.snapshot(wake_time).pending_sleep_seconds, 600);
        // Pre-sleep 60s is preserved
        assert_eq!(engine.snapshot(wake_time).elapsed_seconds, 60);

        // User chooses NOT to count sleep time
        let res = engine.resolve_sleep(false, wake_time + 2_000).unwrap();
        assert_eq!(res, TickOutcome::Ticked);
        assert_eq!(engine.status(), TimerStatus::Running);
        assert_eq!(engine.snapshot(wake_time + 2_000).remaining_seconds, 540);
    }

    #[test]
    fn detects_sleep_and_counts_time_when_user_agrees() {
        let mut engine = TimerEngine::new(test_settings());
        let t0 = 1_700_000_000_000;

        engine
            .start_session("t".into(), "s".into(), TimerPhase::Work, "pomodoro".into(), 300, t0)
            .unwrap();

        // 10s elapsed, then laptop sleeps 400s (exceeding remaining 290s)
        assert_eq!(engine.tick(t0 + 10_000), TickOutcome::Ticked);
        let wake_time = t0 + 10_000 + 400_000;
        assert_eq!(
            engine.tick(wake_time),
            TickOutcome::SleepDetected { sleep_seconds: 400 }
        );

        // User chooses to count sleep time -> session completes immediately
        let res = engine.resolve_sleep(true, wake_time + 1_000).unwrap();
        match res {
            TickOutcome::Completed(info) => {
                assert_eq!(info.sleep_detected_seconds, 400);
                assert_eq!(info.sleep_counted, Some(true));
                assert_eq!(info.actual_seconds, 300);
            }
            other => panic!("Expected completion, got {other:?}"),
        }
    }

    #[test]
    fn early_stop_records_exact_elapsed_time() {
        let mut engine = TimerEngine::new(test_settings());
        let t0 = 1_700_000_000_000;

        engine
            .start_session("t".into(), "sess-early".into(), TimerPhase::Work, "pomodoro".into(), 1500, t0)
            .unwrap();
        engine.tick(t0 + 15_000);
        let stopped = engine.stop_early(t0 + 25_000).unwrap();
        assert_eq!(stopped.session_id, "sess-early");
        assert_eq!(stopped.actual_seconds, 25);
        assert_eq!(engine.status(), TimerStatus::Idle);
    }

    #[test]
    fn five_minute_start_offers_remaining_twenty_minutes() {
        let mut engine = TimerEngine::new(test_settings());
        let t0 = 1_700_000_000_000;

        engine
            .start_session(
                "t".into(),
                "s-5".into(),
                TimerPhase::Work,
                "five_min".into(),
                300,
                t0,
            )
            .unwrap();

        // Advance in 20s increments (<30s sleep threshold) to 300s
        let mut now = t0;
        for _ in 0..14 {
            now += 20_000;
            assert_eq!(engine.tick(now), TickOutcome::Ticked);
        }
        now += 20_000;
        match engine.tick(now) {
            TickOutcome::Completed(info) => {
                assert_eq!(info.mode, "five_min");
                assert_eq!(info.actual_seconds, 300);
                assert_eq!(info.remaining_full_work_seconds, 1200); // 20 min left of 25
                assert_eq!(info.next_phase, TimerPhase::Work);
            }
            other => panic!("Expected 5-min completion, got {other:?}"),
        }
    }

    #[test]
    fn stop_early_clears_task_id_so_next_task_can_start() {
        let mut engine = TimerEngine::new(test_settings());
        let t0 = 1_700_000_000_000;

        engine
            .start_session("task-a".into(), "sess-a".into(), TimerPhase::Work, "pomodoro".into(), 1500, t0)
            .unwrap();
        engine.stop_early(t0 + 10_000).unwrap();

        let idle_snap = engine.snapshot(t0 + 10_000);
        assert_eq!(idle_snap.status, TimerStatus::Idle);
        assert_eq!(idle_snap.task_id, None);
        assert_eq!(idle_snap.session_id, None);

        // Immediately starting a different task works cleanly
        engine
            .start_session("task-b".into(), "sess-b".into(), TimerPhase::Work, "pomodoro".into(), 1500, t0 + 11_000)
            .unwrap();
        assert_eq!(engine.snapshot(t0 + 11_000).task_id.as_deref(), Some("task-b"));
    }

    #[test]
    fn completion_clears_task_id_when_returning_to_idle() {
        let mut engine = TimerEngine::new(test_settings());
        let t0 = 1_700_000_000_000;

        engine
            .start_session("task-a".into(), "sess-a".into(), TimerPhase::Work, "pomodoro".into(), 10, t0)
            .unwrap();
        match engine.tick(t0 + 10_000) {
            TickOutcome::Completed(info) => assert_eq!(info.task_id, "task-a"),
            other => panic!("Expected completion, got {other:?}"),
        }

        let idle_snap = engine.snapshot(t0 + 10_000);
        assert_eq!(idle_snap.status, TimerStatus::Idle);
        assert_eq!(idle_snap.task_id, None);
        assert_eq!(idle_snap.session_id, None);
    }

    #[test]
    fn reset_if_task_stops_active_session_for_deleted_task() {
        let mut engine = TimerEngine::new(test_settings());
        let t0 = 1_700_000_000_000;

        engine
            .start_session("task-a".into(), "sess-a".into(), TimerPhase::Work, "pomodoro".into(), 1500, t0)
            .unwrap();

        // Deleting an unrelated task does NOT disturb the running session
        assert!(!engine.reset_if_task("task-other"));
        assert_eq!(engine.status(), TimerStatus::Running);
        assert_eq!(engine.snapshot(t0).task_id.as_deref(), Some("task-a"));

        // Deleting the active task cleanly resets to Idle
        assert!(engine.reset_if_task("task-a"));
        let snap = engine.snapshot(t0);
        assert_eq!(snap.status, TimerStatus::Idle);
        assert_eq!(snap.task_id, None);
        assert_eq!(snap.session_id, None);
        assert_eq!(snap.elapsed_seconds, 0);
        assert_eq!(snap.remaining_seconds, 1500);
    }
}
