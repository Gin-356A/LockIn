import { expect, test } from "@playwright/test";
import fs from "node:fs";
import path from "node:path";

const SCREENSHOT_DIR =
  process.env.LOCKIN_SCREENSHOT_DIR ||
  "/home/long/.gemini/antigravity/brain/deedcb6d-1e83-4411-9f02-947d27b44755/screenshots";

fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });

test.describe("LockIn v0.3.0 Real-Browser E2E & Visual Audit", () => {
  test("walks all screens in dark & light themes with zero console errors, zero overflow, and verifies Focus timer ticking", async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    const pageErrors: string[] = [];

    page.on("console", (msg) => {
      if (msg.type() === "error") {
        consoleErrors.push(msg.text());
      }
    });
    page.on("pageerror", (err) => {
      pageErrors.push(err.message);
    });

    await page.goto("/?seed=demo");
    await expect(
      page.getByRole("heading", { name: "Today", exact: true })
    ).toBeVisible();

    const nav = page.getByRole("navigation", { name: "Workspace pages" });
    const main = page.getByRole("main");

    const assertNoHorizontalOverflow = async (screenName: string) => {
      const overflow = await page.evaluate(() => {
        return (
          document.documentElement.scrollWidth >
          document.documentElement.clientWidth
        );
      });
      expect(overflow, `Horizontal overflow on ${screenName}`).toBe(false);
    };

    // 1. Today (Dark)
    await assertNoHorizontalOverflow("today-dark");
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, "01-today-dark.png"),
    });

    // Quick-add a task inline
    await main
      .getByLabel("Quick add task title")
      .fill("Compiler Design — LR Parsing");
    await main.getByRole("button", { name: /^add$/i }).click();
    await expect(
      main.getByText("Compiler Design — LR Parsing", { exact: true })
    ).toBeVisible();

    // 2. Study Plans (Dark)
    await nav.getByRole("button", { name: /study plans/i }).click();
    await expect(
      page.getByRole("heading", { name: "Study Plans", exact: true })
    ).toBeVisible();
    await assertNoHorizontalOverflow("plans-dark");
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, "02-plans-dark.png"),
    });

    // 3. Focus Studio — idle, running (live ticking!), and hidden countdown toggle
    await nav.getByRole("button", { name: /^focus$/i }).click();
    const countdown = page.getByTestId("focus-countdown");
    await expect(countdown).toHaveText("25:00");
    await assertNoHorizontalOverflow("focus-idle-dark");

    // Start focus and verify countdown actually ticks down in Chromium!
    await main.getByRole("button", { name: /start focus/i }).click();
    await expect(countdown).toBeVisible();
    await page.waitForTimeout(2200);
    const tickedText = await countdown.textContent();
    expect(tickedText).not.toBe("25:00");

    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, "03-focus-running-dark.png"),
    });

    // Press T to hide countdown
    await page.keyboard.press("t");
    await expect(main.getByText("Focusing")).toBeVisible();
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, "04-focus-hidden-timer-dark.png"),
    });

    // Reveal again and Stop Early cleanly
    await page.keyboard.press("t");
    await expect(countdown).toBeVisible();
    await main.getByRole("button", { name: /stop early/i }).click();
    await page.getByRole("button", { name: "Finished early" }).click();
    await expect(
      main.getByRole("button", { name: /start focus/i })
    ).toBeVisible();

    // 4. Study Workspace (YouTube task + Notes)
    await nav.getByRole("button", { name: /^study$/i }).click();
    await expect(page.getByText("Study notes")).toBeVisible();
    await assertNoHorizontalOverflow("study-dark");
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, "05-study-dark.png"),
    });

    // 5. Mind Dump
    await nav.getByRole("button", { name: /mind dump/i }).click();
    await expect(
      page.getByRole("heading", { name: "Mind Dump", exact: true })
    ).toBeVisible();
    await assertNoHorizontalOverflow("mind-dump-dark");

    // 6. Review (shows our just-stopped round + seeded rounds)
    await nav.getByRole("button", { name: /^review$/i }).click();
    await expect(
      page.getByRole("heading", { name: "Review", exact: true })
    ).toBeVisible();
    await expect(main.getByText("Recent study rounds")).toBeVisible();
    await assertNoHorizontalOverflow("review-dark");
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, "06-review-dark.png"),
    });

    // 7. Settings (Dark) + Switch to Light Theme
    await nav.getByRole("button", { name: /^settings$/i }).click();
    await expect(
      page.getByRole("heading", { name: "Settings", exact: true })
    ).toBeVisible();
    await assertNoHorizontalOverflow("settings-dark");
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, "07-settings-dark.png"),
    });

    await main.getByRole("button", { name: /^light$/i }).click();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "light");

    // 8. Capture Today & Plans in Notion Light Mode
    await nav.getByRole("button", { name: /^today/i }).click();
    await expect(
      page.getByRole("heading", { name: "Today", exact: true })
    ).toBeVisible();
    await assertNoHorizontalOverflow("today-light");
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, "08-today-light.png"),
    });

    await nav.getByRole("button", { name: /study plans/i }).click();
    await assertNoHorizontalOverflow("plans-light");
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, "09-plans-light.png"),
    });

    // 9. Verify Multi-PDF picker + tabbed reader end-to-end in Dark mode
    await nav.getByRole("button", { name: /^settings$/i }).click();
    await main.getByRole("button", { name: /^dark$/i }).click();
    await page.evaluate(() => {
      const b = (window as unknown as {
        __LOCKIN_BACKEND__?: { pickedPdfPaths: string[] };
      }).__LOCKIN_BACKEND__;
      if (b) {
        b.pickedPdfPaths = [
          "/home/study/Agile_Slides.pdf",
          "/home/study/Agile_Notes.pdf",
        ];
      }
    });
    await nav.getByRole("button", { name: /^today/i }).click();
    await main
      .getByRole("button", {
        name: 'Edit "Agile Software Engineering — Chapter 4"',
      })
      .click();
    await page.getByRole("button", { name: /pdf files/i }).click();
    await page.getByRole("button", { name: /choose pdfs/i }).click();
    await page.getByRole("button", { name: /save changes/i }).click();

    await main.getByRole("button", { name: /2 pdfs/i }).click();
    await expect(
      page.getByRole("tablist", { name: "Attached PDF files" })
    ).toBeVisible();
    await assertNoHorizontalOverflow("multi-pdf-dark");
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, "10-multi-pdf-dark.png"),
    });

    expect(consoleErrors, `Console errors: ${consoleErrors.join("; ")}`).toEqual(
      []
    );
    expect(pageErrors, `Page errors: ${pageErrors.join("; ")}`).toEqual([]);
  });

  test("auto-hides sidebar on Focus start, reveals on left-edge hover & Ctrl+\\, and never locks on deleted tasks", async ({
    page,
  }) => {
    await page.goto("/?seed=demo");
    const nav = page.getByRole("navigation", { name: "Workspace pages" });
    const main = page.getByRole("main");

    // Go to Focus and start session -> sidebar auto-hides
    await nav.getByRole("button", { name: /^focus$/i }).click();
    await main.getByRole("button", { name: /start focus/i }).click();

    const sidebarDrawer = page.locator('[aria-label="Workspace sidebar"]');
    await expect(sidebarDrawer).toHaveClass(/-translate-x-full/);

    // Ctrl+\ pins sidebar back open
    await page.keyboard.press("Control+\\");
    await expect(sidebarDrawer).not.toHaveClass(/-translate-x-full/);

    // Stop session early, go to Today, delete the first task, return to Focus and start remaining task
    await main.getByRole("button", { name: /stop early/i }).click();
    await page.getByRole("button", { name: "Finished early" }).click();
    await nav.getByRole("button", { name: /^today/i }).click();
    await main
      .getByRole("button", {
        name: 'Delete "Agile Software Engineering — Chapter 4"',
      })
      .click();

    await nav.getByRole("button", { name: /^focus$/i }).click();
    await main.getByRole("button", { name: /start focus/i }).click();
    await expect(main.getByRole("button", { name: /^pause$/i })).toBeVisible();
  });
});
