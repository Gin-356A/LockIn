import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  ExternalLink,
  Gauge,
  Link2,
  RotateCcw,
} from "lucide-react";
import { NotesPanel } from "../components/NotesPanel";
import { TimerBar } from "../components/TimerBar";
import { api } from "../lib/tauri";
import { formatCountdown } from "../lib/time";
import { parseYouTubeUrl } from "../lib/youtube";
import type { Note, Task, TimerSnapshot } from "../types/models";

const SPEED_OPTIONS = [0.75, 1, 1.25, 1.5, 1.75, 2] as const;

interface YouTubeStudyScreenProps {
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
  onAddNote: (content: string, videoSeconds: number) => Promise<void>;
  onUpdateNote: (id: string, content: string) => Promise<void>;
  onDeleteNote: (id: string) => Promise<void>;
}

interface PlayerErrorState {
  code: number;
  title: string;
  explanation: string;
}

function describeYouTubeError(code: number, fallbackMessage?: string): PlayerErrorState {
  switch (code) {
    case 101:
    case 150:
      return {
        code,
        title: "Embedding disabled by video owner",
        explanation:
          "The creator of this YouTube video turned off playback inside external apps. You can watch it directly in your browser instead.",
      };
    case 153:
      return {
        code,
        title: "YouTube player configuration error (Error 153)",
        explanation:
          "YouTube did not accept the embedded player referrer from this WebView. Try reloading the player, or open the video directly in your browser.",
      };
    case 100:
      return {
        code,
        title: "Video unavailable or private",
        explanation:
          "This video may have been deleted, made private, or the link is no longer valid.",
      };
    case 5:
      return {
        code,
        title: "HTML5 video playback error",
        explanation:
          "The system webview had trouble decoding this video. On Ubuntu, make sure GStreamer plugins (good/bad/ugly/libav) are installed, or open it in your browser.",
      };
    default:
      return {
        code,
        title: "Could not play video inside LockIn",
        explanation:
          fallbackMessage ||
          "Check your internet connection (YouTube requires online access), or open the link in your browser.",
      };
  }
}

export function YouTubeStudyScreen({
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
}: YouTubeStudyScreenProps) {
  const [mediaServerUrl, setMediaServerUrl] = useState<string | null>(null);
  const [currentSeconds, setCurrentSeconds] = useState(
    Math.max(0, task.youtubeLastSeconds || 0)
  );
  const [speed, setSpeed] = useState(task.youtubeSpeed || 1);
  const [videoEnded, setVideoEnded] = useState(false);
  const [playerError, setPlayerError] = useState<PlayerErrorState | null>(null);
  const [reloadNonce, setReloadNonce] = useState(0);

  const [urlEditorOpen, setUrlEditorOpen] = useState(!task.youtubeUrl);
  const [urlDraft, setUrlDraft] = useState(task.youtubeUrl ?? "");
  const [urlError, setUrlError] = useState<string | null>(null);

  const iframeRef = useRef<HTMLIFrameElement>(null);
  const lastSavedSecondsRef = useRef(Math.max(0, task.youtubeLastSeconds || 0));
  const currentSecondsRef = useRef(currentSeconds);
  const speedRef = useRef(speed);
  currentSecondsRef.current = currentSeconds;
  speedRef.current = speed;

  // Fetch Rust local loopback media server URL (prevents YouTube Error 153)
  useEffect(() => {
    void api
      .getMediaServerUrl()
      .then(setMediaServerUrl)
      .catch(() => setMediaServerUrl(null));
  }, []);

  const parsedLink = useMemo(() => {
    if (!task.youtubeUrl) return null;
    return parseYouTubeUrl(task.youtubeUrl);
  }, [task.youtubeUrl]);

  const sendPlayerCmd = useCallback(
    (cmd: string, extra?: Record<string, unknown>) => {
      const win = iframeRef.current?.contentWindow;
      if (!win) return;
      win.postMessage({ target: "lockin-yt", cmd, ...extra }, "*");
    },
    []
  );

  // Pause video automatically whenever a Pomodoro break starts or is active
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
      lastSavedSecondsRef.current = secs;
      void api
        .updateYoutubeProgress(task.id, secs, rate)
        .then(onTaskUpdated)
        .catch(() => {});
    },
    [task.id, onTaskUpdated]
  );

  // Save final position when leaving the player
  useEffect(() => {
    return () => {
      if (
        task.youtubeUrl &&
        Math.abs(currentSecondsRef.current - lastSavedSecondsRef.current) >= 2
      ) {
        void api
          .updateYoutubeProgress(
            task.id,
            currentSecondsRef.current,
            speedRef.current
          )
          .catch(() => {});
      }
    };
  }, [task.id, task.youtubeUrl]);

  // Listen for messages from our local loopback YouTube wrapper iframe
  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      const data = event.data;
      if (!data || data.source !== "lockin-yt") return;

      if (data.type === "time") {
        const t = Number(data.currentTime || 0);
        setCurrentSeconds(t);
        if (Math.abs(t - lastSavedSecondsRef.current) >= 5) {
          persistProgress(t, speedRef.current);
        }
      } else if (data.type === "state") {
        if (data.state === "ended") {
          setVideoEnded(true);
          persistProgress(currentSecondsRef.current, speedRef.current);
        } else if (data.state === "playing") {
          setVideoEnded(false);
          setPlayerError(null);
        } else if (data.state === "paused") {
          persistProgress(currentSecondsRef.current, speedRef.current);
        }
      } else if (data.type === "rate") {
        const nextRate = Number(data.rate || 1);
        setSpeed(nextRate);
        persistProgress(currentSecondsRef.current, nextRate);
      } else if (data.type === "error") {
        setPlayerError(describeYouTubeError(Number(data.code), data.message));
      }
    };

    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [persistProgress]);

  const iframeSrc = useMemo(() => {
    if (!mediaServerUrl || !parsedLink) return null;
    const qs = new URLSearchParams();
    if (parsedLink.videoId) qs.set("v", parsedLink.videoId);
    if (parsedLink.playlistId) qs.set("list", parsedLink.playlistId);
    qs.set("start", String(Math.floor(task.youtubeLastSeconds || 0)));
    qs.set("speed", String(task.youtubeSpeed || 1));
    qs.set("r", String(reloadNonce));
    return `${mediaServerUrl}/youtube-player.html?${qs.toString()}`;
    // Intentionally only rebuild iframe src when video changes or user explicitly reloads
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mediaServerUrl, parsedLink?.normalizedUrl, reloadNonce]);

  const handleSpeedChange = (nextRate: number) => {
    setSpeed(nextRate);
    sendPlayerCmd("setRate", { rate: nextRate });
    persistProgress(currentSecondsRef.current, nextRate);
  };

  const handleSaveUrl = async (e: React.FormEvent) => {
    e.preventDefault();
    setUrlError(null);
    const parsed = parseYouTubeUrl(urlDraft);
    if (!parsed) {
      setUrlError(
        "Paste a valid YouTube video or playlist link (youtube.com or youtu.be)."
      );
      return;
    }
    const updated = await api.attachYoutubeToTask(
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
    onTaskUpdated(updated);
  };

  const handleOpenInBrowser = () => {
    if (!task.youtubeUrl) return;
    void api.openExternalUrl(task.youtubeUrl);
  };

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

      {/* Video + Notes split layout */}
      <div className="grid min-h-0 flex-1 grid-cols-1 gap-3 lg:grid-cols-[1fr_20rem]">
        {/* Left: Distraction-free YouTube player */}
        <section className="flex min-h-0 flex-col overflow-hidden rounded-2xl border border-zinc-800 bg-zinc-900/60">
          {/* Player toolbar */}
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
              <button
                type="button"
                onClick={() => {
                  setUrlDraft(task.youtubeUrl ?? "");
                  setUrlEditorOpen((v) => !v);
                }}
                className="inline-flex items-center gap-1 rounded-lg border border-zinc-800 px-2 py-1 text-zinc-300 transition hover:border-zinc-700 hover:bg-zinc-800"
              >
                <Link2 className="h-3.5 w-3.5" aria-hidden="true" />
                {task.youtubeUrl ? "Change link" : "Add YouTube link"}
              </button>
              {task.youtubeUrl ? (
                <button
                  type="button"
                  onClick={handleOpenInBrowser}
                  title="Open in browser"
                  className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-zinc-400 transition hover:bg-zinc-800 hover:text-zinc-200"
                >
                  <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                  Browser
                </button>
              ) : null}
            </div>

            {/* Playback speed & timestamp */}
            <div className="flex items-center gap-1.5">
              <Gauge className="h-3.5 w-3.5 text-zinc-400" aria-hidden="true" />
              {SPEED_OPTIONS.map((rate) => (
                <button
                  key={rate}
                  type="button"
                  onClick={() => handleSpeedChange(rate)}
                  className={`rounded-md px-1.5 py-0.5 font-mono text-[11px] transition ${
                    speed === rate
                      ? "bg-emerald-500 font-semibold text-zinc-950"
                      : "text-zinc-400 hover:bg-zinc-800 hover:text-zinc-200"
                  }`}
                >
                  {rate}x
                </button>
              ))}
              <span className="ml-1.5 rounded bg-zinc-950 px-2 py-0.5 font-mono text-[11px] text-zinc-300 tabular-nums">
                {formatCountdown(currentSeconds)}
              </span>
            </div>
          </div>

          {/* Inline URL changer */}
          {urlEditorOpen ? (
            <form
              onSubmit={(e) => void handleSaveUrl(e)}
              className="border-b border-zinc-800 bg-zinc-950/90 p-3 space-y-2"
            >
              <div className="flex flex-wrap gap-2">
                <input
                  type="url"
                  autoFocus
                  value={urlDraft}
                  onChange={(e) => setUrlDraft(e.target.value)}
                  placeholder="Paste a YouTube video or playlist link…"
                  className="min-w-0 flex-1 rounded-xl border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-xs text-zinc-100 placeholder:text-zinc-500 focus:border-emerald-500 focus:outline-none"
                />
                <button
                  type="submit"
                  className="rounded-xl bg-emerald-500 px-3.5 py-1.5 text-xs font-semibold text-zinc-950 hover:bg-emerald-400"
                >
                  Load video
                </button>
              </div>
              {urlError ? (
                <p role="alert" className="text-[11px] text-red-400">
                  {urlError}
                </p>
              ) : null}
            </form>
          ) : null}

          {/* Video canvas + overlays */}
          <div className="relative flex flex-1 items-center justify-center bg-black">
            {!parsedLink ? (
              <div className="max-w-sm space-y-2 p-6 text-center">
                <p className="text-sm font-medium text-zinc-200">
                  Paste a YouTube video or playlist link above
                </p>
                <p className="text-xs text-zinc-500">
                  No home feed, search bar, or comments — just the lecture and
                  your timestamped notes.
                </p>
              </div>
            ) : playerError ? (
              <div className="max-w-md space-y-4 rounded-2xl border border-zinc-800 bg-zinc-900 p-6 text-center">
                <AlertTriangle className="mx-auto h-8 w-8 text-amber-400" />
                <div>
                  <h2 className="text-base font-semibold text-zinc-100">
                    {playerError.title}
                  </h2>
                  <p className="mt-1.5 text-xs leading-relaxed text-zinc-400">
                    {playerError.explanation}
                  </p>
                </div>
                <div className="flex flex-wrap items-center justify-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setPlayerError(null);
                      setReloadNonce((n) => n + 1);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-700 bg-zinc-800 px-3.5 py-2 text-xs font-medium text-zinc-100 hover:bg-zinc-700"
                  >
                    <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                    Retry embed
                  </button>
                  <button
                    type="button"
                    onClick={handleOpenInBrowser}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-4 py-2 text-xs font-semibold text-zinc-950 hover:bg-emerald-400"
                  >
                    <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                    Open in browser
                  </button>
                </div>
              </div>
            ) : iframeSrc ? (
              <>
                <iframe
                  ref={iframeRef}
                  src={iframeSrc}
                  title="YouTube Study Player"
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen"
                  allowFullScreen
                  className="h-full w-full border-0"
                />

                {/* Calm end-of-video cover to hide YouTube's suggested videos */}
                {videoEnded ? (
                  <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 bg-zinc-950/95 p-6 text-center">
                    <CheckCircle2 className="h-10 w-10 text-emerald-400" />
                    <div>
                      <h2 className="text-lg font-semibold text-zinc-100">
                        Video finished
                      </h2>
                      <p className="mt-1 text-xs text-zinc-400">
                        End-screen recommendations are hidden so you stay locked
                        in.
                      </p>
                    </div>
                    <div className="flex items-center gap-2.5">
                      <button
                        type="button"
                        onClick={() => {
                          setVideoEnded(false);
                          sendPlayerCmd("replay");
                        }}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-700 bg-zinc-900 px-4 py-2 text-xs font-medium text-zinc-200 hover:bg-zinc-800"
                      >
                        <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                        Replay video
                      </button>
                      <button
                        type="button"
                        onClick={onBack}
                        className="rounded-xl bg-emerald-500 px-4 py-2 text-xs font-semibold text-zinc-950 hover:bg-emerald-400"
                      >
                        Back to Today
                      </button>
                    </div>
                  </div>
                ) : null}

                {/* Gentle break banner when break phase is running */}
                {(timer.phase === "short_break" ||
                  timer.phase === "long_break") &&
                timer.status === "running" ? (
                  <div className="pointer-events-none absolute top-3 left-1/2 -translate-x-1/2 rounded-full border border-emerald-500/40 bg-zinc-950/90 px-4 py-1.5 text-xs text-emerald-200 shadow-lg">
                    Break started — video paused automatically. Rest your eyes.
                  </div>
                ) : null}
              </>
            ) : (
              <p className="text-xs text-zinc-500">
                Starting local study player…
              </p>
            )}
          </div>
        </section>

        {/* Right: Timestamped notes panel */}
        <NotesPanel
          notes={notes}
          sourceType="youtube"
          currentVideoSeconds={currentSeconds}
          onAddNote={(content) =>
            onAddNote(content, Math.floor(currentSecondsRef.current))
          }
          onUpdateNote={onUpdateNote}
          onDeleteNote={onDeleteNote}
          onJumpToTimestamp={(secs) => {
            setVideoEnded(false);
            sendPlayerCmd("seek", { seconds: secs });
            setCurrentSeconds(secs);
          }}
        />
      </div>
    </div>
  );
}
