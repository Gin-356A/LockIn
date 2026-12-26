import { Volume2, VolumeX } from "lucide-react";
import type { AmbientTrack } from "../../lib/ambientAudio";

const TRACKS: { id: AmbientTrack; label: string }[] = [
  { id: "off", label: "Off" },
  { id: "brown", label: "Brown" },
  { id: "rain", label: "Rain" },
  { id: "lofi", label: "Lo-Fi" },
];

interface AmbientAudioDockProps {
  track: AmbientTrack;
  volume: number;
  onTrackChange: (track: AmbientTrack) => void;
  onVolumeChange: (vol: number) => void;
}

export function AmbientAudioDock({
  track,
  volume,
  onTrackChange,
  onVolumeChange,
}: AmbientAudioDockProps) {
  return (
    <div className="border-t border-line px-3 py-2.5">
      <div className="mb-1.5 flex items-center justify-between text-[11px] font-medium text-ink-muted">
        <span className="flex items-center gap-1.5">
          {track === "off" ? (
            <VolumeX className="h-3.5 w-3.5 text-ink-faint" aria-hidden="true" />
          ) : (
            <Volume2 className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
          )}
          Study audio
        </span>
        {track !== "off" && (
          <span className="tabular-nums text-ink-faint">
            {Math.round(volume)}%
          </span>
        )}
      </div>

      <div
        role="group"
        aria-label="Study background audio"
        className="grid grid-cols-4 gap-0.5 rounded-md bg-canvas/70 p-0.5"
      >
        {TRACKS.map((item) => {
          const active = track === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onTrackChange(item.id)}
              aria-pressed={active}
              className={`rounded px-1.5 py-1 text-[11px] font-medium transition-colors ${
                active
                  ? "bg-surface-hover text-ink shadow-xs"
                  : "text-ink-muted hover:text-ink"
              }`}
            >
              {item.label}
            </button>
          );
        })}
      </div>

      {track !== "off" && (
        <div className="mt-2 flex items-center gap-2">
          <input
            type="range"
            min={5}
            max={100}
            step={5}
            value={volume}
            onChange={(e) => onVolumeChange(Number(e.target.value))}
            aria-label="Study audio volume"
            className="h-1 w-full cursor-pointer accent-accent"
          />
        </div>
      )}
    </div>
  );
}
