import { describe, expect, it } from "vitest";
import { FakeBackend } from "./fakeBackend";

describe("FakeBackend parity with Rust TimerEngine & DB", () => {
  it("enforces max 3 focus tasks for today", async () => {
    const backend = new FakeBackend({ todayDate: "2026-12-26" });
    await backend.createTask({ title: "T1", firstStep: "S1", focusToday: true });
    await backend.createTask({ title: "T2", firstStep: "S2", focusToday: true });
    await backend.createTask({ title: "T3", firstStep: "S3", focusToday: true });

    await expect(
      backend.createTask({ title: "T4", firstStep: "S4", focusToday: true })
    ).rejects.toThrow(/already have 3 focus tasks/i);
  });

  it("clears taskId on stopTimerEarly and records a quit_early round", async () => {
    const backend = new FakeBackend({ todayDate: "2026-12-26" });
    const t1 = await backend.createTask({ title: "Study OS", firstStep: "Open slides", focusToday: true });
    const t2 = await backend.createTask({ title: "Study DB", firstStep: "Read Ch3", focusToday: true });

    const started = await backend.startFocusSession(t1.id);
    expect(started.status).toBe("running");
    expect(started.taskId).toBe(t1.id);

    backend.advanceTimer(90);
    const stopped = await backend.stopTimerEarly("Phone call");
    expect(stopped.status).toBe("idle");
    expect(stopped.taskId).toBeNull();
    expect(stopped.sessionId).toBeNull();

    // Immediately starting a second task succeeds
    const started2 = await backend.startFocusSession(t2.id);
    expect(started2.taskId).toBe(t2.id);

    const stats = await backend.getDailyReviewStats();
    expect(stats.recentRounds.length).toBe(1);
    expect(stats.recentRounds[0].status).toBe("quit_early");
    expect(stats.recentRounds[0].quitReason).toBe("Phone call");
    expect(stats.recentRounds[0].actualSeconds).toBe(90);
  });

  it("resets active timer to idle when its task is deleted", async () => {
    const backend = new FakeBackend({ todayDate: "2026-12-26" });
    const t1 = await backend.createTask({ title: "Temp task", firstStep: "Step 1", focusToday: true });
    await backend.startFocusSession(t1.id);

    await backend.deleteTask(t1.id);
    const snap = await backend.getTimerState();
    expect(snap.status).toBe("idle");
    expect(snap.taskId).toBeNull();
  });
});
