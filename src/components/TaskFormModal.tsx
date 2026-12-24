import { useEffect, useId, useState, type FormEvent } from "react";
import { FileText, FolderOpen, Youtube } from "lucide-react";
import { api, isTauriRuntime } from "../lib/tauri";
import { extractFileName, parseYouTubeUrl } from "../lib/youtube";
import type {
  CreateTaskInput,
  ResourceType,
  Task,
  UpdateTaskInput,
} from "../types/models";
import { ModalDialog } from "./ModalDialog";

interface TaskFormModalProps {
  open: boolean;
  editingTask: Task | null;
  todayFocusCount: number;
  maxFocusPerDay: number;
  onClose: () => void;
  onCreate: (input: CreateTaskInput) => Promise<void>;
  onUpdate: (input: UpdateTaskInput) => Promise<void>;
}

export function TaskFormModal({
  open,
  editingTask,
  todayFocusCount,
  maxFocusPerDay,
  onClose,
  onCreate,
  onUpdate,
}: TaskFormModalProps) {
  const [title, setTitle] = useState("");
  const [firstStep, setFirstStep] = useState("");
  const [deadline, setDeadline] = useState("");
  const [focusToday, setFocusToday] = useState(true);
  const [resourceType, setResourceType] = useState<ResourceType>("none");
  const [pdfPath, setPdfPath] = useState<string>("");
  const [youtubeUrl, setYoutubeUrl] = useState<string>("");

  const [touchedTitle, setTouchedTitle] = useState(false);
  const [touchedStep, setTouchedStep] = useState(false);
  const [touchedYt, setTouchedYt] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);

  const titleInputId = useId();
  const titleErrorId = useId();
  const stepInputId = useId();
  const stepHintId = useId();
  const stepErrorId = useId();
  const deadlineInputId = useId();
  const ytInputId = useId();
  const ytErrorId = useId();

  const focusSlotsFull = todayFocusCount >= maxFocusPerDay;

  useEffect(() => {
    if (!open) return;
    if (editingTask) {
      setTitle(editingTask.title);
      setFirstStep(editingTask.firstStep);
      setDeadline(editingTask.deadline ?? "");
      setFocusToday(false);
      setResourceType(editingTask.resourceType);
      setPdfPath(editingTask.pdfPath ?? "");
      setYoutubeUrl(editingTask.youtubeUrl ?? "");
    } else {
      setTitle("");
      setFirstStep("");
      setDeadline("");
      setFocusToday(!focusSlotsFull);
      setResourceType("none");
      setPdfPath("");
      setYoutubeUrl("");
    }
    setTouchedTitle(false);
    setTouchedStep(false);
    setTouchedYt(false);
    setSubmitted(false);
    setServerError(null);
  }, [open, editingTask, focusSlotsFull]);

  const titleInvalid = (touchedTitle || submitted) && title.trim().length === 0;
  const stepInvalid =
    (touchedStep || submitted) && firstStep.trim().length === 0;
  const parsedYt =
    resourceType === "youtube" ? parseYouTubeUrl(youtubeUrl) : null;
  const ytInvalid =
    resourceType === "youtube" &&
    (touchedYt || submitted) &&
    youtubeUrl.trim().length > 0 &&
    !parsedYt;
  const ytEmptyOnSubmit =
    resourceType === "youtube" && submitted && youtubeUrl.trim().length === 0;
  const pdfEmptyOnSubmit =
    resourceType === "pdf" && submitted && pdfPath.trim().length === 0;

  const handleBrowsePdf = async () => {
    if (!isTauriRuntime()) return;
    const picked = await api.pickPdfFile();
    if (picked) {
      setPdfPath(picked);
      setServerError(null);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSubmitted(true);
    setServerError(null);

    if (title.trim().length === 0 || firstStep.trim().length === 0) {
      return;
    }
    if (resourceType === "pdf" && pdfPath.trim().length === 0) {
      return;
    }
    if (resourceType === "youtube" && !parsedYt) {
      return;
    }

    setSubmitting(true);
    try {
      const cleanResource: ResourceType = resourceType;
      const cleanPdf = cleanResource === "pdf" ? pdfPath.trim() : null;
      const cleanYt =
        cleanResource === "youtube" && parsedYt ? parsedYt.normalizedUrl : null;

      const cleanDeadline = deadline.trim() || null;

      if (editingTask) {
        await onUpdate({
          id: editingTask.id,
          title: title.trim(),
          firstStep: firstStep.trim(),
          deadline: cleanDeadline,
          resourceType: cleanResource,
          pdfPath: cleanPdf,
          youtubeUrl: cleanYt,
        });
      } else {
        await onCreate({
          title: title.trim(),
          firstStep: firstStep.trim(),
          focusToday: focusToday && !focusSlotsFull,
          deadline: cleanDeadline,
          resourceType: cleanResource,
          pdfPath: cleanPdf,
          youtubeUrl: cleanYt,
        });
      }
      onClose();
    } catch (err) {
      setServerError(err instanceof Error ? err.message : String(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      title={editingTask ? "Edit task" : "New task"}
      description="Write what you're doing and a tiny 2-minute first step."
    >
      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        <div>
          <label
            htmlFor={titleInputId}
            className="block text-xs font-medium text-ink-muted"
          >
            Task title
          </label>
          <input
            id={titleInputId}
            type="text"
            required
            autoFocus
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            onBlur={() => setTouchedTitle(true)}
            aria-invalid={titleInvalid ? "true" : "false"}
            aria-describedby={titleInvalid ? titleErrorId : undefined}
            placeholder="e.g., Study Operating Systems Chapter 4"
            className="mt-1.5 w-full rounded-lg border border-line-strong bg-desk px-3 py-2 text-sm text-ink placeholder:text-ink-faint focus:border-accent focus:outline-none"
          />
          {titleInvalid ? (
            <p id={titleErrorId} className="mt-1.5 text-xs text-danger">
              Please enter a task title.
            </p>
          ) : null}
        </div>

        <div>
          <label
            htmlFor={stepInputId}
            className="block text-xs font-medium text-ink-muted"
          >
            Small first step
          </label>
          <p id={stepHintId} className="mt-0.5 text-[11px] text-ink-faint">
            Make it small enough that starting takes zero willpower.
          </p>
          <input
            id={stepInputId}
            type="text"
            required
            value={firstStep}
            onChange={(e) => setFirstStep(e.target.value)}
            onBlur={() => setTouchedStep(true)}
            aria-invalid={stepInvalid ? "true" : "false"}
            aria-describedby={
              stepInvalid ? `${stepHintId} ${stepErrorId}` : stepHintId
            }
            placeholder="e.g., Open the PDF and read the first 2 paragraphs"
            className="mt-1.5 w-full rounded-lg border border-line-strong bg-desk px-3 py-2 text-sm text-ink placeholder:text-ink-faint focus:border-accent focus:outline-none"
          />
          {stepInvalid ? (
            <p id={stepErrorId} className="mt-1.5 text-xs text-danger">
              Please enter a small first step.
            </p>
          ) : null}
        </div>

        <div>
          <label
            htmlFor={deadlineInputId}
            className="block text-xs font-medium text-ink-muted"
          >
            Deadline (optional)
          </label>
          <div className="mt-1.5 flex items-center gap-2">
            <input
              id={deadlineInputId}
              name="deadline"
              type="date"
              value={deadline}
              onChange={(e) => setDeadline(e.target.value)}
              className="flex-1 rounded-lg border border-line-strong bg-desk px-3 py-2 font-mono text-xs text-ink focus:border-accent focus:outline-none"
            />
            {deadline ? (
              <button
                type="button"
                onClick={() => setDeadline("")}
                className="rounded-lg border border-line bg-surface px-2.5 py-2 text-xs text-ink-muted transition hover:border-line-strong hover:text-ink"
              >
                Clear
              </button>
            ) : null}
          </div>
        </div>

        <div className="space-y-2">
          <span className="block text-xs font-medium text-ink-muted">
            Study material (optional)
          </span>
          <div className="grid grid-cols-3 gap-2">
            {(
              [
                { id: "none", label: "None" },
                { id: "pdf", label: "Local PDF" },
                { id: "youtube", label: "YouTube" },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setResourceType(opt.id)}
                className={`inline-flex items-center justify-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-medium transition ${
                  resourceType === opt.id
                    ? "border-accent bg-accent/10 text-ink"
                    : "border-line bg-desk text-ink-muted hover:border-line-strong hover:text-ink"
                }`}
              >
                {opt.id === "pdf" ? (
                  <FileText className="h-3.5 w-3.5" aria-hidden="true" />
                ) : opt.id === "youtube" ? (
                  <Youtube className="h-3.5 w-3.5" aria-hidden="true" />
                ) : null}
                {opt.label}
              </button>
            ))}
          </div>

          {resourceType === "pdf" ? (
            <div className="space-y-1.5">
              <div className="flex items-center gap-2">
                <div className="min-w-0 flex-1 truncate rounded-lg border border-line bg-desk px-3 py-2 text-xs text-ink-muted">
                  {pdfPath ? extractFileName(pdfPath) : "No PDF chosen yet"}
                </div>
                <button
                  type="button"
                  onClick={() => void handleBrowsePdf()}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-line-strong bg-surface-2 px-3 py-2 text-xs font-medium text-ink transition hover:border-ink-faint"
                >
                  <FolderOpen className="h-3.5 w-3.5" aria-hidden="true" />
                  Choose PDF
                </button>
              </div>
              {pdfEmptyOnSubmit ? (
                <p className="text-xs text-danger">
                  Choose a local PDF file, or switch material back to None.
                </p>
              ) : null}
            </div>
          ) : null}

          {resourceType === "youtube" ? (
            <div>
              <label htmlFor={ytInputId} className="sr-only">
                YouTube video or playlist link
              </label>
              <input
                id={ytInputId}
                type="url"
                value={youtubeUrl}
                onChange={(e) => setYoutubeUrl(e.target.value)}
                onBlur={() => setTouchedYt(true)}
                aria-invalid={ytInvalid || ytEmptyOnSubmit ? "true" : "false"}
                aria-describedby={
                  ytInvalid || ytEmptyOnSubmit ? ytErrorId : undefined
                }
                placeholder="https://www.youtube.com/watch?v=... or playlist link"
                className="w-full rounded-lg border border-line-strong bg-desk px-3 py-2 text-xs text-ink placeholder:text-ink-faint focus:border-accent focus:outline-none"
              />
              {ytInvalid || ytEmptyOnSubmit ? (
                <p id={ytErrorId} className="mt-1 text-xs text-danger">
                  Enter a valid YouTube video or playlist URL.
                </p>
              ) : null}
            </div>
          ) : null}
        </div>

        {!editingTask ? (
          <label className="flex items-start gap-3 rounded-lg border border-line bg-desk px-3.5 py-3">
            <input
              type="checkbox"
              checked={focusToday && !focusSlotsFull}
              disabled={focusSlotsFull}
              onChange={(e) => setFocusToday(e.target.checked)}
              className="mt-0.5 h-4 w-4"
            />
            <span className="text-xs">
              <span className="font-medium text-ink">
                Add to Today&apos;s Focus ({todayFocusCount}/{maxFocusPerDay})
              </span>
              <span className="mt-0.5 block text-[11px] text-ink-faint">
                {focusSlotsFull
                  ? "Today's 3 focus slots are full. This task will be saved to your backlog."
                  : "Keep today limited to 3 focus tasks."}
              </span>
            </span>
          </label>
        ) : null}

        {serverError ? (
          <p
            role="alert"
            className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-danger"
          >
            {serverError}
          </p>
        ) : null}

        <div className="flex items-center justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg px-3.5 py-2 text-xs font-medium text-ink-muted transition hover:bg-surface-2 hover:text-ink"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="rounded-lg bg-accent px-4 py-2 text-xs font-semibold text-accent-ink transition hover:bg-accent-hover disabled:opacity-50"
          >
            {submitting
              ? "Saving…"
              : editingTask
                ? "Save changes"
                : "Create task"}
          </button>
        </div>
      </form>
    </ModalDialog>
  );
}
