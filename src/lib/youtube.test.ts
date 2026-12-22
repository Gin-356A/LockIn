import { describe, expect, it } from "vitest";
import { parseTimestampParam, parseYouTubeUrl } from "./youtube";

describe("YouTube URL parser", () => {
  it("parses standard watch URLs with timestamps", () => {
    const parsed = parseYouTubeUrl(
      "https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=1m35s"
    );
    expect(parsed).not.toBeNull();
    expect(parsed?.videoId).toBe("dQw4w9WgXcQ");
    expect(parsed?.isPlaylist).toBe(false);
    expect(parsed?.startSeconds).toBe(95);
  });

  it("parses youtu.be short links and shorts", () => {
    const short = parseYouTubeUrl("https://youtu.be/aircAruvnKk?t=42");
    expect(short?.videoId).toBe("aircAruvnKk");
    expect(short?.startSeconds).toBe(42);

    const shorts = parseYouTubeUrl("https://youtube.com/shorts/aircAruvnKk");
    expect(shorts?.videoId).toBe("aircAruvnKk");
  });

  it("parses playlist links and video-in-playlist links", () => {
    const pl = parseYouTubeUrl(
      "https://www.youtube.com/playlist?list=PLZHQObOWTQDPD3MizzM2xVFitgF8hE_ab"
    );
    expect(pl?.isPlaylist).toBe(true);
    expect(pl?.playlistId).toBe("PLZHQObOWTQDPD3MizzM2xVFitgF8hE_ab");
    expect(pl?.canonicalId).toBe("PLZHQObOWTQDPD3MizzM2xVFitgF8hE_ab");

    const combo = parseYouTubeUrl(
      "https://www.youtube.com/watch?v=fNk_zzaMoSs&list=PLZHQObOWTQDPD3MizzM2xVFitgF8hE_ab"
    );
    expect(combo?.videoId).toBe("fNk_zzaMoSs");
    expect(combo?.playlistId).toBe("PLZHQObOWTQDPD3MizzM2xVFitgF8hE_ab");
    expect(combo?.isPlaylist).toBe(false);
  });

  it("rejects non-YouTube or invalid links", () => {
    expect(parseYouTubeUrl("https://example.com/watch?v=dQw4w9WgXcQ")).toBeNull();
    expect(parseYouTubeUrl("not a url")).toBeNull();
    expect(parseTimestampParam("2h3m4s")).toBe(7384);
  });
});
