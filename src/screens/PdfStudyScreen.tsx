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
  Maximize2,
  Minimize2,
  Moon,
  NotebookPen,
  Pin,
  PinOff,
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
  onOpenParkingLot: () => void;
  onAddNote: (content: string, pageNumber: number) => Promise<void>;
  onUpdateNote: (id: string, content: string) => Promise<void>;
  onDeleteNote: (id: string) => Promise<void>;
  chromeAutoHidden: boolean;
  onToggleChromePin: () => void;
  isFullscreen: boolean;
  onToggleFullscreen: () => void;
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
  onOpenParkingLot,
  onAddNote,
  onUpdateNote,
  onDeleteNote,
  chromeAutoHidden,
  onToggleChromePin,
  isFullscreen,
  onToggleFullscreen,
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

  // Auto-hide drawer reveal states (top bar = TimerBar + PDF toolbar; right = NotesPanel)
  const [topHovered, setTopHovered] = useState(false);
  const [topFocused, setTopFocused] = useState(false);
  const [notesHovered, setNotesHovered] = useState(false);
  const [notesFocused, setNotesFocused] = useState(false);
  const topLeaveRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const notesLeaveRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const openTopDrawer = useCallback(() => {
    if (topLeaveRef.current) {
      clearTimeout(topLeaveRef.current);
      topLeaveRef.current = null;
    }
    setTopHovered(true);
  }, []);

  const scheduleCloseTopDrawer = useCallback(() => {
    if (topLeaveRef.current) clearTimeout(topLeaveRef.current);
    topLeaveRef.current = setTimeout(() => setTopHovered(false), 240);
  }, []);

  const openNotesDrawer = useCallback(() => {
    if (notesLeaveRef.current) {
      clearTimeout(notesLeaveRef.current);
      notesLeaveRef.current = null;
    }
    setNotesHovered(true);
  }, []);

  const scheduleCloseNotesDrawer = useCallback(() => {
    if (notesLeaveRef.current) clearTimeout(notesLeaveRef.current);
    notesLeaveRef.current = setTimeout(() => setNotesHovered(false), 260);
  }, []);

  useEffect(() => {
    return () => {
      if (topLeaveRef.current) clearTimeout(topLeaveRef.current);
      if (notesLeaveRef.current) clearTimeout(notesLeaveRef.current);
    };
  }, []);

  const topVisible =
    !chromeAutoHidden ||
    topHovered ||
    topFocused ||
    searchOpen ||
    Boolean(loadError) ||
    loading;

  const notesVisible = !chromeAutoHidden || notesHovered || notesFocused;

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

  const pdfToolbar = (
    <>
      <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-xs">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-ink-muted transition hover:bg-surface-2 hover:text-ink"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            Back
          </button>
          <span className="hidden max-w-44 truncate text-ink-faint sm:inline">
            {task.pdfPath ? extractFileName(task.pdfPath) : "No PDF"}
          </span>
          <button
            type="button"
            onClick={() => void handleLocatePdf()}
            title="Open a different PDF"
            className="inline-flex items-center gap-1 rounded-md border border-line-strong px-2 py-1 text-ink-muted transition hover:border-ink-faint hover:text-ink"
          >
            <FolderOpen className="h-3.5 w-3.5" aria-hidden="true" />
            Change PDF
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {pdfDoc ? (
            <>
              <button
                type="button"
                disabled={currentPage <= 1}
                onClick={() => goToPage(currentPage - 1)}
                aria-label="Previous page"
                className="rounded-md p-1 text-ink-muted hover:bg-surface-2 hover:text-ink disabled:opacity-30"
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
                  className="w-11 rounded border border-line-strong bg-desk px-1.5 py-0.5 text-center font-mono text-xs text-ink tabular-nums focus:border-accent focus:outline-none"
                />
                <span className="text-ink-faint">/ {numPages}</span>
              </form>
              <button
                type="button"
                disabled={currentPage >= numPages}
                onClick={() => goToPage(currentPage + 1)}
                aria-label="Next page"
                className="rounded-md p-1 text-ink-muted hover:bg-surface-2 hover:text-ink disabled:opacity-30"
              >
                <ChevronRight className="h-4 w-4" />
              </button>

              <span className="mx-1 h-4 w-px bg-line" />

              <button
                type="button"
                onClick={() =>
                  setScale((s) => Math.max(0.5, Number((s - 0.15).toFixed(2))))
                }
                aria-label="Zoom out"
                className="rounded-md p-1 text-ink-muted hover:bg-surface-2 hover:text-ink"
              >
                <ZoomOut className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => void handleFitWidth()}
                title="Fit width"
                className="rounded-md px-1.5 py-0.5 font-mono text-ink-muted hover:bg-surface-2 hover:text-ink tabular-nums"
              >
                {Math.round(scale * 100)}%
              </button>
              <button
                type="button"
                onClick={() =>
                  setScale((s) => Math.min(2.5, Number((s + 0.15).toFixed(2))))
                }
                aria-label="Zoom in"
                className="rounded-md p-1 text-ink-muted hover:bg-surface-2 hover:text-ink"
              >
                <ZoomIn className="h-4 w-4" />
              </button>

              <span className="mx-1 h-4 w-px bg-line" />

              <form
                onSubmit={(e) => void handleSaveGoal(e)}
                className="flex items-center gap-1"
                title="Set target page goal for this session"
              >
                <Target
                  className="h-3.5 w-3.5 text-accent"
                  aria-hidden="true"
                />
                <input
                  type="number"
                  min={1}
                  max={numPages || 9999}
                  placeholder="Goal p."
                  aria-label="Session target page goal"
                  value={goalInput}
                  onChange={(e) => setGoalInput(e.target.value)}
                  onBlur={(e) => void handleSaveGoal(e)}
                  className="w-16 rounded border border-line-strong bg-desk px-1.5 py-0.5 font-mono text-xs text-ink placeholder:text-ink-faint focus:border-accent focus:outline-none"
                />
              </form>
              {goalStatus ? (
                <span
                  className={`rounded px-2 py-0.5 font-mono text-[11px] ${
                    goalStatus === "Goal reached"
                      ? "bg-sage/20 text-sage"
                      : "bg-desk text-ink-muted"
                  }`}
                >
                  {goalStatus}
                </span>
              ) : null}

              <button
                type="button"
                onClick={() => setDarkReading((d) => !d)}
                title={
                  darkReading
                    ? "Switch to original light paper"
                    : "Switch to dark reading mode"
                }
                aria-label="Toggle dark reading mode"
                className={`rounded-md p-1.5 transition ${
                  darkReading
                    ? "bg-surface-2 text-accent"
                    : "text-ink-muted hover:bg-surface-2"
                }`}
              >
                {darkReading ? (
                  <Moon className="h-3.5 w-3.5" />
                ) : (
                  <Sun className="h-3.5 w-3.5" />
                )}
              </button>

              <button
                type="button"
                onClick={() => setSearchOpen((s) => !s)}
                title="Search text in PDF (Ctrl+F)"
                aria-label="Search text in PDF"
                className={`rounded-md p-1.5 transition ${
                  searchOpen
                    ? "bg-accent/15 text-accent"
                    : "text-ink-muted hover:bg-surface-2"
                }`}
              >
                <Search className="h-3.5 w-3.5" />
              </button>

              <span className="mx-1 h-4 w-px bg-line" />
            </>
          ) : null}

          {chromeAutoHidden ? (
            <button
              type="button"
              onClick={openNotesDrawer}
              title="Open notes panel"
              aria-label="Open notes panel"
              className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-ink-muted transition hover:bg-surface-2 hover:text-ink"
            >
              <NotebookPen className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Notes ({notes.length})</span>
            </button>
          ) : null}

          <button
            type="button"
            onClick={onToggleFullscreen}
            title={isFullscreen ? "Exit fullscreen (F11)" : "Fullscreen (F11)"}
            aria-label={isFullscreen ? "Exit fullscreen" : "Enter fullscreen"}
            className="rounded-md p-1.5 text-ink-muted transition hover:bg-surface-2 hover:text-ink"
          >
            {isFullscreen ? (
              <Minimize2 className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <Maximize2 className="h-3.5 w-3.5" aria-hidden="true" />
            )}
          </button>

          <button
            type="button"
            onClick={onToggleChromePin}
            title={
              chromeAutoHidden
                ? "Pin toolbars & panels (Ctrl+\\)"
                : "Auto-hide toolbars & panels (Ctrl+\\)"
            }
            aria-label={
              chromeAutoHidden
                ? "Pin toolbars and panels"
                : "Auto-hide toolbars and panels"
            }
            className="inline-flex items-center gap-1 rounded-md border border-line-strong px-2 py-1 text-ink-muted transition hover:border-ink-faint hover:text-ink"
          >
            {chromeAutoHidden ? (
              <>
                <Pin className="h-3 w-3" aria-hidden="true" />
                Pin UI
              </>
            ) : (
              <>
                <PinOff className="h-3 w-3" aria-hidden="true" />
                Focus view
              </>
            )}
          </button>
        </div>
      </div>

      {searchOpen && pdfDoc ? (
        <div className="border-t border-line bg-desk px-3 py-2">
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
              className="flex-1 rounded-lg border border-line-strong bg-surface px-3 py-1.5 text-xs text-ink placeholder:text-ink-faint focus:border-accent focus:outline-none"
            />
            <button
              type="submit"
              disabled={searching}
              className="rounded-lg bg-accent px-3 py-1.5 text-xs font-semibold text-accent-ink hover:bg-accent-hover disabled:opacity-50"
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
              className="rounded-md p-1 text-ink-muted hover:bg-surface-2"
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
                  className="max-w-full truncate rounded-md border border-line bg-surface px-2.5 py-1 text-left text-[11px] text-ink-muted hover:border-accent hover:text-ink"
                >
                  <span className="mr-1.5 font-mono font-semibold text-accent">
                    p.{hit.page}
                  </span>
                  {hit.snippet}
                </button>
              ))}
            </div>
          ) : searchQuery.trim() && !searching ? (
            <p className="mt-1.5 text-[11px] text-ink-faint">
              Press Find to search all {numPages} pages.
            </p>
          ) : null}
        </div>
      ) : null}
    </>
  );

  const pdfViewerBody = (
    <div
      ref={viewerRef}
      className="flex flex-1 items-start justify-center overflow-auto bg-rail p-6"
    >
      {loading ? (
        <div className="my-auto text-center text-xs text-ink-muted">
          Opening PDF…
        </div>
      ) : loadError?.kind === "password" ? (
        <form
          onSubmit={(e) => void handleUnlockPassword(e)}
          className="my-auto w-full max-w-sm space-y-4 rounded-lg border border-line bg-surface p-6 text-center"
        >
          <Lock className="mx-auto h-7 w-7 text-accent" />
          <div>
            <h2 className="text-sm font-semibold text-ink">
              Password-protected PDF
            </h2>
            <p className="mt-1 text-xs text-ink-muted">{loadError.message}</p>
          </div>
          <input
            type="password"
            autoFocus
            required
            value={passwordInput}
            onChange={(e) => setPasswordInput(e.target.value)}
            placeholder="Enter PDF password"
            className="w-full rounded-lg border border-line-strong bg-desk px-3 py-2 text-sm text-ink focus:border-accent focus:outline-none"
          />
          <button
            type="submit"
            className="w-full rounded-lg bg-accent px-4 py-2 text-xs font-semibold text-accent-ink hover:bg-accent-hover"
          >
            Unlock PDF
          </button>
        </form>
      ) : loadError ? (
        <div className="my-auto max-w-md space-y-4 rounded-lg border border-line bg-surface p-6 text-center">
          {loadError.kind === "missing" ? (
            <FileText className="mx-auto h-7 w-7 text-ink-muted" />
          ) : (
            <AlertTriangle className="mx-auto h-7 w-7 text-accent" />
          )}
          <div>
            <h2 className="text-sm font-semibold text-ink">
              {loadError.kind === "missing"
                ? "PDF file unavailable"
                : "Could not open PDF"}
            </h2>
            <p className="mt-1.5 text-xs leading-relaxed text-ink-muted">
              {loadError.message}
            </p>
          </div>
          <button
            type="button"
            onClick={() => void handleLocatePdf()}
            className="inline-flex items-center gap-2 rounded-lg bg-accent px-4 py-2 text-xs font-semibold text-accent-ink hover:bg-accent-hover"
          >
            <FolderOpen className="h-3.5 w-3.5" aria-hidden="true" />
            Locate PDF file
          </button>
        </div>
      ) : (
        <canvas
          ref={canvasRef}
          className="rounded shadow-2xl transition-[filter] duration-200"
          style={{
            filter: darkReading
              ? "invert(0.91) hue-rotate(180deg) brightness(0.95) contrast(0.95)"
              : "none",
          }}
        />
      )}
    </div>
  );

  const dismissFloatingDrawers = useCallback(() => {
    setTopHovered(false);
    setNotesHovered(false);
  }, []);

  return (
    <div
      onKeyDown={(e) => {
        if (e.key === "Escape" && chromeAutoHidden) {
          setTopHovered(false);
          setTopFocused(false);
          setNotesHovered(false);
          setNotesFocused(false);
          if (document.activeElement instanceof HTMLElement) {
            document.activeElement.blur();
          }
        }
      }}
      className={`relative flex h-full w-full flex-col overflow-hidden ${
        chromeAutoHidden ? "bg-rail" : "gap-3"
      }`}
    >
      {/* Top-edge reveal zone (only active when chrome is auto-hidden) */}
      {chromeAutoHidden ? (
        <div
          onMouseEnter={openTopDrawer}
          onMouseLeave={scheduleCloseTopDrawer}
          className="group absolute inset-x-0 top-0 z-20 flex h-3.5 items-start justify-center pt-1"
        >
          <button
            type="button"
            onClick={openTopDrawer}
            aria-label="Reveal timer and PDF toolbar"
            title="Hover top edge or press Ctrl+\ for timer & PDF controls"
            className="flex h-3 w-20 items-center justify-center rounded-full focus:outline-none focus-visible:ring-1 focus-visible:ring-accent"
          >
            <span className="h-0.5 w-10 rounded-full bg-line-strong/70 transition group-hover:w-16 group-hover:bg-accent/80" />
          </button>
        </div>
      ) : null}

      {/* Top chrome (TimerBar + PDF Toolbar): docked in normal flow OR floating top overlay */}
      <div
        onMouseEnter={chromeAutoHidden ? openTopDrawer : undefined}
        onMouseLeave={chromeAutoHidden ? scheduleCloseTopDrawer : undefined}
        onFocus={chromeAutoHidden ? () => setTopFocused(true) : undefined}
        onBlur={
          chromeAutoHidden
            ? (e) => {
                if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
                  setTopFocused(false);
                }
              }
            : undefined
        }
        className={
          chromeAutoHidden
            ? `focus-drawer absolute inset-x-4 top-2.5 z-30 space-y-2 ${
                topVisible
                  ? "translate-y-0 opacity-100"
                  : "-translate-y-[120%] opacity-0 pointer-events-none"
              }`
            : "shrink-0 space-y-2"
        }
      >
        <div className={chromeAutoHidden ? "shadow-2xl" : ""}>
          <TimerBar
            task={task}
            timer={timer}
            onStart={onStartTimer}
            onPause={onPauseTimer}
            onResume={onResumeTimer}
            onRequestStopEarly={onRequestStopEarly}
            onOpenSettings={onOpenSettings}
            onOpenParkingLot={onOpenParkingLot}
          />
        </div>
        <div
          className={`overflow-hidden rounded-lg border border-line bg-surface ${
            chromeAutoHidden ? "bg-surface/95 shadow-2xl backdrop-blur-md" : ""
          }`}
        >
          {pdfToolbar}
        </div>
      </div>

      {/* Main content row: stable React tree so <canvas>, scroll position, and draft notes NEVER reset */}
      <div
        className={`relative flex min-h-0 flex-1 ${
          chromeAutoHidden ? "" : "gap-3"
        }`}
      >
        <section
          onMouseDown={chromeAutoHidden ? dismissFloatingDrawers : undefined}
          className={`flex min-h-0 flex-1 flex-col overflow-hidden ${
            chromeAutoHidden ? "" : "rounded-lg border border-line bg-surface"
          }`}
        >
          {pdfViewerBody}
        </section>

        {/* Right-edge reveal zone (only active when chrome is auto-hidden) */}
        {chromeAutoHidden ? (
          <div
            onMouseEnter={openNotesDrawer}
            onMouseLeave={scheduleCloseNotesDrawer}
            className="group absolute inset-y-0 right-0 z-20 flex w-3.5 items-center justify-end pr-0.5"
          >
            <button
              type="button"
              onClick={openNotesDrawer}
              aria-label="Reveal study notes panel"
              title="Hover right edge for notes"
              className="flex h-20 w-3 items-center justify-center rounded-l-md focus:outline-none focus-visible:ring-1 focus-visible:ring-accent"
            >
              <span className="h-10 w-0.5 rounded-full bg-line-strong/70 transition group-hover:h-14 group-hover:bg-accent/80" />
            </button>
          </div>
        ) : null}

        {/* NotesPanel wrapper: docked side column OR floating right overlay */}
        <div
          onMouseEnter={chromeAutoHidden ? openNotesDrawer : undefined}
          onMouseLeave={chromeAutoHidden ? scheduleCloseNotesDrawer : undefined}
          onFocus={chromeAutoHidden ? () => setNotesFocused(true) : undefined}
          onBlur={
            chromeAutoHidden
              ? (e) => {
                  if (
                    !e.currentTarget.contains(e.relatedTarget as Node | null)
                  ) {
                    setNotesFocused(false);
                  }
                }
              : undefined
          }
          className={
            chromeAutoHidden
              ? `focus-drawer absolute top-2.5 right-2.5 bottom-2.5 z-30 w-80 max-w-[calc(100vw-2rem)] shadow-2xl ${
                  notesVisible
                    ? "translate-x-0 opacity-100"
                    : "translate-x-[110%] opacity-0 pointer-events-none"
                }`
              : "w-80 shrink-0"
          }
        >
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
    </div>
  );
}
