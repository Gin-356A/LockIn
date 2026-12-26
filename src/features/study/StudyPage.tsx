import { useCallback, useEffect, useState } from "react";
import { ArrowRight, FileText, PlayCircle, Plus } from "lucide-react";
import { extractFileName } from "../../lib/youtube";
import { useWorkspace } from "../../store/WorkspaceContext";
import { PageShell } from "../../ui/PageShell";
import { PdfWorkspace } from "./PdfWorkspace";
import { YouTubeWorkspace } from "./YouTubeWorkspace";
import type { Note, Task } from "../../types/models";

export function StudyPage() {
  const {
    backend,
    tasks,
    studyTask,
    openTaskInStudy,
    openCreateTaskModal,
    openEditTaskModal,
    timer,
    reportError,
  } = useWorkspace();

  const [viewingHub, setViewingHub] = useState(false);
  const [notes, setNotes] = useState<Note[]>([]);

  // Clicking a different study task in the sidebar always opens it cleanly
  useEffect(() => {
    if (studyTask?.id) {
      setViewingHub(false);
    }
  }, [studyTask?.id]);

  const activeMaterialTask =
    !viewingHub && studyTask && studyTask.resourceType !== "none"
      ? studyTask
      : null;

  const loadNotes = useCallback(
    async (taskId: string) => {
      try {
        const list = await backend.listNotesForTask(taskId);
        setNotes(list);
      } catch (err) {
        reportError(err);
      }
    },
    [backend, reportError]
  );

  useEffect(() => {
    if (activeMaterialTask) {
      void loadNotes(activeMaterialTask.id);
    } else {
      setNotes([]);
    }
  }, [activeMaterialTask, loadNotes]);

  const handleAddPdfNote = async (
    content: string,
    pageNumber: number,
    pdfId: string | null
  ) => {
    if (!activeMaterialTask) return;
    try {
      const created = await backend.createNote({
        taskId: activeMaterialTask.id,
        sessionId: timer.sessionId,
        pdfId,
        sourceType: "pdf",
        pageNumber,
        content,
      });
      setNotes((prev) => [created, ...prev]);
    } catch (err) {
      reportError(err);
    }
  };

  const handleAddYouTubeNote = async (
    content: string,
    videoTimestampSeconds: number
  ) => {
    if (!activeMaterialTask) return;
    try {
      const created = await backend.createNote({
        taskId: activeMaterialTask.id,
        sessionId: timer.sessionId,
        sourceType: "youtube",
        videoTimestampSeconds,
        content,
      });
      setNotes((prev) => [created, ...prev]);
    } catch (err) {
      reportError(err);
    }
  };

  const handleUpdateNote = async (id: string, content: string) => {
    try {
      const updated = await backend.updateNote({ id, content });
      setNotes((prev) => prev.map((n) => (n.id === updated.id ? updated : n)));
    } catch (err) {
      reportError(err);
    }
  };

  const handleDeleteNote = async (id: string) => {
    try {
      await backend.deleteNote(id);
      setNotes((prev) => prev.filter((n) => n.id !== id));
    } catch (err) {
      reportError(err);
    }
  };

  if (activeMaterialTask?.resourceType === "pdf") {
    return (
      <PdfWorkspace
        task={activeMaterialTask}
        notes={notes}
        onBack={() => setViewingHub(true)}
        onAddNote={handleAddPdfNote}
        onUpdateNote={handleUpdateNote}
        onDeleteNote={handleDeleteNote}
      />
    );
  }

  if (activeMaterialTask?.resourceType === "youtube") {
    return (
      <YouTubeWorkspace
        task={activeMaterialTask}
        notes={notes}
        onBack={() => setViewingHub(true)}
        onAddNote={handleAddYouTubeNote}
        onUpdateNote={handleUpdateNote}
        onDeleteNote={handleDeleteNote}
      />
    );
  }

  const materialTasks = tasks.filter(
    (t) => t.status === "todo" && t.resourceType !== "none"
  );
  const plainTasks = tasks.filter(
    (t) => t.status === "todo" && t.resourceType === "none"
  );

  const openMaterial = (task: Task) => {
    setViewingHub(false);
    openTaskInStudy(task);
  };

  return (
    <PageShell
      title="Study"
      subtitle="Read PDFs and watch study videos with anchored notes and zero distractions."
      actions={
        <button
          type="button"
          onClick={() => openCreateTaskModal(true)}
          className="inline-flex items-center gap-1.5 rounded-md bg-accent px-3 py-1.5 text-[13px] font-medium text-accent-ink hover:bg-accent-hover"
        >
          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
          New study task
        </button>
      }
    >
      <section className="mb-8">
        <h2 className="mb-2.5 text-[13px] font-semibold text-ink">
          Ready to study ({materialTasks.length})
        </h2>

        {materialTasks.length === 0 ? (
          <div className="rounded-lg border border-dashed border-line px-5 py-8 text-center">
            <p className="text-[13.5px] text-ink-muted">
              No PDF or YouTube material attached yet. Attach one to any task to study inside LockIn.
            </p>
          </div>
        ) : (
          <ul className="divide-y divide-line border-y border-line">
            {materialTasks.map((task) => (
              <li
                key={task.id}
                className="flex items-center justify-between gap-3 py-3 hover:bg-surface/50 sm:px-2"
              >
                <div className="flex min-w-0 items-center gap-3">
                  {task.resourceType === "pdf" ? (
                    <FileText
                      className="h-4 w-4 shrink-0 text-accent"
                      aria-hidden="true"
                    />
                  ) : (
                    <PlayCircle
                      className="h-4 w-4 shrink-0 text-accent"
                      aria-hidden="true"
                    />
                  )}
                  <div className="min-w-0">
                    <div className="truncate text-[14px] font-medium text-ink">
                      {task.title}
                    </div>
                    <div className="truncate text-[12px] text-ink-muted">
                      {task.resourceType === "pdf"
                        ? task.pdfs.length > 1
                          ? `${task.pdfs.length} PDFs · ${extractFileName(task.pdfs[0].path)} +${task.pdfs.length - 1}`
                          : `${task.pdfPath ? extractFileName(task.pdfPath) : "PDF"} · Page ${task.pdfLastPage}`
                        : `YouTube lecture · ${task.youtubeSpeed}x`}
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => openMaterial(task)}
                  className="inline-flex shrink-0 items-center gap-1 rounded-md bg-accent px-3 py-1 text-[12.5px] font-medium text-accent-ink hover:bg-accent-hover"
                >
                  Open
                  <ArrowRight className="h-3 w-3" aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      {plainTasks.length > 0 && (
        <section>
          <h2 className="mb-2.5 text-[13px] font-semibold text-ink">
            Attach PDF or YouTube to an existing task
          </h2>
          <ul className="divide-y divide-line border-y border-line">
            {plainTasks.map((task) => (
              <li
                key={task.id}
                className="flex items-center justify-between gap-3 py-2.5 text-[13.5px]"
              >
                <span className="truncate text-ink-muted">{task.title}</span>
                <button
                  type="button"
                  onClick={() => openEditTaskModal(task)}
                  className="shrink-0 rounded-md border border-line bg-surface px-2.5 py-1 text-[12px] text-ink hover:bg-surface-hover"
                >
                  Attach material
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </PageShell>
  );
}
