import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  ExternalLink,
  Link2,
  RotateCcw,
} from "lucide-react";
import { formatCountdown } from "../../lib/time";
import { parseYouTubeUrl } from "../../lib/youtube";
import { useWorkspace } from "../../store/WorkspaceContext";
import { EdgeDrawer } from "../../ui/EdgeDrawer";
import { StudyNotesPane } from "./StudyNotesPane";
import { TopTimerBar } from "./TopTimerBar";
import type { Note, Task } from "../../types/models";

const SPEED_OPTIONS = [0.75, 1, 1.25, 1.5, 1.75, 2] as const;

interface YouTubeWorkspaceProps {
  task: Task;
  notes: Note[];
  onBack: () => void;
  onAddNote: (content: string, videoSeconds: number) => Promise<void>;
  onUpdateNote: (id: string, content: string) => Promise<void>;
  onDeleteNote: (id: string) => Promise<void>;
}

function describeYouTubeError(code: number, fallback?: string): string {
  if (code === 101 || code === 150) {
    return "The video creator disabled embedding. Use Open in browser to watch it directly.";
  }
  if (code === 153) {
    return "YouTube rejected the embed referrer (Error 153). Reload the player or open in browser.";
  }
  if (code === 100) {
    return "This video is unavailable or private.";
  }
  return fallback || "Could not load the video player. Check your connection or open in browser.";
}

export function YouTubeWorkspace({
  task,
  notes,
  onBack,
  onAddNote,
  onUpdateNote,
  onDeleteNote,
}: YouTubeWorkspaceProps) {
  const {
    backend,
    mediaServerUrl,
    timer,
    replaceTaskInState,
    autoHideTopBar,
  } = useWorkspace();

  const [currentSeconds, setCurrentSeconds] = useState(
    Math.max(0, task.youtubeLastSeconds || 0)
  );
  const [speed, setSpeed] = useState(task.youtubeSpeed || 1);
  const [videoEnded, setVideoEnded] = useState(false);
  const [playerError, setPlayerError] = useState<string | null>(null);
  const [reloadNonce, setReloadNonce] = useState(0);

  const [urlEditorOpen, setUrlEditorOpen] = useState(!task.youtubeUrl);
  const [urlDraft, setUrlDraft] = useState(task.youtubeUrl ?? "");
  const [urlError, setUrlError] = useState<string | null>(null);

  const iframeRef = useRef<HTMLIFrameElement>(null);
  const lastSavedRef = useRef(Math.max(0, task.youtubeLastSeconds || 0));
  const secsRef = useRef(currentSeconds);
  const speedRef = useRef(speed);
  secsRef.current = currentSeconds;
  speedRef.current = speed;

  const parsedLink = useMemo(
    () => (task.youtubeUrl ? parseYouTubeUrl(task.youtubeUrl) : null),
    [task.youtubeUrl]
  );

  const sendPlayerCmd = useCallback(
    (cmd: string, extra?: Record<string, unknown>) => {
      iframeRef.current?.contentWindow?.postMessage(
        { target: "lockin-yt", cmd, ...extra },
        "*"
      );
    },
    []
  );

  // Auto-pause video when entering a Pomodoro break
  const prevPhaseRef = useRef(timer.phase);
  useEffect(() => {
    const enteredBreak =
      (timer.phase === "short_break" || timer.phase === "long_break") &&
      (prevPhaseRef.current === "work" || timer.status === "running");
    if (enteredBreak) {
      sendPlayerCmd("pause");
    }
    prevPhaseRef.current = timer.phase;
  }, [timer.phase, timer.status, sendPlayerCmd]);

  const persistProgress = useCallback(
    (secs: number, rate: number) => {
      lastSavedRef.current = secs;
      void backend
        .updateYoutubeProgress(task.id, secs, rate)
        .then(replaceTaskInState)
        .catch(() => {});
    },
    [backend, task.id, replaceTaskInState]
  );

  useEffect(() => {
    return () => {
      if (
        task.youtubeUrl &&
        Math.abs(secsRef.current - lastSavedRef.current) >= 2
      ) {
        void backend
          .updateYoutubeProgress(task.id, secsRef.current, speedRef.current)
          .catch(() => {});
      }
    };
  }, [backend, task.id, task.youtubeUrl]);

  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      const data = event.data;
      if (!data || data.source !== "lockin-yt") return;
      if (data.type === "time") {
        const t = Number(data.currentTime || 0);
        setCurrentSeconds(t);
        if (Math.abs(t - lastSavedRef.current) >= 5) {
          persistProgress(t, speedRef.current);
        }
      } else if (data.type === "state") {
        if (data.state === "ended") {
          setVideoEnded(true);
          persistProgress(secsRef.current, speedRef.current);
        } else if (data.state === "playing") {
          setVideoEnded(false);
          setPlayerError(null);
        } else if (data.state === "paused") {
          persistProgress(secsRef.current, speedRef.current);
        }
      } else if (data.type === "rate") {
        const nextRate = Number(data.rate || 1);
        setSpeed(nextRate);
        persistProgress(secsRef.current, nextRate);
      } else if (data.type === "error") {
        setPlayerError(describeYouTubeError(Number(data.code), data.message));
      }
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [persistProgress]);

  const iframeSrc = useMemo(() => {
    if (!mediaServerUrl || !parsedLink) return null;
    if (mediaServerUrl.endsWith(":0")) return null;
    const qs = new URLSearchParams();
    if (parsedLink.videoId) qs.set("v", parsedLink.videoId);
    if (parsedLink.playlistId) qs.set("list", parsedLink.playlistId);
    qs.set("start", String(Math.floor(task.youtubeLastSeconds || 0)));
    qs.set("speed", String(task.youtubeSpeed || 1));
    qs.set("r", String(reloadNonce));
    return `${mediaServerUrl}/youtube-player.html?${qs.toString()}`;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mediaServerUrl, parsedLink?.normalizedUrl, reloadNonce]);

  const handleSpeedChange = (nextRate: number) => {
    setSpeed(nextRate);
    sendPlayerCmd("setRate", { rate: nextRate });
    persistProgress(secsRef.current, nextRate);
  };

  const handleSaveUrl = async (e: React.FormEvent) => {
    e.preventDefault();
    setUrlError(null);
    const parsed = parseYouTubeUrl(urlDraft);
    if (!parsed) {
      setUrlError("Paste a valid youtube.com or youtu.be link.");
      return;
    }
    const updated = await backend.attachYoutubeToTask(
      task.id,
      parsed.normalizedUrl,
      parsed.canonicalId,
      parsed.isPlaylist,
      parsed.startSeconds
    );
    setPlayerError(null);
    setVideoEnded(false);
    setCurrentSeconds(updated.youtubeLastSeconds);
    setUrlEditorOpen(false);
    replaceTaskInState(updated);
  };

  return (
    <div className="relative flex h-full flex-1 flex-col overflow-hidden bg-canvas">
      <EdgeDrawer
        side="top"
        autoHide={autoHideTopBar}
        ariaLabel="Focus timer bar"
      >
        <TopTimerBar task={task} onBack={onBack} />
      </EdgeDrawer>

      <div className="flex min-h-0 flex-1 overflow-hidden">
        {/* Video Column */}
        <div className="flex min-w-0 flex-1 flex-col overflow-y-auto p-5">
          {/* Controls Strip */}
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-[12.5px]">
            <div className="flex items-center gap-1.5">
              <span className="text-ink-muted">Speed:</span>
              {SPEED_OPTIONS.map((rate) => (
                <button
                  key={rate}
                  type="button"
                  onClick={() => handleSpeedChange(rate)}
                  className={`rounded px-2 py-0.5 tabular-nums ${
                    speed === rate
                      ? "bg-accent text-accent-ink font-medium"
                      : "text-ink-muted hover:bg-surface-hover hover:text-ink"
                  }`}
                >
                  {rate}x
                </button>
              ))}
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setUrlEditorOpen((o) => !o)}
                className="inline-flex items-center gap-1 rounded px-2 py-1 text-ink-muted hover:bg-surface-hover hover:text-ink"
              >
                <Link2 className="h-3.5 w-3.5" aria-hidden="true" />
                Change link
              </button>
              {task.youtubeUrl && (
                <button
                  type="button"
                  onClick={() => void backend.openExternalUrl(task.youtubeUrl!)}
                  className="inline-flex items-center gap-1 rounded px-2 py-1 text-ink-muted hover:bg-surface-hover hover:text-ink"
                >
                  <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                  Open in browser
                </button>
              )}
            </div>
          </div>

          {urlEditorOpen && (
            <form
              onSubmit={(e) => void handleSaveUrl(e)}
              className="mb-4 flex flex-wrap items-center gap-2 rounded-lg border border-line bg-surface p-3"
            >
              <input
                type="url"
                value={urlDraft}
                onChange={(e) => setUrlDraft(e.target.value)}
                placeholder="https://www.youtube.com/watch?v=..."
                className="min-w-[220px] flex-1 rounded border border-line bg-canvas px-2.5 py-1.5 text-[13px] text-ink"
              />
              <button
                type="submit"
                className="rounded-md bg-accent px-3 py-1.5 text-[12.5px] font-medium text-accent-ink hover:bg-accent-hover"
              >
                Save link
              </button>
              {urlError && (
                <p className="w-full text-[12px] text-danger">{urlError}</p>
              )}
            </form>
          )}

          {/* Player Stage */}
          <div className="relative aspect-video w-full overflow-hidden rounded-lg border border-line bg-black">
            {playerError ? (
              <div className="flex h-full flex-col items-center justify-center p-6 text-center">
                <AlertTriangle className="mb-2 h-6 w-6 text-amber" />
                <p className="max-w-md text-[13.5px] text-ink">{playerError}</p>
                <div className="mt-4 flex gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setPlayerError(null);
                      setReloadNonce((n) => n + 1);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-md border border-line bg-surface px-3 py-1.5 text-[12.5px] text-ink hover:bg-surface-hover"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    Reload player
                  </button>
                  {task.youtubeUrl && (
                    <button
                      type="button"
                      onClick={() =>
                        void backend.openExternalUrl(task.youtubeUrl!)
                      }
                      className="rounded-md bg-accent px-3 py-1.5 text-[12.5px] font-medium text-accent-ink hover:bg-accent-hover"
                    >
                      Open in browser
                    </button>
                  )}
                </div>
              </div>
            ) : iframeSrc ? (
              <iframe
                ref={iframeRef}
                src={iframeSrc}
                title={task.title}
                allow="autoplay; encrypted-media; fullscreen"
                allowFullScreen
                className="h-full w-full border-0"
              />
            ) : (
              <div className="flex h-full flex-col items-center justify-center p-6 text-center">
                <p className="text-[13.5px] text-ink-muted">
                  {parsedLink
                    ? "YouTube desktop player connects via LockIn's local media server."
                    : "Attach a YouTube link above to start watching distraction-free."}
                </p>
              </div>
            )}

            {videoEnded && (
              <div className="absolute inset-0 flex flex-col items-center justify-center bg-canvas/95 p-6 text-center">
                <p className="text-[16px] font-semibold text-ink">
                  Video finished
                </p>
                <p className="mt-1 text-[13px] text-ink-muted">
                  No suggested rabbit-hole videos. Review your notes or replay.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setVideoEnded(false);
                    sendPlayerCmd("seek", { seconds: 0 });
                    sendPlayerCmd("play");
                  }}
                  className="mt-4 rounded-md bg-accent px-3.5 py-1.5 text-[13px] font-medium text-accent-ink hover:bg-accent-hover"
                >
                  Replay
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Study Notes Sidebar */}
        <StudyNotesPane
          notes={notes}
          anchorLabel={formatCountdown(currentSeconds)}
          onAdd={(content) => onAddNote(content, Math.floor(currentSeconds))}
          onUpdate={onUpdateNote}
          onDelete={onDeleteNote}
          onJumpToTimestamp={(secs) => sendPlayerCmd("seek", { seconds: secs })}
        />
      </div>
    </div>
  );
}
