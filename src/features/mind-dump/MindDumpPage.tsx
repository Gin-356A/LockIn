import { useState, type FormEvent } from "react";
import { ArrowRight, Check, Pencil, Plus, RotateCcw, Trash2, X } from "lucide-react";
import { useWorkspace } from "../../store/WorkspaceContext";
import { PageShell } from "../../ui/PageShell";

export function MindDumpPage() {
  const {
    parkingLotItems,
    addParkingLotItem,
    updateParkingLotItem,
    setParkingLotReviewed,
    convertParkingLotToTask,
    deleteParkingLotItem,
    timer,
  } = useWorkspace();

  const [draft, setDraft] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState("");
  const [convertingId, setConvertingId] = useState<string | null>(null);
  const [convertStep, setConvertStep] = useState("");

  const activeItems = parkingLotItems.filter((i) => !i.reviewed);
  const handledItems = parkingLotItems.filter((i) => i.reviewed);
  const onBreak =
    timer.phase === "short_break" || timer.phase === "long_break";

  const handleAdd = async (e: FormEvent) => {
    e.preventDefault();
    const content = draft.trim();
    if (!content) return;
    const ok = await addParkingLotItem(content);
    if (ok) setDraft("");
  };

  const handleSaveEdit = async (id: string) => {
    const content = editDraft.trim();
    if (!content) return;
    await updateParkingLotItem(id, content);
    setEditingId(null);
    setEditDraft("");
  };

  const handleConvert = async (id: string) => {
    const step = convertStep.trim();
    if (!step) return;
    const ok = await convertParkingLotToTask(id, step);
    if (ok) {
      setConvertingId(null);
      setConvertStep("");
    }
  };

  return (
    <PageShell
      title="Mind Dump"
      subtitle="Capture stray thoughts mid-focus so they stop pulling at your attention."
    >
      {onBreak && activeItems.length > 0 && (
        <div className="mb-6 rounded-lg border border-line bg-surface px-4 py-3 text-[13px] text-ink">
          You're on a break — great time to triage the{" "}
          <strong>{activeItems.length}</strong> parked thought
          {activeItems.length === 1 ? "" : "s"} below.
        </div>
      )}

      {/* Quick capture bar */}
      <form onSubmit={(e) => void handleAdd(e)} className="mb-7 flex gap-2">
        <input
          type="text"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder="Drop a distracting thought here and hit Enter..."
          aria-label="Capture thought"
          className="flex-1 rounded-md border border-line bg-surface px-3.5 py-2 text-[14px] text-ink placeholder:text-ink-faint"
        />
        <button
          type="submit"
          disabled={!draft.trim()}
          className="inline-flex items-center gap-1.5 rounded-md bg-accent px-3.5 py-2 text-[13px] font-medium text-accent-ink hover:bg-accent-hover disabled:opacity-40"
        >
          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
          Park
        </button>
      </form>

      {/* Active unreviewed thoughts */}
      <section className="mb-8">
        <div className="mb-2 flex items-center justify-between">
          <h2 className="text-[13px] font-semibold text-ink">
            To review ({activeItems.length})
          </h2>
        </div>

        {activeItems.length === 0 ? (
          <div className="rounded-lg border border-dashed border-line px-5 py-8 text-center text-[13.5px] text-ink-faint">
            Your mind dump is clear. Press <kbd className="rounded border border-line px-1 font-mono text-[11px]">P</kbd> anytime to park a thought.
          </div>
        ) : (
          <ul className="divide-y divide-line border-y border-line">
            {activeItems.map((item) => {
              const isEditing = editingId === item.id;
              const isConverting = convertingId === item.id;

              return (
                <li key={item.id} className="py-3">
                  {isEditing ? (
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        void handleSaveEdit(item.id);
                      }}
                      className="flex items-center gap-2"
                    >
                      <input
                        type="text"
                        value={editDraft}
                        onChange={(e) => setEditDraft(e.target.value)}
                        autoFocus
                        className="flex-1 rounded border border-accent bg-canvas px-2.5 py-1 text-[13.5px] text-ink"
                      />
                      <button
                        type="submit"
                        aria-label="Save edit"
                        className="rounded bg-accent p-1.5 text-accent-ink hover:bg-accent-hover"
                      >
                        <Check className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingId(null)}
                        aria-label="Cancel edit"
                        className="rounded p-1.5 text-ink-muted hover:bg-surface-hover"
                      >
                        <X className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </form>
                  ) : (
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <span className="min-w-0 flex-1 text-[14px] text-ink">
                        {item.content}
                      </span>

                      <div className="flex shrink-0 items-center gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            setConvertingId(item.id);
                            setConvertStep(`Start "${item.content}"`);
                          }}
                          className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[12px] font-medium text-accent hover:bg-accent-subtle"
                        >
                          Make task
                          <ArrowRight className="h-3 w-3" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            void setParkingLotReviewed(item.id, true)
                          }
                          title="Mark handled"
                          aria-label={`Mark "${item.content}" handled`}
                          className="rounded p-1.5 text-ink-muted hover:bg-surface-hover hover:text-sage"
                        >
                          <Check className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingId(item.id);
                            setEditDraft(item.content);
                          }}
                          aria-label={`Edit "${item.content}"`}
                          className="rounded p-1.5 text-ink-faint hover:bg-surface-hover hover:text-ink"
                        >
                          <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void deleteParkingLotItem(item.id)}
                          aria-label={`Delete "${item.content}"`}
                          className="rounded p-1.5 text-ink-faint hover:bg-danger/15 hover:text-danger"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                  )}

                  {isConverting && (
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        void handleConvert(item.id);
                      }}
                      className="mt-2.5 flex flex-wrap items-center gap-2 rounded-md border border-line bg-surface p-2.5"
                    >
                      <input
                        type="text"
                        value={convertStep}
                        onChange={(e) => setConvertStep(e.target.value)}
                        placeholder="First tiny step for this task..."
                        autoFocus
                        className="min-w-[200px] flex-1 rounded border border-line bg-canvas px-2.5 py-1 text-[13px] text-ink"
                      />
                      <button
                        type="submit"
                        disabled={!convertStep.trim()}
                        className="rounded bg-accent px-3 py-1 text-[12px] font-medium text-accent-ink hover:bg-accent-hover disabled:opacity-40"
                      >
                        Create task
                      </button>
                      <button
                        type="button"
                        onClick={() => setConvertingId(null)}
                        className="rounded px-2 py-1 text-[12px] text-ink-muted hover:bg-surface-hover"
                      >
                        Cancel
                      </button>
                    </form>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {/* Handled items disclosure */}
      {handledItems.length > 0 && (
        <details className="border-t border-line pt-4">
          <summary className="cursor-pointer list-none text-[13px] font-medium text-ink-muted hover:text-ink">
            Handled ({handledItems.length})
          </summary>
          <ul className="mt-2.5 divide-y divide-line">
            {handledItems.map((item) => (
              <li
                key={item.id}
                className="flex items-center justify-between gap-3 py-2 text-[13px]"
              >
                <span className="truncate text-ink-faint line-through">
                  {item.content}
                </span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => void setParkingLotReviewed(item.id, false)}
                    aria-label="Restore thought"
                    className="rounded p-1 text-ink-faint hover:bg-surface-hover hover:text-ink"
                  >
                    <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => void deleteParkingLotItem(item.id)}
                    aria-label="Delete thought"
                    className="rounded p-1 text-ink-faint hover:bg-danger/15 hover:text-danger"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </details>
      )}
    </PageShell>
  );
}
