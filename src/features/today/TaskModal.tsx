import { useEffect, useState, type FormEvent } from "react";
import { FileText, Link2, Plus, X } from "lucide-react";
import { extractFileName, parseYouTubeUrl } from "../../lib/youtube";
import { useWorkspace } from "../../store/WorkspaceContext";
import { Dialog } from "../../ui/Dialog";
import type { ResourceType } from "../../types/models";

export function TaskModal() {
  const {
    backend,
    taskModal,
    closeTaskModal,
    todayTasks,
    createTask,
    updateTask,
  } = useWorkspace();

  const editing = taskModal.editingTask;

  const [title, setTitle] = useState("");
  const [firstStep, setFirstStep] = useState("");
  const [deadline, setDeadline] = useState("");
  const [focusToday, setFocusToday] = useState(true);
  const [resourceType, setResourceType] = useState<ResourceType>("none");
  const [pdfPaths, setPdfPaths] = useState<string[]>([]);
  const [youtubeUrl, setYoutubeUrl] = useState("");
  const [localError, setLocalError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const slotsFull = !editing && todayTasks.length >= 3;

  useEffect(() => {
    if (!taskModal.open) return;
    setLocalError(null);
    if (editing) {
      setTitle(editing.title);
      setFirstStep(editing.firstStep);
      setDeadline(editing.deadline ?? "");
      setFocusToday(false);
      setResourceType(editing.resourceType);
      const existingPaths =
        editing.pdfs.length > 0
          ? editing.pdfs.map((p) => p.path)
          : editing.pdfPath
            ? [editing.pdfPath]
            : [];
      setPdfPaths(existingPaths);
      setYoutubeUrl(editing.youtubeUrl ?? "");
    } else {
      setTitle("");
      setFirstStep("");
      setDeadline("");
      setFocusToday(taskModal.defaultFocusToday && todayTasks.length < 3);
      setResourceType("none");
      setPdfPaths([]);
      setYoutubeUrl("");
    }
  }, [taskModal.open, taskModal.defaultFocusToday, editing, todayTasks.length]);

  const parsedYoutube =
    resourceType === "youtube" && youtubeUrl.trim()
      ? parseYouTubeUrl(youtubeUrl)
      : null;

  const handlePickPdfs = async () => {
    try {
      const picked = await backend.pickPdfFiles();
      if (picked.length > 0) {
        setPdfPaths((prev) => Array.from(new Set([...prev, ...picked])));
        setResourceType("pdf");
        setLocalError(null);
      }
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : String(err));
    }
  };

  const handleRemovePdfPath = (pathToRemove: string) => {
    setPdfPaths((prev) => prev.filter((p) => p !== pathToRemove));
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const cleanTitle = title.trim();
    const cleanStep = firstStep.trim();

    if (!cleanTitle) {
      setLocalError("Please enter a task title.");
      return;
    }
    if (!cleanStep) {
      setLocalError("Add a small first step so starting feels effortless.");
      return;
    }
    if (resourceType === "pdf" && pdfPaths.length === 0) {
      setLocalError("Choose at least one PDF file or switch material to None.");
      return;
    }
    if (resourceType === "youtube" && !parsedYoutube) {
      setLocalError("Enter a valid YouTube video or playlist URL.");
      return;
    }

    setSaving(true);
    setLocalError(null);

    const payloadDeadline = deadline.trim() ? deadline.trim() : null;
    const saved = editing
      ? await updateTask({
          id: editing.id,
          title: cleanTitle,
          firstStep: cleanStep,
          deadline: payloadDeadline,
          resourceType,
          pdfPath: resourceType === "pdf" ? (pdfPaths[0] ?? null) : null,
          pdfPaths: resourceType === "pdf" ? pdfPaths : [],
          youtubeUrl:
            resourceType === "youtube"
              ? parsedYoutube?.normalizedUrl ?? youtubeUrl.trim()
              : null,
        })
      : await createTask({
          title: cleanTitle,
          firstStep: cleanStep,
          focusToday: slotsFull ? false : focusToday,
          deadline: payloadDeadline,
          resourceType,
          pdfPath: resourceType === "pdf" ? (pdfPaths[0] ?? null) : null,
          pdfPaths: resourceType === "pdf" ? pdfPaths : [],
          youtubeUrl:
            resourceType === "youtube"
              ? parsedYoutube?.normalizedUrl ?? youtubeUrl.trim()
              : null,
        });

    setSaving(false);
    if (saved) {
      closeTaskModal();
    }
  };

  return (
    <Dialog
      open={taskModal.open}
      onClose={closeTaskModal}
      title={editing ? "Edit task" : "New task"}
      description="Define the tiny first action to remove friction when you sit down to work."
      maxWidthClass="max-w-lg"
    >
      <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
        {localError && (
          <p
            role="alert"
            className="rounded-md bg-danger/12 px-3 py-2 text-[12.5px] text-danger"
          >
            {localError}
          </p>
        )}

        <div>
          <label
            htmlFor="task-title-input"
            className="mb-1 block text-[12.5px] font-medium text-ink-muted"
          >
            Task
          </label>
          <input
            id="task-title-input"
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g. Algorithms — Dynamic Programming chapter"
            autoFocus
            className="w-full rounded-md border border-line bg-canvas px-3 py-2 text-[14px] text-ink placeholder:text-ink-faint"
          />
        </div>

        <div>
          <label
            htmlFor="task-step-input"
            className="mb-1 block text-[12.5px] font-medium text-ink-muted"
          >
            First tiny step
          </label>
          <input
            id="task-step-input"
            type="text"
            value={firstStep}
            onChange={(e) => setFirstStep(e.target.value)}
            placeholder="e.g. Open page 12 and write down recurrence for Problem 1"
            className="w-full rounded-md border border-line bg-canvas px-3 py-2 text-[13.5px] text-ink placeholder:text-ink-faint"
          />
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label
              htmlFor="task-deadline-input"
              className="mb-1 block text-[12.5px] font-medium text-ink-muted"
            >
              Deadline (optional)
            </label>
            <div className="flex items-center gap-1.5">
              <input
                id="task-deadline-input"
                type="date"
                value={deadline}
                onChange={(e) => setDeadline(e.target.value)}
                className="w-full rounded-md border border-line bg-canvas px-2.5 py-1.5 text-[13px] text-ink"
              />
              {deadline && (
                <button
                  type="button"
                  onClick={() => setDeadline("")}
                  aria-label="Clear deadline"
                  className="rounded-md p-1.5 text-ink-muted hover:bg-surface-hover hover:text-ink"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              )}
            </div>
          </div>

          {!editing && (
            <div className="flex items-end pb-1">
              <label
                className={`flex items-center gap-2 text-[13px] ${
                  slotsFull
                    ? "cursor-not-allowed text-ink-faint"
                    : "cursor-pointer text-ink"
                }`}
              >
                <input
                  type="checkbox"
                  checked={focusToday && !slotsFull}
                  disabled={slotsFull}
                  onChange={(e) => setFocusToday(e.target.checked)}
                />
                <span>
                  {slotsFull ? "Today full (3/3)" : "Add to Focus Today"}
                </span>
              </label>
            </div>
          )}
        </div>

        {/* Study Material Attachment */}
        <div className="border-t border-line pt-3">
          <span className="mb-2 block text-[12.5px] font-medium text-ink-muted">
            Study material (optional)
          </span>
          <div className="flex gap-1.5">
            {(
              [
                { id: "none", label: "None" },
                { id: "pdf", label: "PDF files" },
                { id: "youtube", label: "YouTube" },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setResourceType(opt.id)}
                aria-pressed={resourceType === opt.id}
                className={`rounded-md border px-2.5 py-1 text-[12.5px] ${
                  resourceType === opt.id
                    ? "border-accent bg-accent-subtle font-medium text-ink"
                    : "border-line bg-canvas text-ink-muted hover:bg-surface-hover hover:text-ink"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {resourceType === "pdf" && (
            <div className="mt-2.5 space-y-2 rounded-md border border-line bg-canvas p-2.5">
              {pdfPaths.length === 0 ? (
                <p className="px-1 text-[12.5px] text-ink-faint">
                  No PDFs attached yet. You can select one or multiple files.
                </p>
              ) : (
                <ul className="max-h-32 space-y-1 overflow-y-auto">
                  {pdfPaths.map((p) => (
                    <li
                      key={p}
                      className="flex items-center justify-between gap-2 rounded bg-surface px-2.5 py-1.5 text-[12.5px] text-ink"
                    >
                      <span className="flex min-w-0 items-center gap-2">
                        <FileText
                          className="h-3.5 w-3.5 shrink-0 text-ink-muted"
                          aria-hidden="true"
                        />
                        <span className="truncate" title={p}>
                          {extractFileName(p)}
                        </span>
                      </span>
                      <button
                        type="button"
                        onClick={() => handleRemovePdfPath(p)}
                        aria-label={`Remove ${extractFileName(p)}`}
                        className="rounded p-0.5 text-ink-faint hover:bg-surface-hover hover:text-danger"
                      >
                        <X className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </li>
                  ))}
                </ul>
              )}

              <button
                type="button"
                onClick={() => void handlePickPdfs()}
                className="inline-flex items-center gap-1.5 rounded-md border border-line bg-surface px-2.5 py-1 text-[12px] text-ink hover:bg-surface-hover"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                {pdfPaths.length > 0 ? "Add more PDFs" : "Choose PDFs"}
              </button>
            </div>
          )}

          {resourceType === "youtube" && (
            <div className="mt-2.5 space-y-1.5">
              <div className="relative">
                <Link2
                  className="pointer-events-none absolute top-2.5 left-2.5 h-3.5 w-3.5 text-ink-faint"
                  aria-hidden="true"
                />
                <input
                  type="url"
                  value={youtubeUrl}
                  onChange={(e) => setYoutubeUrl(e.target.value)}
                  placeholder="https://www.youtube.com/watch?v=..."
                  className="w-full rounded-md border border-line bg-canvas py-1.5 pr-3 pl-8 text-[13px] text-ink placeholder:text-ink-faint"
                />
              </div>
              {youtubeUrl.trim() && (
                <p
                  className={`text-[12px] ${
                    parsedYoutube ? "text-sage" : "text-ink-faint"
                  }`}
                >
                  {parsedYoutube
                    ? parsedYoutube.isPlaylist
                      ? "YouTube playlist detected"
                      : "YouTube video detected"
                    : "Paste a valid youtube.com or youtu.be link"}
                </p>
              )}
            </div>
          )}
        </div>

        <div className="flex justify-end gap-2 border-t border-line pt-3">
          <button
            type="button"
            onClick={closeTaskModal}
            className="rounded-md px-3 py-1.5 text-[13px] text-ink-muted hover:bg-surface-hover hover:text-ink"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={saving}
            className="rounded-md bg-accent px-4 py-1.5 text-[13px] font-medium text-accent-ink hover:bg-accent-hover disabled:opacity-40"
          >
            {saving ? "Saving..." : editing ? "Save changes" : "Create task"}
          </button>
        </div>
      </form>
    </Dialog>
  );
}
