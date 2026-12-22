import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import * as pdfjsLib from "pdfjs-dist/legacy/build/pdf.mjs";
import {
  AlertTriangle,
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  FileText,
  FolderOpen,
  Lock,
  Moon,
  Search,
  Sun,
  Target,
  X,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { NotesPanel } from "../components/NotesPanel";
import { TimerBar } from "../components/TimerBar";
import { api } from "../lib/tauri";
import { extractFileName } from "../lib/youtube";
import type { Note, Task, TimerSnapshot } from "../types/models";

pdfjsLib.GlobalWorkerOptions.workerSrc = new URL(
  "pdfjs-dist/legacy/build/pdf.worker.min.mjs",
  import.meta.url
).toString();

interface SearchHit {
  page: number;
  snippet: string;
}

interface PdfStudyScreenProps {
  task: Task;
  timer: TimerSnapshot;
  notes: Note[];
  onBack: () => void;
  onTaskUpdated: (task: Task) => void;
  onStartTimer: () => void;
  onPauseTimer: () => void;
  onResumeTimer: () => void;
  onRequestStopEarly: () => void;
  onOpenSettings: () => void;
  onAddNote: (content: string, pageNumber: number) => Promise<void>;
  onUpdateNote: (id: string, content: string) => Promise<void>;
  onDeleteNote: (id: string) => Promise<void>;
}

type PdfLoadError =
  | { kind: "missing"; message: string }
  | { kind: "password"; message: string; incorrect: boolean }
  | { kind: "other"; message: string };

export function PdfStudyScreen({
  task,
  timer,
  notes,
  onBack,
  onTaskUpdated,
  onStartTimer,
  onPauseTimer,
  onResumeTimer,
  onRequestStopEarly,
  onOpenSettings,
  onAddNote,
  onUpdateNote,
  onDeleteNote,
}: PdfStudyScreenProps) {
  const [pdfDoc, setPdfDoc] = useState<pdfjsLib.PDFDocumentProxy | null>(null);
  const [numPages, setNumPages] = useState(0);
  const [currentPage, setCurrentPage] = useState(Math.max(1, task.pdfLastPage || 1));
  const [pageInput, setPageInput] = useState(String(Math.max(1, task.pdfLastPage || 1)));
  const [scale, setScale] = useState(1.25);
  const [darkReading, setDarkReading] = useState(true);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState<PdfLoadError | null>(null);

  const [passwordInput, setPasswordInput] = useState("");
  const [goalInput, setGoalInput] = useState(
    task.pdfPageGoal ? String(task.pdfPageGoal) : ""
  );
  const [savedGoal, setSavedGoal] = useState<number | null>(task.pdfPageGoal);

  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [searching, setSearching] = useState(false);
  const [searchHits, setSearchHits] = useState<SearchHit[]>([]);

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const viewerRef = useRef<HTMLDivElement>(null);
  const renderTaskRef = useRef<pdfjsLib.RenderTask | null>(null);
  const rawBytesRef = useRef<Uint8Array | null>(null);

  const loadPdfFromBytes = useCallback(
    async (bytes: Uint8Array, password?: string) => {
      setLoading(true);
      setLoadError(null);
      try {
        // Clone buffer because PDF.js transfers ownership to its worker
        const copy = bytes.slice();
        const loadingTask = pdfjsLib.getDocument({
          data: copy,
          password,
        });
        const doc = await loadingTask.promise;
        setPdfDoc((prev) => {
          if (prev) void prev.destroy();
          return doc;
        });
        setNumPages(doc.numPages);
        const startPage = Math.min(
          Math.max(1, task.pdfLastPage || 1),
          doc.numPages
        );
        setCurrentPage(startPage);
        setPageInput(String(startPage));
        setPasswordInput("");
      } catch (err: unknown) {
        const e = err as { name?: string; code?: number; message?: string };
        if (e?.name === "PasswordException") {
          const incorrect = e.code === 2;
          setLoadError({
            kind: "password",
            incorrect,
            message: incorrect
              ? "That password didn't unlock the PDF. Please try again."
              : "This PDF is password-protected. Enter its password to read it.",
          });
        } else {
          setLoadError({
            kind: "other",
            message: e?.message || "Could not render this PDF document.",
          });
        }
      } finally {
        setLoading(false);
      }
    },
    [task.pdfLastPage]
  );

  // Load file bytes from Rust when task.pdfPath changes
  useEffect(() => {
    let cancelled = false;
    setGoalInput(task.pdfPageGoal ? String(task.pdfPageGoal) : "");
    setSavedGoal(task.pdfPageGoal);

    if (!task.pdfPath) {
      setPdfDoc(null);
      setNumPages(0);
      setLoadError({
        kind: "missing",
        message: "No PDF is attached to this task yet.",
      });
      return;
    }

    setLoading(true);
    setLoadError(null);
    void api
      .readPdfFile(task.pdfPath)
      .then((buffer) => {
        if (cancelled) return;
        const bytes = new Uint8Array(buffer);
        rawBytesRef.current = bytes;
        return loadPdfFromBytes(bytes);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        const raw = err instanceof Error ? err.message : String(err);
        if (raw.startsWith("MISSING:")) {
          setLoadError({ kind: "missing", message: raw.slice("MISSING:".length) });
        } else if (raw.startsWith("PERMISSION:")) {
          setLoadError({ kind: "other", message: raw.slice("PERMISSION:".length) });
        } else if (raw.startsWith("INVALID_PDF:")) {
          setLoadError({ kind: "other", message: raw.slice("INVALID_PDF:".length) });
        } else {
          setLoadError({ kind: "other", message: raw });
        }
        setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [task.pdfPath, task.pdfPageGoal, loadPdfFromBytes]);

  // Clean up PDF.js worker resources on unmount
  useEffect(() => {
    return () => {
      if (renderTaskRef.current) {
        renderTaskRef.current.cancel();
      }
      setPdfDoc((prev) => {
        if (prev) void prev.destroy();
        return null;
      });
    };
  }, []);

  // Render active page to canvas
  useEffect(() => {
    if (!pdfDoc || !canvasRef.current) return;
    let cancelled = false;

    const render = async () => {
      try {
        if (renderTaskRef.current) {
          renderTaskRef.current.cancel();
          renderTaskRef.current = null;
        }
        const page = await pdfDoc.getPage(currentPage);
        if (cancelled) return;

        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const viewport = page.getViewport({ scale });
        const canvas = canvasRef.current;
        if (!canvas) return;
        const ctx = canvas.getContext("2d");
        if (!ctx) return;

        canvas.width = Math.floor(viewport.width * dpr);
        canvas.height = Math.floor(viewport.height * dpr);
        canvas.style.width = `${Math.floor(viewport.width)}px`;
        canvas.style.height = `${Math.floor(viewport.height)}px`;

        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        const taskRender = page.render({ canvasContext: ctx, viewport });
        renderTaskRef.current = taskRender;
        await taskRender.promise;
      } catch (err: unknown) {
        const name = (err as { name?: string })?.name;
        if (name !== "RenderingCancelledException") {
          console.error("PDF page render failed:", err);
        }
      }
    };

    void render();
    return () => {
      cancelled = true;
    };
  }, [pdfDoc, currentPage, scale]);

  // Persist last page to SQLite (debounced)
  useEffect(() => {
    if (!pdfDoc || numPages === 0) return;
    const handle = setTimeout(() => {
      void api
        .updatePdfProgress(task.id, currentPage, savedGoal)
        .then(onTaskUpdated)
        .catch(() => {});
    }, 350);
    return () => clearTimeout(handle);
  }, [pdfDoc, numPages, currentPage, savedGoal, task.id, onTaskUpdated]);

  const goToPage = useCallback(
    (target: number) => {
      if (numPages <= 0) return;
      const clamped = Math.min(Math.max(1, target), numPages);
      setCurrentPage(clamped);
      setPageInput(String(clamped));
      viewerRef.current?.scrollTo({ top: 0, behavior: "smooth" });
    },
    [numPages]
  );

  // Keyboard navigation (Left/Right page turn, Ctrl+F search)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      const inInput =
        el &&
        (el.tagName === "INPUT" ||
          el.tagName === "TEXTAREA" ||
          el.isContentEditable);

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "f") {
        e.preventDefault();
        setSearchOpen(true);
        return;
      }
      if (inInput) return;

      if (e.key === "ArrowLeft" || e.key === "PageUp") {
        e.preventDefault();
        goToPage(currentPage - 1);
      } else if (e.key === "ArrowRight" || e.key === "PageDown") {
        e.preventDefault();
        goToPage(currentPage + 1);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [currentPage, goToPage]);

  const handleLocatePdf = async () => {
    const picked = await api.pickPdfFile();
    if (!picked) return;
    const updated = await api.attachPdfToTask(task.id, picked);
    onTaskUpdated(updated);
  };

  const handleUnlockPassword = async (e: FormEvent) => {
    e.preventDefault();
    if (!rawBytesRef.current || !passwordInput) return;
    await loadPdfFromBytes(rawBytesRef.current, passwordInput);
  };

  const handleSaveGoal = async (e: FormEvent) => {
    e.preventDefault();
    const parsed = goalInput.trim() === "" ? null : Number(goalInput);
    if (parsed !== null && (Number.isNaN(parsed) || parsed < 1)) return;
    const clampedGoal =
      parsed !== null && numPages > 0 ? Math.min(parsed, numPages) : parsed;
    setSavedGoal(clampedGoal);
    setGoalInput(clampedGoal ? String(clampedGoal) : "");
    const updated = await api.updatePdfProgress(
      task.id,
      currentPage,
      clampedGoal
    );
    onTaskUpdated(updated);
  };

  const handleSearch = async (e: FormEvent) => {
    e.preventDefault();
    const q = searchQuery.trim().toLowerCase();
    if (!pdfDoc || !q) {
      setSearchHits([]);
      return;
    }
    setSearching(true);
    const hits: SearchHit[] = [];
    try {
      for (let p = 1; p <= pdfDoc.numPages; p++) {
        const page = await pdfDoc.getPage(p);
        const textContent = await page.getTextContent();
        const combined = textContent.items
          .map((item) => ("str" in item ? item.str : ""))
          .join(" ");
        const idx = combined.toLowerCase().indexOf(q);
        if (idx !== -1) {
          const start = Math.max(0, idx - 35);
          const end = Math.min(combined.length, idx + q.length + 55);
          hits.push({
            page: p,
            snippet: combined.slice(start, end).trim(),
          });
          if (hits.length >= 40) break;
        }
      }
      setSearchHits(hits);
    } finally {
      setSearching(false);
    }
  };

  const handleFitWidth = async () => {
    if (!pdfDoc || !viewerRef.current) return;
    const page = await pdfDoc.getPage(currentPage);
    const baseViewport = page.getViewport({ scale: 1 });
    const containerWidth = viewerRef.current.clientWidth - 48;
    if (containerWidth > 100 && baseViewport.width > 0) {
      setScale(Math.max(0.5, Math.min(2.5, containerWidth / baseViewport.width)));
    }
  };

  const goalStatus =
    savedGoal && numPages > 0
      ? currentPage >= savedGoal
        ? "Goal reached"
        : `${savedGoal - currentPage}p left to p. ${savedGoal}`
      : null;

  return (
    <div className="flex h-[calc(100vh-7.2rem)] flex-col gap-3">
      {/* Top Timer Bar */}
      <TimerBar
        task={task}
        timer={timer}
        onStart={onStartTimer}
        onPause={onPauseTimer}
        onResume={onResumeTimer}
        onRequestStopEarly={onRequestStopEarly}
        onOpenSettings={onOpenSettings}
      />

      {/* Reader + Notes split layout */}
      <div className="grid min-h-0 flex-1 grid-cols-1 gap-3 lg:grid-cols-[1fr_20rem]">
        {/* Left: PDF workspace */}
        <section className="flex min-h-0 flex-col overflow-hidden rounded-2xl border border-zinc-800 bg-zinc-900/60">
          {/* PDF Toolbar */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-800 px-3 py-2 text-xs">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onBack}
                className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-zinc-400 transition hover:bg-zinc-800 hover:text-zinc-100"
              >
                <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                Back
              </button>
              <span className="hidden max-w-44 truncate text-zinc-400 sm:inline">
                {task.pdfPath ? extractFileName(task.pdfPath) : "No PDF"}
              </span>
              <button
                type="button"
                onClick={() => void handleLocatePdf()}
                title="Open a different PDF"
                className="inline-flex items-center gap-1 rounded-lg border border-zinc-800 px-2 py-1 text-zinc-300 transition hover:border-zinc-700 hover:bg-zinc-800"
              >
                <FolderOpen className="h-3.5 w-3.5" aria-hidden="true" />
                Change PDF
              </button>
            </div>

            {pdfDoc ? (
              <div className="flex flex-wrap items-center gap-1.5">
                {/* Page controls */}
                <button
                  type="button"
                  disabled={currentPage <= 1}
                  onClick={() => goToPage(currentPage - 1)}
                  aria-label="Previous page"
                  className="rounded-lg p-1 text-zinc-300 hover:bg-zinc-800 disabled:opacity-30"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    const n = Number(pageInput);
                    if (!Number.isNaN(n)) goToPage(n);
                  }}
                  className="flex items-center gap-1"
                >
                  <input
                    type="text"
                    inputMode="numeric"
                    aria-label="Jump to page"
                    value={pageInput}
                    onChange={(e) => setPageInput(e.target.value)}
                    onBlur={() => {
                      const n = Number(pageInput);
                      if (!Number.isNaN(n)) goToPage(n);
                      else setPageInput(String(currentPage));
                    }}
                    className="w-11 rounded-md border border-zinc-700 bg-zinc-950 px-1.5 py-0.5 text-center font-mono text-xs text-zinc-100 tabular-nums focus:border-emerald-500 focus:outline-none"
                  />
                  <span className="text-zinc-500">/ {numPages}</span>
                </form>
                <button
                  type="button"
                  disabled={currentPage >= numPages}
                  onClick={() => goToPage(currentPage + 1)}
                  aria-label="Next page"
                  className="rounded-lg p-1 text-zinc-300 hover:bg-zinc-800 disabled:opacity-30"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>

                <span className="mx-1 h-4 w-px bg-zinc-800" />

                {/* Zoom controls */}
                <button
                  type="button"
                  onClick={() => setScale((s) => Math.max(0.5, Number((s - 0.15).toFixed(2))))}
                  aria-label="Zoom out"
                  className="rounded-lg p-1 text-zinc-300 hover:bg-zinc-800"
                >
                  <ZoomOut className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => void handleFitWidth()}
                  title="Fit width"
                  className="rounded-lg px-1.5 py-0.5 font-mono text-zinc-300 hover:bg-zinc-800 tabular-nums"
                >
                  {Math.round(scale * 100)}%
                </button>
                <button
                  type="button"
                  onClick={() => setScale((s) => Math.min(2.5, Number((s + 0.15).toFixed(2))))}
                  aria-label="Zoom in"
                  className="rounded-lg p-1 text-zinc-300 hover:bg-zinc-800"
                >
                  <ZoomIn className="h-4 w-4" />
                </button>

                <span className="mx-1 h-4 w-px bg-zinc-800" />

                {/* Page goal */}
                <form
                  onSubmit={(e) => void handleSaveGoal(e)}
                  className="flex items-center gap-1"
                  title="Set target page goal for this session"
                >
                  <Target className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
                  <input
                    type="number"
                    min={1}
                    max={numPages || 9999}
                    placeholder="Goal p."
                    aria-label="Session target page goal"
                    value={goalInput}
                    onChange={(e) => setGoalInput(e.target.value)}
                    onBlur={(e) => void handleSaveGoal(e)}
                    className="w-16 rounded-md border border-zinc-700 bg-zinc-950 px-1.5 py-0.5 font-mono text-xs text-zinc-100 placeholder:text-zinc-500 focus:border-emerald-500 focus:outline-none"
                  />
                </form>
                {goalStatus ? (
                  <span
                    className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${
                      goalStatus === "Goal reached"
                        ? "bg-emerald-500/20 text-emerald-300"
                        : "bg-zinc-800 text-zinc-300"
                    }`}
                  >
                    {goalStatus}
                  </span>
                ) : null}

                {/* Dark reading mode toggle */}
                <button
                  type="button"
                  onClick={() => setDarkReading((d) => !d)}
                  title={
                    darkReading
                      ? "Switch to original light paper"
                      : "Switch to dark reading mode"
                  }
                  aria-label="Toggle dark reading mode"
                  className={`rounded-lg p-1.5 transition ${
                    darkReading
                      ? "bg-zinc-800 text-emerald-300"
                      : "text-zinc-400 hover:bg-zinc-800"
                  }`}
                >
                  {darkReading ? (
                    <Moon className="h-3.5 w-3.5" />
                  ) : (
                    <Sun className="h-3.5 w-3.5" />
                  )}
                </button>

                {/* Text search toggle */}
                <button
                  type="button"
                  onClick={() => setSearchOpen((s) => !s)}
                  title="Search text in PDF (Ctrl+F)"
                  aria-label="Search text in PDF"
                  className={`rounded-lg p-1.5 transition ${
                    searchOpen
                      ? "bg-emerald-500/20 text-emerald-300"
                      : "text-zinc-400 hover:bg-zinc-800"
                  }`}
                >
                  <Search className="h-3.5 w-3.5" />
                </button>
              </div>
            ) : null}
          </div>

          {/* Search bar */}
          {searchOpen && pdfDoc ? (
            <div className="border-b border-zinc-800 bg-zinc-950/80 px-3 py-2">
              <form
                onSubmit={(e) => void handleSearch(e)}
                className="flex items-center gap-2"
              >
                <input
                  type="search"
                  autoFocus
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search text across pages…"
                  className="flex-1 rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-xs text-zinc-100 placeholder:text-zinc-500 focus:border-emerald-500 focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={searching}
                  className="rounded-lg bg-emerald-500 px-3 py-1.5 text-xs font-semibold text-zinc-950 hover:bg-emerald-400 disabled:opacity-50"
                >
                  {searching ? "Searching…" : "Find"}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSearchOpen(false);
                    setSearchHits([]);
                  }}
                  aria-label="Close search"
                  className="rounded-lg p-1 text-zinc-400 hover:bg-zinc-800"
                >
                  <X className="h-4 w-4" />
                </button>
              </form>

              {searchHits.length > 0 ? (
                <div className="mt-2 flex max-h-28 flex-wrap gap-1.5 overflow-y-auto">
                  {searchHits.map((hit, idx) => (
                    <button
                      key={`${hit.page}-${idx}`}
                      type="button"
                      onClick={() => goToPage(hit.page)}
                      className="max-w-full truncate rounded-lg border border-zinc-800 bg-zinc-900 px-2.5 py-1 text-left text-[11px] text-zinc-300 hover:border-emerald-500/50 hover:text-emerald-200"
                    >
                      <span className="mr-1.5 font-mono font-semibold text-emerald-400">
                        p. {hit.page}
                      </span>
                      {hit.snippet}
                    </button>
                  ))}
                </div>
              ) : searchQuery.trim() && !searching ? (
                <p className="mt-1.5 text-[11px] text-zinc-500">
                  Press Find to search all {numPages} pages.
                </p>
              ) : null}
            </div>
          ) : null}

          {/* Canvas / Error states */}
          <div
            ref={viewerRef}
            className="flex flex-1 items-start justify-center overflow-auto bg-zinc-950/90 p-6"
          >
            {loading ? (
              <div className="my-auto text-center text-sm text-zinc-400">
                Opening PDF…
              </div>
            ) : loadError?.kind === "password" ? (
              <form
                onSubmit={(e) => void handleUnlockPassword(e)}
                className="my-auto w-full max-w-sm space-y-4 rounded-2xl border border-zinc-800 bg-zinc-900 p-6 text-center"
              >
                <Lock className="mx-auto h-8 w-8 text-amber-400" />
                <div>
                  <h2 className="text-base font-semibold text-zinc-100">
                    Password-protected PDF
                  </h2>
                  <p className="mt-1 text-xs text-zinc-400">
                    {loadError.message}
                  </p>
                </div>
                <input
                  type="password"
                  autoFocus
                  required
                  value={passwordInput}
                  onChange={(e) => setPasswordInput(e.target.value)}
                  placeholder="Enter PDF password"
                  className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3.5 py-2 text-sm text-zinc-100 focus:border-emerald-500 focus:outline-none"
                />
                <button
                  type="submit"
                  className="w-full rounded-xl bg-emerald-500 px-4 py-2 text-sm font-semibold text-zinc-950 hover:bg-emerald-400"
                >
                  Unlock PDF
                </button>
              </form>
            ) : loadError ? (
              <div className="my-auto max-w-md space-y-4 rounded-2xl border border-zinc-800 bg-zinc-900 p-6 text-center">
                {loadError.kind === "missing" ? (
                  <FileText className="mx-auto h-8 w-8 text-zinc-400" />
                ) : (
                  <AlertTriangle className="mx-auto h-8 w-8 text-amber-400" />
                )}
                <div>
                  <h2 className="text-base font-semibold text-zinc-100">
                    {loadError.kind === "missing"
                      ? "PDF file unavailable"
                      : "Could not open PDF"}
                  </h2>
                  <p className="mt-1.5 text-xs leading-relaxed text-zinc-400">
                    {loadError.message}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void handleLocatePdf()}
                  className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-4 py-2 text-sm font-semibold text-zinc-950 hover:bg-emerald-400"
                >
                  <FolderOpen className="h-4 w-4" aria-hidden="true" />
                  Locate PDF file
                </button>
              </div>
            ) : (
              <canvas
                ref={canvasRef}
                className="rounded-lg shadow-2xl transition-[filter] duration-200"
                style={{
                  filter: darkReading
                    ? "invert(0.9) hue-rotate(180deg) brightness(0.95) contrast(0.92)"
                    : "none",
                }}
              />
            )}
          </div>
        </section>

        {/* Right: Notes panel linked to page numbers */}
        <NotesPanel
          notes={notes}
          sourceType="pdf"
          currentPage={currentPage}
          onAddNote={(content) => onAddNote(content, currentPage)}
          onUpdateNote={onUpdateNote}
          onDeleteNote={onDeleteNote}
          onJumpToPage={goToPage}
        />
      </div>
    </div>
  );
}
