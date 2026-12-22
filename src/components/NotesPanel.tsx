import { useState, type FormEvent } from "react";
import { Bookmark, Check, Pencil, Plus, Trash2, X } from "lucide-react";
import { formatCountdown } from "../lib/time";
import type { Note, NoteSourceType } from "../types/models";

interface NotesPanelProps {
  notes: Note[];
  sourceType: NoteSourceType;
  currentPage?: number;
  currentVideoSeconds?: number;
  onAddNote: (content: string) => Promise<void>;
  onUpdateNote: (id: string, content: string) => Promise<void>;
  onDeleteNote: (id: string) => Promise<void>;
  onJumpToPage?: (page: number) => void;
  onJumpToTimestamp?: (seconds: number) => void;
}

export function NotesPanel({
  notes,
  sourceType,
  currentPage,
  currentVideoSeconds,
  onAddNote,
  onUpdateNote,
  onDeleteNote,
  onJumpToPage,
  onJumpToTimestamp,
}: NotesPanelProps) {
  const [draft, setDraft] = useState("");
  const [saving, setSaving] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState("");
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const trimmed = draft.trim();
    if (!trimmed) return;
    setSaving(true);
    setError(null);
    try {
      await onAddNote(trimmed);
      setDraft("");
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setSaving(false);
    }
  };

  const handleSaveEdit = async (id: string) => {
    const trimmed = editDraft.trim();
    if (!trimmed) return;
    try {
      await onUpdateNote(id, trimmed);
      setEditingId(null);
      setEditDraft("");
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  };

  const anchorBadge =
    sourceType === "pdf" && currentPage
      ? `Page ${currentPage}`
      : sourceType === "youtube" && currentVideoSeconds !== undefined
        ? formatCountdown(currentVideoSeconds)
        : null;

  return (
    <aside
      aria-label="Study notes"
      className="flex h-full min-h-[28rem] flex-col rounded-2xl border border-zinc-800 bg-zinc-900/70"
    >
      <div className="flex items-center justify-between border-b border-zinc-800 px-4 py-3">
        <div className="flex items-center gap-2">
          <Bookmark className="h-4 w-4 text-emerald-400" aria-hidden="true" />
          <h2 className="text-sm font-semibold text-zinc-100">Notes</h2>
          <span className="rounded-full bg-zinc-800 px-2 py-0.5 text-[11px] text-zinc-400">
            {notes.length}
          </span>
        </div>
        {anchorBadge ? (
          <span className="rounded-md bg-emerald-500/15 px-2 py-0.5 font-mono text-[11px] font-medium text-emerald-300 tabular-nums">
            @ {anchorBadge}
          </span>
        ) : null}
      </div>

      {/* Add note form */}
      <form
        onSubmit={handleSubmit}
        className="border-b border-zinc-800 p-3 space-y-2"
      >
        <textarea
          rows={3}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
              e.preventDefault();
              void handleSubmit(e);
            }
          }}
          placeholder={
            sourceType === "pdf"
              ? `Note for page ${currentPage ?? 1}… (Ctrl+Enter to save)`
              : sourceType === "youtube"
                ? `Note at ${formatCountdown(currentVideoSeconds ?? 0)}… (Ctrl+Enter to save)`
                : "Write a study note… (Ctrl+Enter to save)"
          }
          className="w-full resize-none rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-xs text-zinc-100 placeholder:text-zinc-500 focus:border-emerald-500 focus:outline-none"
        />
        {error ? (
          <p role="alert" className="text-[11px] text-red-400">
            {error}
          </p>
        ) : null}
        <div className="flex justify-end">
          <button
            type="submit"
            disabled={saving || draft.trim().length === 0}
            className="inline-flex items-center gap-1 rounded-lg bg-emerald-500 px-3 py-1.5 text-xs font-semibold text-zinc-950 transition hover:bg-emerald-400 disabled:opacity-40"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            {saving ? "Saving…" : "Save note"}
          </button>
        </div>
      </form>

      {/* Notes list */}
      <div className="flex-1 overflow-y-auto p-3 space-y-2.5">
        {notes.length === 0 ? (
          <p className="py-8 text-center text-xs text-zinc-500">
            No notes yet. Notes automatically capture your current{" "}
            {sourceType === "pdf" ? "page number" : "video timestamp"}.
          </p>
        ) : (
          notes.map((note) => {
            const isEditing = editingId === note.id;
            return (
              <div
                key={note.id}
                className="rounded-xl border border-zinc-800/90 bg-zinc-950/70 p-3 text-xs"
              >
                <div className="mb-1.5 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    {note.pageNumber != null ? (
                      <button
                        type="button"
                        onClick={() => onJumpToPage?.(note.pageNumber!)}
                        className="rounded bg-emerald-500/15 px-1.5 py-0.5 font-mono text-[11px] font-medium text-emerald-300 transition hover:bg-emerald-500/25"
                      >
                        p. {note.pageNumber}
                      </button>
                    ) : null}
                    {note.videoTimestampSeconds != null ? (
                      <button
                        type="button"
                        onClick={() =>
                          onJumpToTimestamp?.(note.videoTimestampSeconds!)
                        }
                        className="rounded bg-emerald-500/15 px-1.5 py-0.5 font-mono text-[11px] font-medium text-emerald-300 transition hover:bg-emerald-500/25 tabular-nums"
                      >
                        {formatCountdown(note.videoTimestampSeconds)}
                      </button>
                    ) : null}
                  </div>

                  {!isEditing ? (
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        aria-label="Edit note"
                        onClick={() => {
                          setEditingId(note.id);
                          setEditDraft(note.content);
                        }}
                        className="rounded p-1 text-zinc-500 transition hover:bg-zinc-800 hover:text-zinc-200"
                      >
                        <Pencil className="h-3 w-3" />
                      </button>
                      <button
                        type="button"
                        aria-label="Delete note"
                        onClick={() => void onDeleteNote(note.id)}
                        className="rounded p-1 text-zinc-500 transition hover:bg-zinc-800 hover:text-red-400"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </div>
                  ) : null}
                </div>

                {isEditing ? (
                  <div className="space-y-2">
                    <textarea
                      rows={3}
                      value={editDraft}
                      onChange={(e) => setEditDraft(e.target.value)}
                      className="w-full resize-none rounded-lg border border-zinc-700 bg-zinc-900 p-2 text-xs text-zinc-100 focus:border-emerald-500 focus:outline-none"
                    />
                    <div className="flex justify-end gap-1.5">
                      <button
                        type="button"
                        onClick={() => setEditingId(null)}
                        className="inline-flex items-center gap-1 rounded px-2 py-1 text-[11px] text-zinc-400 hover:bg-zinc-800"
                      >
                        <X className="h-3 w-3" />
                        Cancel
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleSaveEdit(note.id)}
                        className="inline-flex items-center gap-1 rounded bg-emerald-500 px-2 py-1 text-[11px] font-semibold text-zinc-950 hover:bg-emerald-400"
                      >
                        <Check className="h-3 w-3" />
                        Save
                      </button>
                    </div>
                  </div>
                ) : (
                  <p className="whitespace-pre-wrap leading-relaxed text-zinc-200">
                    {note.content}
                  </p>
                )}
              </div>
            );
          })
        )}
      </div>
    </aside>
  );
}
