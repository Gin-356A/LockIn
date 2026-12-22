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
      ? `p.${currentPage}`
      : sourceType === "youtube" && currentVideoSeconds !== undefined
        ? formatCountdown(currentVideoSeconds)
        : null;

  return (
    <aside
      aria-label="Study notes"
      className="flex h-full min-h-[26rem] flex-col rounded-xl border border-line bg-surface"
    >
      <div className="flex items-center justify-between border-b border-line px-4 py-3">
        <div className="flex items-center gap-2">
          <Bookmark className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
          <h2 className="text-xs font-semibold uppercase tracking-[0.1em] text-ink-muted">
            Notes
          </h2>
          <span className="font-mono text-[11px] text-ink-faint">
            ({notes.length})
          </span>
        </div>
        {anchorBadge ? (
          <span className="rounded bg-desk px-2 py-0.5 font-mono text-[11px] text-accent tabular-nums">
            @ {anchorBadge}
          </span>
        ) : null}
      </div>

      {/* Add note form */}
      <form
        onSubmit={handleSubmit}
        className="space-y-2 border-b border-line p-3"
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
              ? `Jot down a note for p.${currentPage ?? 1}… (Ctrl+Enter)`
              : sourceType === "youtube"
                ? `Note at ${formatCountdown(currentVideoSeconds ?? 0)}… (Ctrl+Enter)`
                : "Write a study note… (Ctrl+Enter)"
          }
          className="w-full resize-none rounded-lg border border-line-strong bg-desk px-3 py-2 text-xs leading-relaxed text-ink placeholder:text-ink-faint focus:border-accent focus:outline-none"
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
            className="inline-flex items-center gap-1 rounded-md bg-accent px-3 py-1.5 text-xs font-semibold text-accent-ink transition hover:bg-accent-hover disabled:opacity-35"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            {saving ? "Saving…" : "Save note"}
          </button>
        </div>
      </form>

      {/* Notes list */}
      <div className="flex-1 divide-y divide-line/70 overflow-y-auto px-3.5 py-1">
        {notes.length === 0 ? (
          <p className="py-10 text-center text-xs text-ink-faint">
            Notes automatically tag your current{" "}
            {sourceType === "pdf" ? "page number" : "video timestamp"}.
          </p>
        ) : (
          notes.map((note) => {
            const isEditing = editingId === note.id;
            return (
              <div key={note.id} className="group py-3 text-xs">
                <div className="mb-1 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    {note.pageNumber != null ? (
                      <button
                        type="button"
                        onClick={() => onJumpToPage?.(note.pageNumber!)}
                        className="rounded bg-desk px-1.5 py-0.5 font-mono text-[11px] text-accent transition hover:bg-surface-2"
                      >
                        p.{note.pageNumber}
                      </button>
                    ) : null}
                    {note.videoTimestampSeconds != null ? (
                      <button
                        type="button"
                        onClick={() =>
                          onJumpToTimestamp?.(note.videoTimestampSeconds!)
                        }
                        className="rounded bg-desk px-1.5 py-0.5 font-mono text-[11px] text-accent transition hover:bg-surface-2 tabular-nums"
                      >
                        {formatCountdown(note.videoTimestampSeconds)}
                      </button>
                    ) : null}
                  </div>

                  {!isEditing ? (
                    <div className="flex items-center gap-0.5 opacity-0 transition group-hover:opacity-100 group-focus-within:opacity-100">
                      <button
                        type="button"
                        aria-label="Edit note"
                        onClick={() => {
                          setEditingId(note.id);
                          setEditDraft(note.content);
                        }}
                        className="rounded p-1 text-ink-faint hover:bg-surface-2 hover:text-ink"
                      >
                        <Pencil className="h-3 w-3" />
                      </button>
                      <button
                        type="button"
                        aria-label="Delete note"
                        onClick={() => void onDeleteNote(note.id)}
                        className="rounded p-1 text-ink-faint hover:bg-surface-2 hover:text-red-400"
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
                      className="w-full resize-none rounded-lg border border-line-strong bg-desk p-2 text-xs text-ink focus:border-accent focus:outline-none"
                    />
                    <div className="flex justify-end gap-1.5">
                      <button
                        type="button"
                        onClick={() => setEditingId(null)}
                        className="inline-flex items-center gap-1 rounded px-2 py-1 text-[11px] text-ink-muted hover:bg-surface-2"
                      >
                        <X className="h-3 w-3" />
                        Cancel
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleSaveEdit(note.id)}
                        className="inline-flex items-center gap-1 rounded bg-accent px-2 py-1 text-[11px] font-semibold text-accent-ink hover:bg-accent-hover"
                      >
                        <Check className="h-3 w-3" />
                        Save
                      </button>
                    </div>
                  </div>
                ) : (
                  <p className="whitespace-pre-wrap leading-relaxed text-ink">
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
