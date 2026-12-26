import {
  BarChart3,
  BookOpen,
  CalendarRange,
  CheckSquare,
  FileText,
  Inbox,
  Maximize2,
  Minimize2,
  PanelLeftClose,
  PanelLeftOpen,
  PlayCircle,
  Plus,
  Settings,
  Timer,
} from "lucide-react";
import { formatCountdown } from "../../lib/time";
import { useWorkspace, type NavTab } from "../../store/WorkspaceContext";
import { AmbientAudioDock } from "./AmbientAudioDock";

interface NavItem {
  id: NavTab;
  label: string;
  icon: typeof CheckSquare;
}

const NAV_ITEMS: NavItem[] = [
  { id: "today", label: "Today", icon: CheckSquare },
  { id: "plans", label: "Study Plans", icon: CalendarRange },
  { id: "focus", label: "Focus", icon: Timer },
  { id: "study", label: "Study", icon: BookOpen },
  { id: "mind_dump", label: "Mind Dump", icon: Inbox },
  { id: "review", label: "Review", icon: BarChart3 },
  { id: "settings", label: "Settings", icon: Settings },
];

export function Sidebar() {
  const {
    activeTab,
    setActiveTab,
    todayTasks,
    unreviewedParkingCount,
    timer,
    resolvedFocusTask,
    studyTask,
    openTaskInFocus,
    openTaskInStudy,
    openCreateTaskModal,
    setParkingModalOpen,
    ambientTrack,
    ambientVolume,
    setAmbientTrack,
    setAmbientVolume,
    autoHideSidebar,
    toggleChromePin,
    isFullscreen,
    toggleFullscreen,
  } = useWorkspace();

  const isRunning = timer.status === "running" || timer.status === "paused";

  return (
    <aside className="flex h-full w-[236px] shrink-0 flex-col border-r border-line bg-sidebar select-none">
      {/* Workspace Header */}
      <div className="flex items-center justify-between gap-2 px-3.5 py-3">
        <button
          type="button"
          onClick={() => setActiveTab("today")}
          className="flex items-center gap-2 rounded-md px-1 py-0.5 text-left hover:bg-surface-hover"
        >
          <span className="flex h-5 w-5 items-center justify-center rounded bg-ink text-[11px] font-bold text-canvas">
            L
          </span>
          <span className="text-[14px] font-semibold tracking-[-0.01em] text-ink">
            LockIn
          </span>
        </button>

        <div className="flex items-center gap-0.5">
          <button
            type="button"
            onClick={() => void toggleFullscreen()}
            title={isFullscreen ? "Exit fullscreen (F11)" : "Fullscreen (F11)"}
            aria-label={isFullscreen ? "Exit fullscreen" : "Enter fullscreen"}
            className="flex h-7 w-7 items-center justify-center rounded-md text-ink-muted transition-colors hover:bg-surface-hover hover:text-ink"
          >
            {isFullscreen ? (
              <Minimize2 className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <Maximize2 className="h-3.5 w-3.5" aria-hidden="true" />
            )}
          </button>
          <button
            type="button"
            onClick={toggleChromePin}
            title={
              autoHideSidebar
                ? "Pin sidebar visible (Ctrl+\\)"
                : "Auto-hide sidebar (Ctrl+\\)"
            }
            aria-label={
              autoHideSidebar ? "Pin sidebar visible" : "Auto-hide sidebar"
            }
            className="flex h-7 w-7 items-center justify-center rounded-md text-ink-muted transition-colors hover:bg-surface-hover hover:text-ink"
          >
            {autoHideSidebar ? (
              <PanelLeftOpen className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <PanelLeftClose className="h-3.5 w-3.5" aria-hidden="true" />
            )}
          </button>
        </div>
      </div>

      {/* Primary Workspace Navigation */}
      <nav aria-label="Workspace pages" className="px-2 pt-1">
        <ul className="space-y-0.5">
          {NAV_ITEMS.map(({ id, label, icon: Icon }) => {
            const active = activeTab === id;
            let rightBadge: string | null = null;
            if (id === "today") {
              rightBadge = `${todayTasks.length}/3`;
            } else if (id === "mind_dump" && unreviewedParkingCount > 0) {
              rightBadge = String(unreviewedParkingCount);
            } else if (id === "focus" && isRunning) {
              rightBadge = formatCountdown(timer.remainingSeconds);
            }

            return (
              <li key={id}>
                <button
                  type="button"
                  onClick={() => setActiveTab(id)}
                  aria-current={active ? "page" : undefined}
                  className={`flex w-full items-center justify-between gap-2 rounded-md px-2.5 py-1.5 text-[13.5px] ${
                    active
                      ? "bg-surface-hover font-medium text-ink"
                      : "text-ink-muted hover:bg-surface-hover/70 hover:text-ink"
                  }`}
                >
                  <span className="flex min-w-0 items-center gap-2.5">
                    <Icon
                      className={`h-4 w-4 shrink-0 ${
                        active ? "text-ink" : "text-ink-faint"
                      }`}
                      aria-hidden="true"
                    />
                    <span className="truncate">{label}</span>
                  </span>

                  {rightBadge && (
                    <span
                      className={`shrink-0 text-[11px] tabular-nums ${
                        id === "focus" && isRunning
                          ? "font-medium text-accent"
                          : "text-ink-faint"
                      }`}
                    >
                      {rightBadge}
                    </span>
                  )}
                </button>
              </li>
            );
          })}
        </ul>
      </nav>

      {/* Quick-Access Today's Focus Tree (Notion page tree feel) */}
      <div className="mt-5 flex-1 overflow-y-auto px-2">
        <div className="mb-1 flex items-center justify-between px-2.5">
          <span className="text-[11px] font-medium text-ink-faint">
            Focus today
          </span>
          <button
            type="button"
            onClick={() => openCreateTaskModal(todayTasks.length < 3)}
            title="New task (N)"
            aria-label="New task"
            className="rounded p-0.5 text-ink-faint transition-colors hover:bg-surface-hover hover:text-ink"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>

        {todayTasks.length === 0 ? (
          <p className="px-2.5 py-1 text-[12px] text-ink-faint">
            No focus tasks picked yet
          </p>
        ) : (
          <ul className="space-y-0.5">
            {todayTasks.map((task) => {
              const isCurrent =
                (activeTab === "focus" && resolvedFocusTask?.id === task.id) ||
                (activeTab === "study" && studyTask?.id === task.id);
              const hasMaterial = task.resourceType !== "none";
              return (
                <li key={task.id} className="group flex items-center">
                  <button
                    type="button"
                    onClick={() =>
                      hasMaterial
                        ? openTaskInStudy(task)
                        : openTaskInFocus(task)
                    }
                    title={task.title}
                    className={`flex min-w-0 flex-1 items-center gap-2 rounded-md px-2.5 py-1 text-left text-[13px] ${
                      isCurrent
                        ? "bg-surface-hover font-medium text-ink"
                        : "text-ink-muted hover:bg-surface-hover/60 hover:text-ink"
                    }`}
                  >
                    {task.resourceType === "pdf" ? (
                      <FileText
                        className="h-3.5 w-3.5 shrink-0 text-ink-faint"
                        aria-hidden="true"
                      />
                    ) : task.resourceType === "youtube" ? (
                      <PlayCircle
                        className="h-3.5 w-3.5 shrink-0 text-ink-faint"
                        aria-hidden="true"
                      />
                    ) : (
                      <span
                        aria-hidden="true"
                        className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                          timer.status === "running" && timer.taskId === task.id
                            ? "bg-accent focus-live-dot"
                            : "bg-line-strong"
                        }`}
                      />
                    )}
                    <span className="truncate">{task.title}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {/* Quick Mind Dump trigger */}
      <div className="px-2.5 pb-2">
        <button
          type="button"
          onClick={() => setParkingModalOpen(true)}
          className="flex w-full items-center justify-between rounded-md px-2.5 py-1.5 text-[12.5px] text-ink-muted transition-colors hover:bg-surface-hover hover:text-ink"
        >
          <span>Park a thought</span>
          <kbd className="rounded border border-line px-1.5 py-0.5 font-mono text-[10px] text-ink-faint">
            P
          </kbd>
        </button>
      </div>

      {/* Seamless Study Audio Controls */}
      <AmbientAudioDock
        track={ambientTrack}
        volume={ambientVolume}
        onTrackChange={setAmbientTrack}
        onVolumeChange={setAmbientVolume}
      />
    </aside>
  );
}
