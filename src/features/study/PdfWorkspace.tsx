import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
} from "react";
import * as pdfjsLib from "pdfjs-dist/legacy/build/pdf.mjs";
import {
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  FileText,
  FolderOpen,
  Lock,
  Moon,
  Plus,
  Search,
  Sun,
  Target,
  X,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { extractFileName } from "../../lib/youtube";
import { useWorkspace } from "../../store/WorkspaceContext";
import { EdgeDrawer } from "../../ui/EdgeDrawer";
import { StudyNotesPane } from "./StudyNotesPane";
import { TopTimerBar } from "./TopTimerBar";
import type { Note, Task, TaskPdf } from "../../types/models";

pdfjsLib.GlobalWorkerOptions.workerSrc = new URL(
  "pdfjs-dist/legacy/build/pdf.worker.min.mjs",
  import.meta.url
).toString();

interface SearchHit {
  page: number;
  snippet: string;
}

type PdfLoadError =
  | { kind: "missing"; message: string }
  | { kind: "password"; message: string; incorrect: boolean }
  | { kind: "other"; message: string };

interface PdfWorkspaceProps {
  task: Task;
  notes: Note[];
  onBack: () => void;
  onAddNote: (
    content: string,
    pageNumber: number,
    pdfId: string | null
  ) => Promise<void>;
  onUpdateNote: (id: string, content: string) => Promise<void>;
  onDeleteNote: (id: string) => Promise<void>;
}

export function PdfWorkspace({
  task,
  notes,
  onBack,
  onAddNote,
  onUpdateNote,
  onDeleteNote,
}: PdfWorkspaceProps) {
  const {
    backend,
    replaceTaskInState,
    addTaskPdfs,
    removeTaskPdf,
    autoHideSidebar,
    autoHideTopBar,
  } = useWorkspace();

  const pdfList = useMemo<TaskPdf[]>(() => {
    if (task.pdfs.length > 0) return task.pdfs;
    if (task.pdfPath) {
      return [
        {
          id: `legacy-${task.id}`,
          taskId: task.id,
          path: task.pdfPath,
          lastPage: Math.max(1, task.pdfLastPage || 1),
          pageGoal: task.pdfPageGoal,
          position: 0,
          createdAt: task.createdAt,
        },
      ];
    }
    return [];
  }, [task]);

  const [activePdfId, setActivePdfId] = useState<string | null>(
    () => pdfList[0]?.id ?? null
  );

  // Keep activePdfId valid when task changes or PDFs are added/removed
  useEffect(() => {
    if (pdfList.length === 0) {
      setActivePdfId(null);
    } else if (!activePdfId || !pdfList.some((p) => p.id === activePdfId)) {
      setActivePdfId(pdfList[0].id);
    }
  }, [pdfList, activePdfId]);

  const activePdf =
    pdfList.find((p) => p.id === activePdfId) ?? pdfList[0] ?? null;

  const pdfNamesById = useMemo(() => {
    const map: Record<string, string> = {};
    for (const p of pdfList) {
      map[p.id] = extractFileName(p.path);
    }
    return map;
  }, [pdfList]);

  const [pdfDoc, setPdfDoc] = useState<pdfjsLib.PDFDocumentProxy | null>(null);
  const [numPages, setNumPages] = useState(0);
  const [currentPage, setCurrentPage] = useState(
    Math.max(1, activePdf?.lastPage || 1)
  );
  const [pageInput, setPageInput] = useState(
    String(Math.max(1, activePdf?.lastPage || 1))
  );
  const [scale, setScale] = useState(1.25);
  const [darkReading, setDarkReading] = useState(true);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState<PdfLoadError | null>(null);

  const [passwordInput, setPasswordInput] = useState("");
  const [goalInput, setGoalInput] = useState(
    activePdf?.pageGoal ? String(activePdf.pageGoal) : ""
  );
  const [savedGoal, setSavedGoal] = useState<number | null>(
    activePdf?.pageGoal ?? null
  );

  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [searching, setSearching] = useState(false);
  const [searchHits, setSearchHits] = useState<SearchHit[]>([]);

  const pendingJumpPageRef = useRef<number | null>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const viewerRef = useRef<HTMLDivElement>(null);
  const renderTaskRef = useRef<pdfjsLib.RenderTask | null>(null);
  const rawBytesRef = useRef<Uint8Array | null>(null);

  const loadPdfFromBytes = useCallback(
    async (
      bytes: Uint8Array,
      initialPage: number,
      password?: string
    ) => {
      setLoading(true);
      setLoadError(null);
      try {
        const copy = bytes.slice();
        const loadingTask = pdfjsLib.getDocument({ data: copy, password });
        const doc = await loadingTask.promise;
        setPdfDoc((prev) => {
          if (prev) void prev.destroy();
          return doc;
        });
        setNumPages(doc.numPages);
        const target = pendingJumpPageRef.current ?? initialPage;
        pendingJumpPageRef.current = null;
        const startPage = Math.min(Math.max(1, target), doc.numPages);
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
              : "This PDF is password-protected. Enter its password to open it.",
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
    []
  );

  const activePath = activePdf?.path ?? null;
  const activeInitialPage = activePdf?.lastPage ?? 1;
  const activeInitialGoal = activePdf?.pageGoal ?? null;

  useEffect(() => {
    let cancelled = false;
    const resetPage = Math.max(1, activeInitialPage);
    setCurrentPage(resetPage);
    setPageInput(String(resetPage));
    setGoalInput(activeInitialGoal ? String(activeInitialGoal) : "");
    setSavedGoal(activeInitialGoal);
    setSearchHits([]);

    if (!activePath) {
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
    void backend
      .readPdfFile(activePath)
      .then((buffer) => {
        if (cancelled) return;
        const bytes = new Uint8Array(buffer);
        rawBytesRef.current = bytes;
        return loadPdfFromBytes(bytes, activeInitialPage);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        const raw = err instanceof Error ? err.message : String(err);
        if (raw.startsWith("MISSING:")) {
          setLoadError({
            kind: "missing",
            message: raw.slice("MISSING:".length),
          });
        } else if (raw.startsWith("PERMISSION:")) {
          setLoadError({
            kind: "other",
            message: raw.slice("PERMISSION:".length),
          });
        } else if (raw.startsWith("INVALID_PDF:")) {
          setLoadError({
            kind: "other",
            message: raw.slice("INVALID_PDF:".length),
          });
        } else {
          setLoadError({ kind: "other", message: raw });
        }
        setLoading(false);
      });

    return () => {
      cancelled = true;
    };
    // Intentionally keyed on activePdf identity/path so page turns don't reload the file
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [backend, activePdf?.id, activePath, loadPdfFromBytes]);

  useEffect(() => {
    return () => {
      if (renderTaskRef.current) renderTaskRef.current.cancel();
      setPdfDoc((prev) => {
        if (prev) void prev.destroy();
        return null;
      });
    };
  }, []);

  // Render active page to stable <canvas>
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

  // Debounced per-PDF progress save
  useEffect(() => {
    if (!pdfDoc || numPages === 0 || !activePdf) return;
    const handle = setTimeout(() => {
      const hasRealPdfRow = task.pdfs.some((p) => p.id === activePdf.id);
      const req = hasRealPdfRow
        ? backend.updateTaskPdfProgress(
            task.id,
            activePdf.id,
            currentPage,
            savedGoal
          )
        : backend.updatePdfProgress(task.id, currentPage, savedGoal);
      void req.then(replaceTaskInState).catch(() => {});
    }, 350);
    return () => clearTimeout(handle);
  }, [
    backend,
    pdfDoc,
    numPages,
    activePdf,
    currentPage,
    savedGoal,
    task.id,
    task.pdfs,
    replaceTaskInState,
  ]);

  const goToPage = useCallback(
    (target: number, targetPdfId?: string | null) => {
      if (targetPdfId && targetPdfId !== activePdf?.id) {
        if (pdfList.some((p) => p.id === targetPdfId)) {
          pendingJumpPageRef.current = target;
          setActivePdfId(targetPdfId);
          return;
        }
      }
      if (numPages <= 0) return;
      const clamped = Math.min(Math.max(1, target), numPages);
      setCurrentPage(clamped);
      setPageInput(String(clamped));
      viewerRef.current?.scrollTo({ top: 0, behavior: "smooth" });
    },
    [numPages, activePdf?.id, pdfList]
  );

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

  const handleAddPdfs = async () => {
    const picked = await backend.pickPdfFiles();
    if (picked.length === 0) return;
    const updated = await addTaskPdfs(task.id, picked);
    if (updated && updated.pdfs.length > 0) {
      const newest = updated.pdfs.find((p) => p.path === picked[0]);
      if (newest) setActivePdfId(newest.id);
    }
  };

  const handleRemovePdf = async (pdfId: string) => {
    const updated = await removeTaskPdf(task.id, pdfId);
    if (updated && updated.pdfs.length === 0) {
      onBack();
    }
  };

  const handlePasswordSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!rawBytesRef.current || !passwordInput) return;
    void loadPdfFromBytes(
      rawBytesRef.current,
      activeInitialPage,
      passwordInput
    );
  };

  const handleSearch = async (e: FormEvent) => {
    e.preventDefault();
    const query = searchQuery.trim().toLowerCase();
    if (!pdfDoc || !query) {
      setSearchHits([]);
      return;
    }
    setSearching(true);
    const hits: SearchHit[] = [];
    for (let p = 1; p <= pdfDoc.numPages; p++) {
      const page = await pdfDoc.getPage(p);
      const tc = await page.getTextContent();
      const text = tc.items
        .map((item) => ("str" in item ? item.str : ""))
        .join(" ");
      const idx = text.toLowerCase().indexOf(query);
      if (idx !== -1) {
        const start = Math.max(0, idx - 32);
        const end = Math.min(text.length, idx + query.length + 48);
        hits.push({
          page: p,
          snippet: `${start > 0 ? "…" : ""}${text.slice(start, end)}${end < text.length ? "…" : ""}`,
        });
        if (hits.length >= 25) break;
      }
    }
    setSearchHits(hits);
    setSearching(false);
    if (hits.length > 0) {
      goToPage(hits[0].page);
    }
  };

  const handleSaveGoal = (e: FormEvent) => {
    e.preventDefault();
    const parsed = parseInt(goalInput, 10);
    setSavedGoal(Number.isFinite(parsed) && parsed > 0 ? parsed : null);
  };

  const forceTopOpen = searchOpen || Boolean(loadError) || loading;

  const topHeaderContent = (
    <div className="border-b border-line bg-sidebar/95 backdrop-blur-sm">
      <TopTimerBar task={task} onBack={onBack} />

      {/* Multi-PDF Tab Strip */}
      <div
        role="tablist"
        aria-label="Attached PDF files"
        className="flex items-center gap-1 overflow-x-auto border-b border-line bg-canvas/50 px-3.5 py-1.5"
      >
        {pdfList.map((pdf) => {
          const isSelected = pdf.id === activePdf?.id;
          const fileName = extractFileName(pdf.path);
          return (
            <div
              key={pdf.id}
              className={`group flex max-w-[220px] shrink-0 items-center gap-1 rounded-md px-2 py-1 text-[12px] ${
                isSelected
                  ? "bg-surface-hover font-medium text-ink"
                  : "text-ink-muted hover:bg-surface hover:text-ink"
              }`}
            >
              <button
                type="button"
                role="tab"
                aria-selected={isSelected}
                title={pdf.path}
                onClick={() => setActivePdfId(pdf.id)}
                className="flex min-w-0 items-center gap-1.5"
              >
                <FileText
                  className="h-3.5 w-3.5 shrink-0 text-ink-faint"
                  aria-hidden="true"
                />
                <span className="truncate">{fileName}</span>
                <span className="shrink-0 font-mono text-[10.5px] text-ink-faint">
                  p.{isSelected ? currentPage : pdf.lastPage}
                </span>
              </button>

              {task.pdfs.some((p) => p.id === pdf.id) && (
                <button
                  type="button"
                  onClick={() => void handleRemovePdf(pdf.id)}
                  aria-label={`Remove ${fileName}`}
                  title={`Remove ${fileName}`}
                  className="ml-0.5 rounded p-0.5 text-ink-faint opacity-60 hover:bg-danger/15 hover:text-danger hover:opacity-100"
                >
                  <X className="h-3 w-3" aria-hidden="true" />
                </button>
              )}
            </div>
          );
        })}

        <button
          type="button"
          onClick={() => void handleAddPdfs()}
          className="inline-flex shrink-0 items-center gap-1 rounded-md px-2 py-1 text-[12px] text-ink-muted hover:bg-surface-hover hover:text-ink"
        >
          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
          Add PDF
        </button>
      </div>

      {/* Compact PDF Controls Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-1.5 text-[12.5px]">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            disabled={currentPage <= 1}
            onClick={() => goToPage(currentPage - 1)}
            aria-label="Previous page"
            className="rounded p-1 text-ink-muted hover:bg-surface-hover hover:text-ink disabled:opacity-35"
          >
            <ChevronLeft className="h-4 w-4" aria-hidden="true" />
          </button>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              const parsed = parseInt(pageInput, 10);
              if (Number.isFinite(parsed)) goToPage(parsed);
            }}
            className="flex items-center gap-1"
          >
            <input
              type="text"
              inputMode="numeric"
              value={pageInput}
              onChange={(e) => setPageInput(e.target.value)}
              aria-label="Page number"
              className="w-11 rounded border border-line bg-canvas px-1.5 py-0.5 text-center font-mono text-[12px] tabular-nums text-ink"
            />
            <span className="text-ink-faint tabular-nums">
              / {numPages || "—"}
            </span>
          </form>

          <button
            type="button"
            disabled={numPages === 0 || currentPage >= numPages}
            onClick={() => goToPage(currentPage + 1)}
            aria-label="Next page"
            className="rounded p-1 text-ink-muted hover:bg-surface-hover hover:text-ink disabled:opacity-35"
          >
            <ChevronRight className="h-4 w-4" aria-hidden="true" />
          </button>

          <span aria-hidden="true" className="mx-1 h-4 w-px bg-line" />

          <button
            type="button"
            onClick={() => setScale((s) => Math.max(0.6, +(s - 0.15).toFixed(2)))}
            aria-label="Zoom out"
            className="rounded p-1 text-ink-muted hover:bg-surface-hover hover:text-ink"
          >
            <ZoomOut className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
          <span className="w-11 text-center font-mono text-[11.5px] tabular-nums text-ink-muted">
            {Math.round(scale * 100)}%
          </span>
          <button
            type="button"
            onClick={() => setScale((s) => Math.min(2.5, +(s + 0.15).toFixed(2)))}
            aria-label="Zoom in"
            className="rounded p-1 text-ink-muted hover:bg-surface-hover hover:text-ink"
          >
            <ZoomIn className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <form onSubmit={handleSaveGoal} className="flex items-center gap-1">
            <Target className="h-3.5 w-3.5 text-ink-faint" aria-hidden="true" />
            <input
              type="number"
              min={1}
              max={numPages || 9999}
              value={goalInput}
              onChange={(e) => setGoalInput(e.target.value)}
              onBlur={handleSaveGoal}
              placeholder="Goal pg"
              aria-label="Session page goal"
              className="w-20 rounded border border-line bg-canvas px-1.5 py-0.5 text-[12px] tabular-nums text-ink placeholder:text-ink-faint"
            />
          </form>

          <button
            type="button"
            onClick={() => setDarkReading((d) => !d)}
            title={
              darkReading
                ? "Switch to paper light PDF"
                : "Switch to dark reading PDF"
            }
            aria-label="Toggle PDF dark reading mode"
            className="inline-flex items-center gap-1 rounded px-2 py-1 text-ink-muted hover:bg-surface-hover hover:text-ink"
          >
            {darkReading ? (
              <Moon className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <Sun className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            <span>{darkReading ? "Dark" : "Light"}</span>
          </button>

          <button
            type="button"
            onClick={() => setSearchOpen((o) => !o)}
            aria-label="Search PDF text"
            className={`inline-flex items-center gap-1 rounded px-2 py-1 ${
              searchOpen
                ? "bg-accent-subtle text-accent"
                : "text-ink-muted hover:bg-surface-hover hover:text-ink"
            }`}
          >
            <Search className="h-3.5 w-3.5" aria-hidden="true" />
            Find
          </button>
        </div>
      </div>

      {/* Inline PDF Search Bar */}
      {searchOpen && (
        <div className="border-t border-line bg-canvas px-3.5 py-2">
          <form
            onSubmit={(e) => void handleSearch(e)}
            className="flex items-center gap-2"
          >
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search inside this PDF..."
              autoFocus
              className="flex-1 rounded border border-line bg-surface px-2.5 py-1 text-[13px] text-ink"
            />
            <button
              type="submit"
              disabled={searching}
              className="rounded bg-accent px-3 py-1 text-[12px] font-medium text-accent-ink hover:bg-accent-hover"
            >
              {searching ? "Searching..." : "Search"}
            </button>
            <button
              type="button"
              onClick={() => {
                setSearchOpen(false);
                setSearchHits([]);
              }}
              aria-label="Close search"
              className="rounded p-1 text-ink-muted hover:bg-surface-hover"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </form>

          {searchHits.length > 0 && (
            <div className="mt-2 flex max-h-28 flex-wrap gap-1.5 overflow-y-auto">
              {searchHits.map((hit, i) => (
                <button
                  key={`${hit.page}-${i}`}
                  type="button"
                  onClick={() => goToPage(hit.page)}
                  className="max-w-xs truncate rounded border border-line bg-surface px-2 py-0.5 text-left text-[11.5px] text-ink-muted hover:border-accent hover:text-ink"
                >
                  <strong className="mr-1 font-mono text-accent">
                    p.{hit.page}
                  </strong>
                  {hit.snippet}
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );

  return (
    <div className="relative flex h-full flex-1 flex-col overflow-hidden bg-canvas">
      {/* Top TimerBar + Multi-PDF Tabs + Toolbar */}
      <EdgeDrawer
        side="top"
        autoHide={autoHideTopBar}
        forceOpen={forceTopOpen}
        ariaLabel="PDF controls and focus timer"
      >
        {topHeaderContent}
      </EdgeDrawer>

      {/* Main Single-Tree Body: Canvas NEVER unmounts when toggling chrome */}
      <div className="flex min-h-0 flex-1 overflow-hidden">
        <div
          ref={viewerRef}
          className="flex flex-1 flex-col items-center overflow-auto px-4 py-6"
        >
          {loading && (
            <p className="py-12 text-[13.5px] text-ink-muted">Loading PDF…</p>
          )}

          {loadError && !loading && (
            <div className="my-12 max-w-md rounded-lg border border-line bg-sidebar p-6 text-center">
              {loadError.kind === "password" ? (
                <>
                  <Lock className="mx-auto mb-3 h-6 w-6 text-ink-muted" />
                  <h2 className="text-[15px] font-semibold text-ink">
                    Password required
                  </h2>
                  <p className="mt-1 text-[13px] text-ink-muted">
                    {loadError.message}
                  </p>
                  <form
                    onSubmit={handlePasswordSubmit}
                    className="mt-4 flex gap-2"
                  >
                    <input
                      type="password"
                      value={passwordInput}
                      onChange={(e) => setPasswordInput(e.target.value)}
                      placeholder="PDF password"
                      autoFocus
                      className="flex-1 rounded-md border border-line bg-canvas px-3 py-1.5 text-[13px] text-ink"
                    />
                    <button
                      type="submit"
                      className="rounded-md bg-accent px-3.5 py-1.5 text-[13px] font-medium text-accent-ink hover:bg-accent-hover"
                    >
                      Unlock
                    </button>
                  </form>
                </>
              ) : (
                <>
                  <AlertTriangle className="mx-auto mb-3 h-6 w-6 text-amber" />
                  <h2 className="text-[15px] font-semibold text-ink">
                    Could not open PDF
                  </h2>
                  <p className="mt-1 text-[13px] text-ink-muted">
                    {loadError.message}
                  </p>
                  <button
                    type="button"
                    onClick={() => void handleAddPdfs()}
                    className="mt-4 inline-flex items-center gap-1.5 rounded-md bg-accent px-3.5 py-1.5 text-[13px] font-medium text-accent-ink hover:bg-accent-hover"
                  >
                    <FolderOpen className="h-3.5 w-3.5" aria-hidden="true" />
                    Add PDF files
                  </button>
                </>
              )}
            </div>
          )}

          <canvas
            ref={canvasRef}
            className={`rounded shadow-lg ${
              !pdfDoc || loadError ? "hidden" : "block"
            }`}
            style={{
              filter: darkReading
                ? "invert(0.88) hue-rotate(180deg) contrast(0.95)"
                : "none",
            }}
          />

          {savedGoal && pdfDoc && (
            <p className="mt-4 text-[12px] tabular-nums text-ink-faint">
              Session goal: page {savedGoal}{" "}
              {currentPage >= savedGoal
                ? "— reached"
                : `(${savedGoal - currentPage} to go)`}
            </p>
          )}
        </div>

        {/* Right Notes Panel */}
        <EdgeDrawer
          side="right"
          autoHide={autoHideSidebar}
          widthClass="w-[300px]"
          ariaLabel="PDF study notes"
        >
          <StudyNotesPane
            notes={notes}
            anchorLabel={
              activePdf && pdfList.length > 1
                ? `${extractFileName(activePdf.path)} · p.${currentPage}`
                : `p.${currentPage}`
            }
            pdfScope={
              activePdf
                ? {
                    activePdfId: activePdf.id,
                    pdfNamesById,
                    totalPdfs: pdfList.length,
                  }
                : undefined
            }
            onAdd={(content) =>
              onAddNote(content, currentPage, activePdf?.id ?? null)
            }
            onUpdate={onUpdateNote}
            onDelete={onDeleteNote}
            onJumpToPage={goToPage}
          />
        </EdgeDrawer>
      </div>
    </div>
  );
}
