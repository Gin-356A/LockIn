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
      <div className="mx-auto max-w-xl rounded-3xl border border-zinc-800 bg-zinc-900/60 p-8 text-center">
        <BookOpen className="mx-auto h-9 w-9 text-emerald-400" />
        <h1 className="mt-3 text-xl font-semibold text-zinc-100">
          Pick a task to study
        </h1>
        <p className="mt-1 text-sm text-zinc-400">
          Create a task on Today first, then attach a local PDF or YouTube
          lecture to study with your timer and notes.
        </p>
        <button
          type="button"
          onClick={onGoToToday}
          className="mt-5 rounded-xl bg-emerald-500 px-5 py-2.5 text-sm font-semibold text-zinc-950 hover:bg-emerald-400"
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
    <div className="mx-auto max-w-2xl space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xs font-medium uppercase tracking-wider text-zinc-400">
            Study workspace
          </p>
          <h1 className="mt-1 text-xl font-semibold text-zinc-50">
            {task.title}
          </h1>
          <p className="mt-0.5 text-sm text-zinc-400">
            First step: {task.firstStep}
          </p>
        </div>

        {todoTasks.length > 1 ? (
          <select
            aria-label="Switch task to study"
            value={task.id}
            onChange={(e) => onSelectTask(e.target.value)}
            className="rounded-xl border border-zinc-700 bg-zinc-900 px-3 py-2 text-xs text-zinc-200 focus:border-emerald-500 focus:outline-none"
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
        {/* Local PDF card */}
        <section className="flex flex-col justify-between rounded-2xl border border-zinc-800 bg-zinc-900/70 p-6">
          <div>
            <FileText className="h-7 w-7 text-emerald-400" />
            <h2 className="mt-3 text-base font-semibold text-zinc-100">
              Study a local PDF
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-zinc-400">
              100% offline PDF reader with dark reading mode, text search,
              session page goal, last-page memory, and page-linked notes.
            </p>
          </div>
          <button
            type="button"
            disabled={saving}
            onClick={() => void handleAttachPdf()}
            className="mt-5 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-500 px-4 py-2.5 text-sm font-semibold text-zinc-950 transition hover:bg-emerald-400 disabled:opacity-50"
          >
            <FolderOpen className="h-4 w-4" aria-hidden="true" />
            Open local PDF
          </button>
        </section>

        {/* YouTube card */}
        <section className="flex flex-col justify-between rounded-2xl border border-zinc-800 bg-zinc-900/70 p-6">
          <div>
            <Youtube className="h-7 w-7 text-emerald-400" />
            <h2 className="mt-3 text-base font-semibold text-zinc-100">
              Study a YouTube video
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-zinc-400">
              Watch a video or playlist with no feed or comments, speed control,
              resume memory, auto-pause on breaks, and timestamped notes.
            </p>
          </div>
          <form onSubmit={(e) => void handleAttachYoutube(e)} className="mt-5 space-y-2">
            <input
              type="url"
              value={youtubeDraft}
              onChange={(e) => setYoutubeDraft(e.target.value)}
              placeholder="Paste YouTube video or playlist link…"
              className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-xs text-zinc-100 placeholder:text-zinc-500 focus:border-emerald-500 focus:outline-none"
            />
            <button
              type="submit"
              disabled={saving || youtubeDraft.trim().length === 0}
              className="w-full rounded-xl border border-emerald-500/40 bg-emerald-500/15 px-4 py-2 text-sm font-semibold text-emerald-200 transition hover:bg-emerald-500/25 disabled:opacity-40"
            >
              Attach &amp; Watch
            </button>
          </form>
        </section>
      </div>

      {error ? (
        <p
          role="alert"
          className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-2.5 text-xs text-red-300"
        >
          {error}
        </p>
      ) : null}
    </div>
  );
}
