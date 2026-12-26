import { useEffect } from "react";
import type { BackendClient } from "./lib/backend";
import { WorkspaceProvider, useWorkspace } from "./store/WorkspaceContext";
import { EdgeDrawer } from "./ui/EdgeDrawer";
import { StatusBanner } from "./ui/StatusBanner";
import { GlobalModals } from "./features/shell/GlobalModals";
import { Sidebar } from "./features/shell/Sidebar";
import { TodayPage } from "./features/today/TodayPage";
import { TaskModal } from "./features/today/TaskModal";
import { PlansPage } from "./features/plans/PlansPage";
import { FocusPage } from "./features/focus/FocusPage";
import { StudyPage } from "./features/study/StudyPage";
import { MindDumpPage } from "./features/mind-dump/MindDumpPage";
import { ReviewPage } from "./features/review/ReviewPage";
import { SettingsPage } from "./features/settings/SettingsPage";

function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName.toLowerCase();
  return (
    tag === "input" ||
    tag === "textarea" ||
    tag === "select" ||
    target.isContentEditable
  );
}

function WorkspaceShell() {
  const {
    loading,
    activeTab,
    autoHideSidebar,
    toggleChromePin,
    toggleFullscreen,
    todayTasks,
    openCreateTaskModal,
    setParkingModalOpen,
    timer,
    resolvedFocusTask,
    startFocus,
    pauseTimer,
    resumeTimer,
    taskModal,
    quitModalOpen,
    parkingModalOpen,
    timerSettingsOpen,
    fiveMinOffer,
  } = useWorkspace();

  const anyModalOpen =
    taskModal.open ||
    quitModalOpen ||
    parkingModalOpen ||
    timerSettingsOpen ||
    Boolean(fiveMinOffer) ||
    timer.status === "awaiting_sleep_decision";

  // Global keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "F11") {
        e.preventDefault();
        void toggleFullscreen();
        return;
      }

      if ((e.ctrlKey || e.metaKey) && e.key === "\\") {
        e.preventDefault();
        toggleChromePin();
        return;
      }

      if (
        (e.ctrlKey || e.metaKey) &&
        e.shiftKey &&
        e.key.toLowerCase() === "p"
      ) {
        e.preventDefault();
        setParkingModalOpen(true);
        return;
      }

      if (anyModalOpen || e.metaKey || e.ctrlKey || e.altKey) return;
      if (isEditableTarget(e.target)) return;

      const key = e.key.toLowerCase();
      if (key === "n") {
        e.preventDefault();
        openCreateTaskModal(todayTasks.length < 3);
      } else if (key === "p") {
        e.preventDefault();
        setParkingModalOpen(true);
      } else if (
        e.code === "Space" &&
        activeTab === "focus" &&
        !(e.target instanceof HTMLButtonElement)
      ) {
        e.preventDefault();
        if (timer.status === "idle" && resolvedFocusTask) {
          void startFocus(resolvedFocusTask.id);
        } else if (timer.status === "running") {
          void pauseTimer();
        } else if (timer.status === "paused") {
          void resumeTimer();
        }
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    anyModalOpen,
    activeTab,
    todayTasks.length,
    timer.status,
    resolvedFocusTask,
    toggleFullscreen,
    toggleChromePin,
    openCreateTaskModal,
    setParkingModalOpen,
    startFocus,
    pauseTimer,
    resumeTimer,
  ]);

  if (loading) {
    return (
      <div className="flex h-screen items-center justify-center bg-canvas text-[13.5px] text-ink-muted">
        Loading workspace…
      </div>
    );
  }

  return (
    <div className="flex h-screen w-screen overflow-hidden bg-canvas text-ink">
      <EdgeDrawer
        side="left"
        autoHide={autoHideSidebar}
        widthClass="w-[236px]"
        ariaLabel="Workspace sidebar"
      >
        <Sidebar />
      </EdgeDrawer>

      <main className="flex min-w-0 flex-1 flex-col overflow-hidden bg-canvas">
        <StatusBanner />

        {activeTab === "today" && <TodayPage />}
        {activeTab === "plans" && <PlansPage />}
        {activeTab === "focus" && <FocusPage />}
        {activeTab === "study" && <StudyPage />}
        {activeTab === "mind_dump" && <MindDumpPage />}
        {activeTab === "review" && <ReviewPage />}
        {activeTab === "settings" && <SettingsPage />}
      </main>

      <TaskModal />
      <GlobalModals />
    </div>
  );
}

export function App({ backend }: { backend?: BackendClient } = {}) {
  return (
    <WorkspaceProvider backend={backend}>
      <WorkspaceShell />
    </WorkspaceProvider>
  );
}
