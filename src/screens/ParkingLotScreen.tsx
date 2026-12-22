import { useState, type FormEvent } from "react";
import {
  ArrowRight,
  Check,
  Pencil,
  Plus,
  Trash2,
  X,
} from "lucide-react";
import type { ParkingLotItem, TimerPhase } from "../types/models";

interface ParkingLotScreenProps {
  items: ParkingLotItem[];
  currentPhase: TimerPhase;
  onAdd: (content: string) => Promise<void>;
  onUpdate: (id: string, content: string) => Promise<void>;
  onToggleReviewed: (id: string, reviewed: boolean) => Promise<void>;
  onConvertToTask: (itemId: string, firstStep: string) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
}

export function ParkingLotScreen({
  items,
  currentPhase,
  onAdd,
  onUpdate,
  onToggleReviewed,
  onConvertToTask,
  onDelete,
}: ParkingLotScreenProps) {
  const [draft, setDraft] = useState("");
  const [saving, setSaving] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState("");
  const [convertingId, setConvertingId] = useState<string | null>(null);
  const [firstStepDraft, setFirstStepDraft] = useState("");
  const [error, setError] = useState<string | null>(null);

  const openItems = items.filter((i) => !i.reviewed);
  const reviewedItems = items.filter((i) => i.reviewed);
  const isBreak = currentPhase === "short_break" || currentPhase === "long_break";

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const trimmed = draft.trim();
    if (!trimmed) return;
    setSaving(true);
    setError(null);
    try {
      await onAdd(trimmed);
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
      await onUpdate(id, trimmed);
      setEditingId(null);
      setEditDraft("");
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  };

  const handleConvert = async (e: FormEvent, itemId: string) => {
    e.preventDefault();
    const step = firstStepDraft.trim();
    if (!step) {
      setError("Add a small first step to move this into your task list.");
      return;
    }
    try {
      await onConvertToTask(itemId, step);
      setConvertingId(null);
      setFirstStepDraft("");
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  };

  return (
    <div className="mx-auto max-w-2xl space-y-8">
      <header className="border-b border-line pb-5">
        <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-ink-faint">
          Scratchpad &amp; Parking Lot
        </p>
        <h1
          className="mt-1.5 text-3xl font-normal tracking-[-0.02em] text-ink"
          style={{ fontFamily: "var(--font-serif-display)" }}
        >
          Mind Dump
        </h1>
        <p className="mt-1.5 text-xs leading-relaxed text-ink-muted">
          Write down random thoughts that pop up while studying — calls to make,
          bills to check, errands — so your brain lets go of them. Press{" "}
          <kbd className="rounded border border-line bg-surface px-1.5 py-0.5 font-mono text-[10px] text-ink">
            Ctrl+Shift+P
          </kbd>{" "}
          anytime during a session.
        </p>
      </header>

      {isBreak && openItems.length > 0 ? (
        <div className="rounded-lg border border-sage/35 bg-sage/10 px-4 py-2.5 text-xs text-ink">
          You&apos;re on a break — good time to review the{" "}
          <span className="font-mono text-sage">{openItems.length}</span>{" "}
          thought{openItems.length === 1 ? "" : "s"} you parked earlier.
        </div>
      ) : null}

      {/* Quick capture form (single clear primary button) */}
      <form onSubmit={handleSubmit} className="flex gap-2">
        <input
          type="text"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder="Call him back, check if electricity bill was paid, buy notebooks…"
          className="min-w-0 flex-1 rounded-lg border border-line-strong bg-surface px-3.5 py-2.5 text-sm text-ink placeholder:text-ink-faint focus:border-accent focus:outline-none"
        />
        <button
          type="submit"
          disabled={saving || draft.trim().length === 0}
          className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-accent px-4 py-2.5 text-xs font-semibold text-accent-ink transition hover:bg-accent-hover active:translate-y-px disabled:opacity-40"
        >
          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
          Park note
        </button>
      </form>

      {error ? (
        <p role="alert" className="text-xs text-red-400">
          {error}
        </p>
      ) : null}

      {/* Unreviewed thoughts */}
      <section aria-labelledby="parked-open-heading">
        <div className="mb-3 flex items-baseline justify-between">
          <h2
            id="parked-open-heading"
            className="text-xs font-semibold uppercase tracking-[0.12em] text-ink-muted"
          >
            To review
          </h2>
          <span className="font-mono text-[11px] text-ink-faint tabular-nums">
            {openItems.length}
          </span>
        </div>

        {openItems.length === 0 ? (
          <p className="border-y border-line py-8 text-center text-xs text-ink-faint">
            Clear head. Anything you park mid-session will wait neatly here.
          </p>
        ) : (
          <div className="divide-y divide-line border-y border-line">
            {openItems.map((item) => {
              const isEditing = editingId === item.id;
              const isConverting = convertingId === item.id;

              return (
                <div key={item.id} className="group py-3.5">
                  <div className="flex items-start gap-3">
                    <button
                      type="button"
                      onClick={() => void onToggleReviewed(item.id, true)}
                      aria-label={`Mark "${item.content}" as handled`}
                      className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded border border-line-strong transition hover:border-sage"
                    />

                    <div className="min-w-0 flex-1">
                      {isEditing ? (
                        <div className="flex gap-2">
                          <input
                            type="text"
                            autoFocus
                            value={editDraft}
                            onChange={(e) => setEditDraft(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === "Enter") {
                                e.preventDefault();
                                void handleSaveEdit(item.id);
                              }
                            }}
                            className="flex-1 rounded border border-line-strong bg-desk px-2.5 py-1 text-xs text-ink focus:border-accent focus:outline-none"
                          />
                          <button
                            type="button"
                            onClick={() => void handleSaveEdit(item.id)}
                            className="rounded bg-accent px-2.5 py-1 text-[11px] font-semibold text-accent-ink"
                          >
                            Save
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingId(null)}
                            className="rounded p-1 text-ink-muted hover:bg-surface-2"
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      ) : (
                        <>
                          <p className="text-sm text-ink">{item.content}</p>
                          <p className="mt-0.5 font-mono text-[10px] text-ink-faint">
                            {new Date(item.createdAt).toLocaleString(undefined, {
                              month: "short",
                              day: "numeric",
                              hour: "2-digit",
                              minute: "2-digit",
                            })}
                          </p>
                        </>
                      )}

                      {isConverting ? (
                        <form
                          onSubmit={(e) => void handleConvert(e, item.id)}
                          className="mt-2.5 flex flex-wrap items-center gap-2 rounded-lg border border-line bg-surface p-2.5"
                        >
                          <input
                            type="text"
                            autoFocus
                            value={firstStepDraft}
                            onChange={(e) => setFirstStepDraft(e.target.value)}
                            placeholder="Small first step for this task…"
                            className="min-w-0 flex-1 rounded border border-line-strong bg-desk px-2.5 py-1 text-xs text-ink placeholder:text-ink-faint focus:border-accent focus:outline-none"
                          />
                          <button
                            type="submit"
                            className="rounded bg-accent px-2.5 py-1 text-[11px] font-semibold text-accent-ink"
                          >
                            Add to tasks
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setConvertingId(null);
                              setFirstStepDraft("");
                            }}
                            className="text-[11px] text-ink-muted hover:text-ink"
                          >
                            Cancel
                          </button>
                        </form>
                      ) : null}
                    </div>

                    {!isEditing ? (
                      <div className="flex shrink-0 items-center gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            setConvertingId(item.id);
                            setFirstStepDraft("");
                          }}
                          className="inline-flex items-center gap-1 rounded px-2 py-1 text-[11px] text-ink-muted transition hover:bg-surface-2 hover:text-accent"
                        >
                          Make task
                          <ArrowRight className="h-3 w-3" />
                        </button>
                        <div className="flex items-center opacity-30 transition group-hover:opacity-100">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingId(item.id);
                              setEditDraft(item.content);
                            }}
                            aria-label="Edit thought"
                            className="rounded p-1 text-ink-muted hover:bg-surface-2 hover:text-ink"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => void onDelete(item.id)}
                            aria-label="Delete thought"
                            className="rounded p-1 text-ink-muted hover:bg-surface-2 hover:text-red-400"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    ) : null}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Handled / reviewed archive */}
      {reviewedItems.length > 0 ? (
        <details>
          <summary className="cursor-pointer select-none font-mono text-[11px] uppercase tracking-wider text-ink-faint hover:text-ink-muted">
            Handled ({reviewedItems.length})
          </summary>
          <div className="mt-2 divide-y divide-line/60">
            {reviewedItems.map((item) => (
              <div
                key={item.id}
                className="group flex items-center gap-3 py-2.5 text-xs"
              >
                <button
                  type="button"
                  onClick={() => void onToggleReviewed(item.id, false)}
                  aria-label={`Move "${item.content}" back to review`}
                  className="flex h-4 w-4 shrink-0 items-center justify-center rounded border border-sage/60 bg-sage/20 text-sage"
                >
                  <Check className="h-3 w-3 stroke-[3]" />
                </button>
                <span className="flex-1 text-ink-faint line-through">
                  {item.content}
                </span>
                {item.convertedTaskId ? (
                  <span className="font-mono text-[10px] text-ink-faint">
                    → task
                  </span>
                ) : null}
                <button
                  type="button"
                  onClick={() => void onDelete(item.id)}
                  aria-label="Delete thought"
                  className="rounded p-1 text-ink-faint opacity-0 transition group-hover:opacity-100 hover:text-red-400"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
        </details>
      ) : null}
    </div>
  );
}
