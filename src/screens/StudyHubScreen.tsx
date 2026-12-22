import { useState, type FormEvent } from "react";
import { BookOpen, FileText, FolderOpen, Youtube } from "lucide-react";
import { api } from "../lib/tauri";
import { parseYouTubeUrl } from "../lib/youtube";
import type { Task } from "../types/models";

interface StudyHubScreenProps {
  task: Task | null;
  tasks: Task[];
  onSelectTask: (taskId: string) => void;
  onTaskUpdated: (task: Task) => void;
  onGoToToday: () => void;
}

export function StudyHubScreen({
  task,
  tasks,
  onSelectTask,
  onTaskUpdated,
  onGoToToday,
}: StudyHubScreenProps) {
  const [youtubeDraft, setYoutubeDraft] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const todoTasks = tasks.filter((t) => t.status === "todo");

  if (!task) {
    return (
      <div className="mx-auto mt-12 max-w-md rounded-xl border border-line bg-surface p-8 text-center">
        <BookOpen className="mx-auto h-7 w-7 text-accent" />
        <h1
          className="mt-3 text-xl font-normal text-ink"
          style={{ fontFamily: "var(--font-serif-display)" }}
        >
          Pick a task to study
        </h1>
        <p className="mt-1.5 text-xs leading-relaxed text-ink-muted">
          Add a task on Today first, then attach a local PDF or YouTube video
          to study alongside your timer and notes.
        </p>
        <button
          type="button"
          onClick={onGoToToday}
          className="mt-5 rounded-lg bg-accent px-4 py-2 text-xs font-semibold text-accent-ink hover:bg-accent-hover"
        >
          Go to Today
        </button>
      </div>
    );
  }

  const handleAttachPdf = async () => {
    setError(null);
    try {
      const picked = await api.pickPdfFile();
      if (!picked) return;
      setSaving(true);
      const updated = await api.attachPdfToTask(task.id, picked);
      onTaskUpdated(updated);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setSaving(false);
    }
  };

  const handleAttachYoutube = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    const parsed = parseYouTubeUrl(youtubeDraft);
    if (!parsed) {
      setError("Paste a valid YouTube video or playlist link.");
      return;
    }
    setSaving(true);
    try {
      const updated = await api.attachYoutubeToTask(
        task.id,
        parsed.normalizedUrl,
        parsed.canonicalId,
        parsed.isPlaylist,
        parsed.startSeconds
      );
      setYoutubeDraft("");
      onTaskUpdated(updated);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="mx-auto max-w-2xl px-4 py-5 space-y-8">
      <header className="flex flex-wrap items-end justify-between gap-4 border-b border-line pb-5">
        <div>
          <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-ink-faint">
            Study desk
          </p>
          <h1
            className="mt-1 text-2xl font-normal text-ink"
            style={{ fontFamily: "var(--font-serif-display)" }}
          >
            {task.title}
          </h1>
          <p className="mt-1 text-xs text-ink-muted">
            <span className="text-accent">First step →</span> {task.firstStep}
          </p>
        </div>

        {todoTasks.length > 1 ? (
          <select
            aria-label="Switch task to study"
            value={task.id}
            onChange={(e) => onSelectTask(e.target.value)}
            className="rounded-lg border border-line-strong bg-surface px-3 py-1.5 text-xs text-ink focus:border-accent focus:outline-none"
          >
            {todoTasks.map((t) => (
              <option key={t.id} value={t.id}>
                {t.title}
              </option>
            ))}
          </select>
        ) : null}
      </header>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <section className="flex flex-col justify-between rounded-xl border border-line bg-surface p-6">
          <div>
            <FileText className="h-5 w-5 text-accent" />
            <h2 className="mt-3 text-sm font-semibold text-ink">
              Open a local PDF
            </h2>
            <p className="mt-1.5 text-xs leading-relaxed text-ink-muted">
              Offline reader with dark reading mode, text search, session page
              goal, last-page memory, and page-tagged notes.
            </p>
          </div>
          <button
            type="button"
            disabled={saving}
            onClick={() => void handleAttachPdf()}
            className="mt-5 inline-flex w-full items-center justify-center gap-2 rounded-lg bg-accent px-4 py-2 text-xs font-semibold text-accent-ink transition hover:bg-accent-hover disabled:opacity-50"
          >
            <FolderOpen className="h-3.5 w-3.5" aria-hidden="true" />
            Choose PDF file
          </button>
        </section>

        <section className="flex flex-col justify-between rounded-xl border border-line bg-surface p-6">
          <div>
            <Youtube className="h-5 w-5 text-accent" />
            <h2 className="mt-3 text-sm font-semibold text-ink">
              Watch a YouTube lecture
            </h2>
            <p className="mt-1.5 text-xs leading-relaxed text-ink-muted">
              No feed, search bar, or comments. Remembers where you stopped,
              pauses on breaks, and links notes to exact timestamps.
            </p>
          </div>
          <form
            onSubmit={(e) => void handleAttachYoutube(e)}
            className="mt-5 space-y-2"
          >
            <input
              type="url"
              value={youtubeDraft}
              onChange={(e) => setYoutubeDraft(e.target.value)}
              placeholder="Paste YouTube video or playlist link…"
              className="w-full rounded-lg border border-line-strong bg-desk px-3 py-2 text-xs text-ink placeholder:text-ink-faint focus:border-accent focus:outline-none"
            />
            <button
              type="submit"
              disabled={saving || youtubeDraft.trim().length === 0}
              className="w-full rounded-lg border border-line-strong bg-surface-2 px-4 py-2 text-xs font-semibold text-ink transition hover:border-accent hover:text-accent disabled:opacity-40"
            >
              Attach &amp; watch
            </button>
          </form>
        </section>
      </div>

      {error ? (
        <p
          role="alert"
          className="rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-2.5 text-xs text-red-300"
        >
          {error}
        </p>
      ) : null}
    </div>
  );
}
