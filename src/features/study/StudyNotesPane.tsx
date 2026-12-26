import { useState, type FormEvent } from "react";
import { Check, Pencil, Trash2, X } from "lucide-react";
import { formatCountdown } from "../../lib/time";
import type { Note } from "../../types/models";

interface StudyNotesPaneProps {
  notes: Note[];
  anchorLabel: string;
  onAdd: (content: string) => Promise<void>;
  onUpdate: (id: string, content: string) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
  onJumpToPage?: (page: number, pdfId?: string | null) => void;
  onJumpToTimestamp?: (seconds: number) => void;
  pdfScope?: {
    activePdfId: string;
    pdfNamesById: Record<string, string>;
    totalPdfs: number;
  };
}

export function StudyNotesPane({
  notes,
  anchorLabel,
  onAdd,
  onUpdate,
  onDelete,
  onJumpToPage,
  onJumpToTimestamp,
  pdfScope,
}: StudyNotesPaneProps) {
  const [draft, setDraft] = useState("");
  const [saving, setSaving] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState("");
  const [showAllPdfs, setShowAllPdfs] = useState(false);

  const visibleNotes =
    pdfScope && pdfScope.totalPdfs > 1 && !showAllPdfs
      ? notes.filter(
          (n) => n.pdfId === pdfScope.activePdfId || n.pdfId === null
        )
      : notes;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const content = draft.trim();
    if (!content || saving) return;
    setSaving(true);
    await onAdd(content);
    setDraft("");
    setSaving(false);
  };

  const handleSaveEdit = async (id: string) => {
    const content = editDraft.trim();
    if (!content) return;
    await onUpdate(id, content);
    setEditingId(null);
    setEditDraft("");
  };

  return (
    <aside className="flex h-full w-[300px] shrink-0 flex-col border-l border-line bg-sidebar">
      <div className="flex items-center justify-between gap-2 border-b border-line px-4 py-3">
        <div className="flex items-center gap-2">
          <h2 className="text-[13px] font-semibold text-ink">Study notes</h2>
          <span className="text-[11.5px] tabular-nums text-ink-faint">
            {visibleNotes.length}
          </span>
        </div>

        {pdfScope && pdfScope.totalPdfs > 1 && (
          <div className="inline-flex rounded border border-line bg-canvas p-0.5 text-[11px]">
            <button
              type="button"
              onClick={() => setShowAllPdfs(false)}
              className={`rounded px-1.5 py-0.5 ${
                !showAllPdfs
                  ? "bg-surface-hover font-medium text-ink"
                  : "text-ink-muted hover:text-ink"
              }`}
            >
              This PDF
            </button>
            <button
              type="button"
              onClick={() => setShowAllPdfs(true)}
              className={`rounded px-1.5 py-0.5 ${
                showAllPdfs
                  ? "bg-surface-hover font-medium text-ink"
                  : "text-ink-muted hover:text-ink"
              }`}
            >
              All ({notes.length})
            </button>
          </div>
        )}
      </div>

      {/* Notion-style clean compose block */}
      <form
        onSubmit={(e) => void handleSubmit(e)}
        className="border-b border-line p-3"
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
          placeholder={`Write a note anchored to ${anchorLabel}...`}
          aria-label="New study note"
          className="w-full resize-none rounded-md border border-line bg-canvas px-2.5 py-2 text-[13px] leading-relaxed text-ink placeholder:text-ink-faint"
        />
        <div className="mt-2 flex items-center justify-between">
          <span className="text-[11px] text-ink-faint">
            {anchorLabel} · Ctrl+Enter
          </span>
          <button
            type="submit"
            disabled={!draft.trim() || saving}
            className="rounded-md bg-accent px-2.5 py-1 text-[12px] font-medium text-accent-ink hover:bg-accent-hover disabled:opacity-40"
          >
            Save note
          </button>
        </div>
      </form>

      {/* Saved notes list */}
      <div className="flex-1 overflow-y-auto px-3 py-3">
        {visibleNotes.length === 0 ? (
          <p className="px-1 py-4 text-[12.5px] text-ink-faint">
            Notes you jot down here automatically capture your current page or timestamp.
          </p>
        ) : (
          <ul className="space-y-2.5">
            {visibleNotes.map((note) => {
              const isEditing = editingId === note.id;
              const otherPdfName =
                pdfScope &&
                note.pdfId &&
                note.pdfId !== pdfScope.activePdfId &&
                pdfScope.pdfNamesById[note.pdfId]
                  ? pdfScope.pdfNamesById[note.pdfId]
                  : null;

              return (
                <li
                  key={note.id}
                  className="group rounded-md border border-line bg-canvas/60 px-3 py-2.5"
                >
                  <div className="mb-1 flex items-center justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-1.5">
                      {note.pageNumber != null && (
                        <button
                          type="button"
                          onClick={() =>
                            onJumpToPage?.(note.pageNumber!, note.pdfId)
                          }
                          className="shrink-0 rounded bg-surface px-1.5 py-0.5 font-mono text-[11px] text-accent hover:bg-accent-subtle"
                        >
                          p.{note.pageNumber}
                        </button>
                      )}
                      {otherPdfName && (
                        <span
                          className="truncate text-[11px] text-ink-faint"
                          title={otherPdfName}
                        >
                          {otherPdfName}
                        </span>
                      )}
                      {note.videoTimestampSeconds != null && (
                        <button
                          type="button"
                          onClick={() =>
                            onJumpToTimestamp?.(note.videoTimestampSeconds!)
                          }
                          className="shrink-0 rounded bg-surface px-1.5 py-0.5 font-mono text-[11px] text-accent hover:bg-accent-subtle"
                        >
                          {formatCountdown(note.videoTimestampSeconds)}
                        </button>
                      )}
                    </div>

                    {!isEditing && (
                      <div className="flex items-center gap-0.5 opacity-0 transition-opacity group-hover:opacity-100 focus-within:opacity-100">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingId(note.id);
                            setEditDraft(note.content);
                          }}
                          aria-label="Edit note"
                          className="rounded p-1 text-ink-faint hover:bg-surface-hover hover:text-ink"
                        >
                          <Pencil className="h-3 w-3" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void onDelete(note.id)}
                          aria-label="Delete note"
                          className="rounded p-1 text-ink-faint hover:bg-danger/15 hover:text-danger"
                        >
                          <Trash2 className="h-3 w-3" aria-hidden="true" />
                        </button>
                      </div>
                    )}
                  </div>

                  {isEditing ? (
                    <div className="space-y-1.5">
                      <textarea
                        rows={3}
                        value={editDraft}
                        onChange={(e) => setEditDraft(e.target.value)}
                        autoFocus
                        className="w-full resize-none rounded border border-accent bg-canvas px-2 py-1.5 text-[13px] text-ink"
                      />
                      <div className="flex justify-end gap-1">
                        <button
                          type="button"
                          onClick={() => setEditingId(null)}
                          aria-label="Cancel edit"
                          className="rounded p-1 text-ink-muted hover:bg-surface-hover"
                        >
                          <X className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleSaveEdit(note.id)}
                          aria-label="Save note edit"
                          className="rounded bg-accent p-1 text-accent-ink hover:bg-accent-hover"
                        >
                          <Check className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                  ) : (
                    <p className="whitespace-pre-wrap text-[13px] leading-relaxed text-ink">
                      {note.content}
                    </p>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </aside>
  );
}
