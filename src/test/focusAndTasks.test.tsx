import { act, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it } from "vitest";
import { App } from "../App";
import { EdgeDrawer } from "../ui/EdgeDrawer";
import { createDemoSeed, FakeBackend } from "./fakeBackend";

function getNav() {
  return within(screen.getByRole("navigation", { name: "Workspace pages" }));
}

function getMain() {
  return within(screen.getByRole("main"));
}

describe("LockIn full-app UI integration & regressions", () => {
  it("creates tasks with deadlines and enforces max 3 focus slots", async () => {
    const user = userEvent.setup();
    const backend = new FakeBackend({ todayDate: "2026-12-26" });

    render(<App backend={backend} />);
    await screen.findByRole("heading", { name: "Today" });
    const main = getMain();

    // Create 3 focus tasks via inline quick-add
    for (const name of ["Math Ch 1", "Physics Lab", "History Essay"]) {
      const titleInput = main.getByLabelText("Quick add task title");
      await user.type(titleInput, name);
      await user.click(main.getByRole("button", { name: /^add$/i }));
      await main.findByText(name);
    }

    // 4th quick-add goes to Backlog (since Today already has 3/3)
    await user.type(main.getByLabelText("Quick add task title"), "Extra Task");
    await user.click(main.getByRole("button", { name: /^add$/i }));
    await main.findByText("Extra Task");

    expect(main.getByText("3/3")).toBeInTheDocument();
    // "+ Today" button in backlog table should be disabled when Today is full
    const addTodayBtn = main.getByRole("button", { name: /\+ today/i });
    expect(addTodayBtn).toBeDisabled();
  });

  it("Focus lifecycle: visible countdown by default, T toggles hide, Pause/Resume/Stop, and restart works", async () => {
    const user = userEvent.setup();
    const backend = new FakeBackend(createDemoSeed());

    render(<App backend={backend} />);
    await screen.findByRole("heading", { name: "Today" });

    // Navigate to Focus via sidebar nav
    await user.click(getNav().getByRole("button", { name: /^focus$/i }));
    await screen.findByTestId("focus-countdown");
    expect(screen.getByTestId("focus-countdown")).toHaveTextContent("25:00");

    // Start focus — countdown MUST remain visible by default
    await user.click(screen.getByRole("button", { name: /start focus/i }));
    expect(screen.getByTestId("focus-countdown")).toHaveTextContent("25:00");

    // Advance 5 seconds and verify ticking
    act(() => {
      backend.advanceTimer(5);
    });
    expect(screen.getByTestId("focus-countdown")).toHaveTextContent("24:55");

    // Press T to hide countdown -> shows calm "Focusing" state
    await user.keyboard("t");
    expect(screen.queryByTestId("focus-countdown")).not.toBeInTheDocument();
    expect(screen.getByText("Focusing")).toBeInTheDocument();

    // Press T again -> reveals live countdown
    await user.keyboard("t");
    expect(screen.getByTestId("focus-countdown")).toHaveTextContent("24:55");

    // Pause -> Resume
    await user.click(screen.getByRole("button", { name: /^pause$/i }));
    expect(
      screen.getByRole("button", { name: /^resume$/i })
    ).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /^resume$/i }));

    // Stop early via QuitReasonDialog
    await user.click(screen.getByRole("button", { name: /stop early/i }));
    await screen.findByText("Stop session early?");
    await user.click(screen.getByRole("button", { name: "Needed a break" }));

    // Timer returns to Idle and can IMMEDIATELY start again
    await screen.findByRole("button", { name: /start focus/i });
    await user.click(screen.getByRole("button", { name: /start focus/i }));
    expect(
      screen.getByRole("button", { name: /^pause$/i })
    ).toBeInTheDocument();
  });

  it("REGRESSION: deleting a previously stopped task never locks out Focus on remaining tasks", async () => {
    const user = userEvent.setup();
    const backend = new FakeBackend({ todayDate: "2026-12-26" });
    await backend.createTask({
      title: "Task A",
      firstStep: "Step A",
      focusToday: true,
    });
    await backend.createTask({
      title: "Task B",
      firstStep: "Step B",
      focusToday: true,
    });

    render(<App backend={backend} />);
    await screen.findByRole("heading", { name: "Today" });

    // Start Focus on Task A, then Stop Early
    await user.click(getNav().getByRole("button", { name: /^focus$/i }));
    const select = await screen.findByLabelText("Select task to focus on");
    const optionA = within(select).getByRole("option", { name: /task a/i });
    await user.selectOptions(select, optionA);

    await user.click(screen.getByRole("button", { name: /start focus/i }));
    await user.click(screen.getByRole("button", { name: /stop early/i }));
    await user.click(screen.getByRole("button", { name: "Finished early" }));

    // Go to Today and DELETE Task A
    await user.click(getNav().getByRole("button", { name: /^today/i }));
    await user.click(screen.getByRole("button", { name: 'Delete "Task A"' }));
    expect(getMain().queryByText("Task A")).not.toBeInTheDocument();

    // Return to Focus -> Task B is selected cleanly and Start Focus succeeds!
    await user.click(getNav().getByRole("button", { name: /^focus$/i }));
    await screen.findByRole("heading", { name: "Task B" });
    const startBtn = screen.getByRole("button", { name: /start focus/i });
    expect(startBtn).toBeEnabled();
    await user.click(startBtn);
    expect(
      screen.getByRole("button", { name: /^pause$/i })
    ).toBeInTheDocument();
  });

  it("REGRESSION: deleting the currently RUNNING task cleanly resets timer to Idle", async () => {
    const user = userEvent.setup();
    const backend = new FakeBackend({ todayDate: "2026-12-26" });
    await backend.createTask({
      title: "Active Task",
      firstStep: "Open book",
      focusToday: true,
    });
    await backend.createTask({
      title: "Backup Task",
      firstStep: "Review notes",
      focusToday: true,
    });

    render(<App backend={backend} />);
    await screen.findByRole("heading", { name: "Today" });

    // Start focus on Active Task
    await user.click(getNav().getByRole("button", { name: /^focus$/i }));
    const select = await screen.findByLabelText("Select task to focus on");
    await user.selectOptions(
      select,
      within(select).getByRole("option", { name: /active task/i })
    );
    await user.click(screen.getByRole("button", { name: /start focus/i }));
    expect(
      screen.getByRole("button", { name: /^pause$/i })
    ).toBeInTheDocument();

    // Go to Today and delete Active Task while running
    await user.click(getNav().getByRole("button", { name: /^today/i }));
    await user.click(
      screen.getByRole("button", { name: 'Delete "Active Task"' })
    );

    // Go back to Focus -> timer is Idle, Backup Task is ready, Start works!
    await user.click(getNav().getByRole("button", { name: /^focus$/i }));
    await screen.findByRole("heading", { name: "Backup Task" });
    await user.click(screen.getByRole("button", { name: /start focus/i }));
    expect(
      screen.getByRole("button", { name: /^pause$/i })
    ).toBeInTheDocument();
  });

  it("REGRESSION: backend errors render visibly on the Focus screen and dismiss cleanly", async () => {
    const user = userEvent.setup();
    const backend = new FakeBackend(createDemoSeed());
    backend.failNextCall.set(
      "startFocusSession",
      "Simulated backend start failure"
    );

    render(<App backend={backend} />);
    await screen.findByRole("heading", { name: "Today" });

    await user.click(getNav().getByRole("button", { name: /^focus$/i }));
    await user.click(screen.getByRole("button", { name: /start focus/i }));

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("Simulated backend start failure");

    await user.click(screen.getByRole("button", { name: "Dismiss error" }));
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("Study Plans: create plan, add topic, and send topic to Today", async () => {
    const user = userEvent.setup();
    const backend = new FakeBackend({ todayDate: "2026-12-26" });

    render(<App backend={backend} />);
    await screen.findByRole("heading", { name: "Today" });

    await user.click(getNav().getByRole("button", { name: /study plans/i }));
    await screen.findByRole("heading", { name: "Study Plans" });

    await user.click(
      screen.getByRole("button", { name: /create your first plan/i })
    );
    await user.type(screen.getByLabelText("Plan title"), "Networks Final");
    await user.type(
      screen.getByLabelText(/initial topics/i),
      "TCP Congestion Control"
    );
    await user.click(screen.getByRole("button", { name: /create plan/i }));

    await getMain().findByText("TCP Congestion Control");

    // Send topic to Today
    await user.click(getMain().getByRole("button", { name: /^today$/i }));
    await user.click(getMain().getByRole("button", { name: /^send$/i }));

    // Navigate to Today and verify task arrived
    await user.click(getNav().getByRole("button", { name: /^today/i }));
    await getMain().findByText("Networks Final: TCP Congestion Control");
  });

  it("Mind Dump converts thought into task & Review displays Recent Study Rounds", async () => {
    const user = userEvent.setup();
    const backend = new FakeBackend(createDemoSeed());

    render(<App backend={backend} />);
    await screen.findByRole("heading", { name: "Today" });

    // Mind Dump
    await user.click(getNav().getByRole("button", { name: /mind dump/i }));
    await screen.findByRole("heading", { name: "Mind Dump" });

    await user.type(
      screen.getByLabelText("Capture thought"),
      "Buy new notebook"
    );
    await user.click(screen.getByRole("button", { name: /^park$/i }));
    await getMain().findByText("Buy new notebook");

    // Convert to task
    const makeTaskBtns = getMain().getAllByRole("button", {
      name: /make task/i,
    });
    await user.click(makeTaskBtns[0]);
    await user.click(getMain().getByRole("button", { name: /create task/i }));

    // Review screen displays lifetime study & recent rounds log
    await user.click(getNav().getByRole("button", { name: /^review$/i }));
    await screen.findByRole("heading", { name: "Review" });
    const main = getMain();
    expect(main.getByText("Recent study rounds")).toBeInTheDocument();
    const roundsTable = within(main.getByRole("table"));
    expect(
      roundsTable.getByText("Agile Software Engineering — Chapter 4")
    ).toBeInTheDocument();
    expect(roundsTable.getByText("Completed")).toBeInTheDocument();
    expect(
      roundsTable.getByText(/Needed quick water break/)
    ).toBeInTheDocument();
  });

  it("EdgeDrawer preserves child input state when autoHide toggles", async () => {
    const user = userEvent.setup();

    function Harness() {
      const [hide, setHide] = useState(false);
      return (
        <div>
          <button type="button" onClick={() => setHide((h) => !h)}>
            Toggle
          </button>
          <EdgeDrawer side="right" autoHide={hide} ariaLabel="Notes drawer">
            <input aria-label="Note draft" defaultValue="" />
          </EdgeDrawer>
        </div>
      );
    }

    render(<Harness />);
    const input = screen.getByLabelText("Note draft");
    await user.type(input, "Important theorem proof");
    await user.click(screen.getByRole("button", { name: "Toggle" }));
    expect(screen.getByLabelText("Note draft")).toHaveValue(
      "Important theorem proof"
    );
  });

  it("Study Plans support start date + deadline on plans & topics and reject inverted ranges", async () => {
    const user = userEvent.setup();
    const backend = new FakeBackend({ todayDate: "2026-12-26" });

    render(<App backend={backend} />);
    await screen.findByRole("heading", { name: "Today" });

    await user.click(getNav().getByRole("button", { name: /study plans/i }));
    await user.click(
      screen.getByRole("button", { name: /create your first plan/i })
    );

    await user.type(screen.getByLabelText("Plan title"), "Databases Final");
    await user.type(screen.getByLabelText(/start date/i), "2027-01-10");
    await user.type(screen.getByLabelText(/deadline/i), "2027-01-05");
    await user.click(screen.getByRole("button", { name: /create plan/i }));

    // Inverted range blocked with visible alert
    expect(await screen.findByRole("alert")).toHaveTextContent(
      /start date cannot be after/i
    );

    // Fix range and save
    const startInput = screen.getByLabelText(/^start date/i);
    await user.clear(startInput);
    await user.type(startInput, "2026-12-28");
    await user.type(
      screen.getByLabelText(/initial topics/i),
      "Transactions & Locking"
    );
    await user.click(screen.getByRole("button", { name: /create plan/i }));

    const main = getMain();
    await main.findByText("Transactions & Locking");
    expect(main.getByText(/Dec 28 → Jan 5/)).toBeInTheDocument();
  });

  it("Multi-PDF per task: attach multiple PDFs in TaskModal, switch tabs, add & remove PDFs", async () => {
    const user = userEvent.setup();
    const backend = new FakeBackend({ todayDate: "2026-12-26" });
    backend.pickedPdfPaths = ["/tmp/slides.pdf", "/tmp/textbook.pdf"];

    render(<App backend={backend} />);
    await screen.findByRole("heading", { name: "Today" });

    // Create task with 2 PDFs
    await user.click(getMain().getByRole("button", { name: /new task/i }));
    await user.type(screen.getByLabelText(/^task$/i), "Distributed Systems");
    await user.type(screen.getByLabelText(/first tiny step/i), "Skim slides");
    await user.click(screen.getByRole("button", { name: /pdf files/i }));
    await user.click(screen.getByRole("button", { name: /choose pdfs/i }));

    expect(await screen.findByText("slides.pdf")).toBeInTheDocument();
    expect(screen.getByText("textbook.pdf")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /create task/i }));

    // Today shows "2 PDFs" button; clicking opens tabbed PDF reader
    const pdfBtn = await getMain().findByRole("button", { name: /2 pdfs/i });
    await user.click(pdfBtn);

    const tablist = await screen.findByRole("tablist", {
      name: "Attached PDF files",
    });
    expect(within(tablist).getByRole("tab", { name: /slides\.pdf/i })).toBeInTheDocument();
    expect(within(tablist).getByRole("tab", { name: /textbook\.pdf/i })).toBeInTheDocument();

    // Add a 3rd PDF right from the reader tab bar
    backend.pickedPdfPaths = ["/tmp/exercises.pdf"];
    await user.click(within(tablist).getByRole("button", { name: /add pdf/i }));
    expect(
      await within(tablist).findByRole("tab", { name: /exercises\.pdf/i })
    ).toBeInTheDocument();

    // Remove slides.pdf -> textbook.pdf and exercises.pdf remain
    await user.click(
      within(tablist).getByRole("button", { name: "Remove slides.pdf" })
    );
    expect(
      within(tablist).queryByRole("tab", { name: /slides\.pdf/i })
    ).not.toBeInTheDocument();
    expect(
      within(tablist).getByRole("tab", { name: /textbook\.pdf/i })
    ).toBeInTheDocument();
  });
});
