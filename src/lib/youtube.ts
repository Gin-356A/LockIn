export interface ParsedYouTubeLink {
  videoId: string | null;
  playlistId: string | null;
  isPlaylist: boolean;
  canonicalId: string;
  startSeconds: number;
  normalizedUrl: string;
}

const VIDEO_ID_RE = /^[a-zA-Z0-9_-]{11}$/;
const PLAYLIST_ID_RE = /^[a-zA-Z0-9_-]{10,}$/;

export function parseTimestampParam(raw: string | null): number {
  if (!raw) return 0;
  const trimmed = raw.trim().toLowerCase();
  if (/^\d+$/.test(trimmed)) {
    return Number(trimmed);
  }
  const match = trimmed.match(/^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s?)?$/);
  if (!match) return 0;
  const hours = Number(match[1] || 0);
  const minutes = Number(match[2] || 0);
  const seconds = Number(match[3] || 0);
  return hours * 3600 + minutes * 60 + seconds;
}

export function parseYouTubeUrl(input: string): ParsedYouTubeLink | null {
  const raw = input.trim();
  if (!raw) return null;

  let url: URL;
  try {
    url = new URL(raw.startsWith("http") ? raw : `https://${raw}`);
  } catch {
    return null;
  }

  const host = url.hostname.toLowerCase().replace(/^www\./, "").replace(/^m\./, "");
  let videoId: string | null = null;
  let playlistId: string | null = null;

  if (host === "youtu.be") {
    const seg = url.pathname.split("/").filter(Boolean)[0] ?? null;
    if (seg && VIDEO_ID_RE.test(seg)) {
      videoId = seg;
    }
    const list = url.searchParams.get("list");
    if (list && PLAYLIST_ID_RE.test(list)) {
      playlistId = list;
    }
  } else if (host === "youtube.com" || host === "youtube-nocookie.com" || host === "music.youtube.com") {
    const list = url.searchParams.get("list");
    if (list && PLAYLIST_ID_RE.test(list)) {
      playlistId = list;
    }

    const parts = url.pathname.split("/").filter(Boolean);
    if (parts[0] === "watch") {
      const v = url.searchParams.get("v");
      if (v && VIDEO_ID_RE.test(v)) {
        videoId = v;
      }
    } else if (
      (parts[0] === "embed" || parts[0] === "shorts" || parts[0] === "live") &&
      parts[1] &&
      VIDEO_ID_RE.test(parts[1])
    ) {
      videoId = parts[1];
    }
  } else {
    return null;
  }

  if (!videoId && !playlistId) {
    return null;
  }

  const startSeconds = parseTimestampParam(
    url.searchParams.get("t") ?? url.searchParams.get("start")
  );
  const isPlaylist = Boolean(playlistId && !videoId);
  const canonicalId = isPlaylist ? playlistId! : videoId!;

  const normalizedUrl = isPlaylist
    ? `https://www.youtube.com/playlist?list=${playlistId}`
    : playlistId
      ? `https://www.youtube.com/watch?v=${videoId}&list=${playlistId}`
      : `https://www.youtube.com/watch?v=${videoId}`;

  return {
    videoId,
    playlistId,
    isPlaylist,
    canonicalId,
    startSeconds,
    normalizedUrl,
  };
}

export function extractFileName(filePath: string): string {
  const parts = filePath.split(/[/\\]/);
  return parts[parts.length - 1] || filePath;
}
