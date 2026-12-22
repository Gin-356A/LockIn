import { Headphones, Volume2 } from "lucide-react";
import { AMBIENT_OPTIONS, type AmbientTrack } from "../lib/ambientAudio";

interface AmbientSoundBarProps {
  track: AmbientTrack;
  volume: number;
  onSelectTrack: (track: AmbientTrack) => void;
  onVolumeChange: (volume: number) => void;
}

export function AmbientSoundBar({
  track,
  volume,
  onSelectTrack,
  onVolumeChange,
}: AmbientSoundBarProps) {
  return (
    <div className="rounded-lg border border-line bg-surface px-2.5 py-2.5 space-y-2">
      <div className="flex items-center justify-between">
        <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-ink-muted">
          <Headphones
            className={`h-3.5 w-3.5 ${track !== "off" ? "text-accent" : "text-ink-faint"}`}
            aria-hidden="true"
          />
          Study audio
        </span>
        {track !== "off" ? (
          <span className="font-mono text-[10px] text-accent">playing</span>
        ) : null}
      </div>

      <div className="grid grid-cols-2 gap-1">
        {AMBIENT_OPTIONS.map((opt) => {
          const active = track === opt.id;
          return (
            <button
              key={opt.id}
              type="button"
              onClick={() => onSelectTrack(opt.id)}
              title={opt.subtitle}
              className={`rounded-md px-2 py-1 text-left text-[11px] font-medium transition ${
                active
                  ? "bg-accent/15 text-accent"
                  : "bg-desk text-ink-faint hover:text-ink-muted"
              }`}
            >
              {opt.label}
            </button>
          );
        })}
      </div>

      {track !== "off" ? (
        <label className="flex items-center gap-2 pt-0.5">
          <Volume2 className="h-3 w-3 shrink-0 text-ink-faint" aria-hidden="true" />
          <input
            type="range"
            aria-label="Ambient audio volume"
            min={5}
            max={100}
            step={5}
            value={volume}
            onChange={(e) => onVolumeChange(Number(e.target.value))}
            className="w-full"
          />
          <span className="w-7 text-right font-mono text-[10px] text-ink-faint tabular-nums">
            {volume}%
          </span>
        </label>
      ) : null}
    </div>
  );
}
