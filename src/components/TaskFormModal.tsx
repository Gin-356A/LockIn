import { useEffect, useId, useState, type FormEvent } from "react";
import type { CreateTaskInput, Task, UpdateTaskInput } from "../types/models";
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
  const [focusToday, setFocusToday] = useState(true);
  const [touchedTitle, setTouchedTitle] = useState(false);
  const [touchedStep, setTouchedStep] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);

  const titleInputId = useId();
  const titleErrorId = useId();
  const stepInputId = useId();
  const stepHintId = useId();
  const stepErrorId = useId();

  const focusSlotsFull = todayFocusCount >= maxFocusPerDay;

  useEffect(() => {
    if (!open) return;
    if (editingTask) {
      setTitle(editingTask.title);
      setFirstStep(editingTask.firstStep);
      setFocusToday(false);
    } else {
      setTitle("");
      setFirstStep("");
      setFocusToday(!focusSlotsFull);
    }
    setTouchedTitle(false);
    setTouchedStep(false);
    setSubmitted(false);
    setServerError(null);
  }, [open, editingTask, focusSlotsFull]);

  const titleInvalid = (touchedTitle || submitted) && title.trim().length === 0;
  const stepInvalid =
    (touchedStep || submitted) && firstStep.trim().length === 0;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSubmitted(true);
    setServerError(null);

    if (title.trim().length === 0 || firstStep.trim().length === 0) {
      return;
    }

    setSubmitting(true);
    try {
      if (editingTask) {
        await onUpdate({
          id: editingTask.id,
          title: title.trim(),
          firstStep: firstStep.trim(),
          resourceType: editingTask.resourceType,
          pdfPath: editingTask.pdfPath,
          youtubeUrl: editingTask.youtubeUrl,
        });
      } else {
        await onCreate({
          title: title.trim(),
          firstStep: firstStep.trim(),
          focusToday: focusToday && !focusSlotsFull,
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
      description="Give it a clear name and a tiny first step so starting feels effortless."
    >
      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        <div>
          <label
            htmlFor={titleInputId}
            className="block text-sm font-medium text-zinc-200"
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
            className="mt-1.5 w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3.5 py-2.5 text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-emerald-500 focus:outline-none"
          />
          {titleInvalid ? (
            <p id={titleErrorId} className="mt-1.5 text-xs text-red-400">
              Please enter a task title.
            </p>
          ) : null}
        </div>

        <div>
          <label
            htmlFor={stepInputId}
            className="block text-sm font-medium text-zinc-200"
          >
            Small first step
          </label>
          <p id={stepHintId} className="mt-0.5 text-xs text-zinc-400">
            Something tiny you can do in 1–2 minutes to break the ice.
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
            className="mt-1.5 w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3.5 py-2.5 text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-emerald-500 focus:outline-none"
          />
          {stepInvalid ? (
            <p id={stepErrorId} className="mt-1.5 text-xs text-red-400">
              Please enter a small first step so starting is easy.
            </p>
          ) : null}
        </div>

        {!editingTask ? (
          <label className="flex items-start gap-3 rounded-xl border border-zinc-800 bg-zinc-950/70 p-3.5">
            <input
              type="checkbox"
              checked={focusToday && !focusSlotsFull}
              disabled={focusSlotsFull}
              onChange={(e) => setFocusToday(e.target.checked)}
              className="mt-0.5 h-4 w-4 rounded border-zinc-600"
            />
            <span className="text-sm">
              <span className="font-medium text-zinc-200">
                Add to Today&apos;s Focus ({todayFocusCount}/{maxFocusPerDay})
              </span>
              <span className="block text-xs text-zinc-400">
                {focusSlotsFull
                  ? "Today already has 3 focus tasks. This will be saved in your task list."
                  : "Pick at most 3 focus tasks a day to keep things calm."}
              </span>
            </span>
          </label>
        ) : null}

        {serverError ? (
          <p
            role="alert"
            className="rounded-xl border border-red-500/30 bg-red-500/10 px-3.5 py-2.5 text-xs text-red-300"
          >
            {serverError}
          </p>
        ) : null}

        <div className="flex items-center justify-end gap-2.5 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl px-4 py-2 text-sm font-medium text-zinc-300 transition hover:bg-zinc-800"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="rounded-xl bg-emerald-500 px-4 py-2 text-sm font-semibold text-zinc-950 transition hover:bg-emerald-400 disabled:opacity-50"
          >
            {submitting
              ? "Saving..."
              : editingTask
                ? "Save changes"
                : "Create task"}
          </button>
        </div>
      </form>
    </ModalDialog>
  );
}
