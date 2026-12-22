//! Local-only loopback HTTP server (127.0.0.1) for serving the YouTube study player wrapper.
//!
//! Why this exists:
//! In packaged Tauri apps, the UI runs under `tauri://localhost` (Linux) or
//! `http://tauri.localhost` (Windows). WebKitGTK and WebView2 often omit or send
//! an invalid `Referer` header from custom protocols, which causes YouTube embeds
//! to fail with **Error 153** ("Video player configuration error").
//!
//! Serving a tiny HTML wrapper from `http://127.0.0.1:<ephemeral-port>` gives
//! the embedded YouTube iframe a standard HTTP origin and explicit
//! `Referrer-Policy: strict-origin-when-cross-origin` header while keeping
//! everything strictly local to the user's machine.

use std::thread;

use tiny_http::{Header, Response, Server};

const YOUTUBE_PLAYER_HTML: &str = r#"<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <meta name="referrer" content="strict-origin-when-cross-origin" />
  <title>LockIn YouTube Study Player</title>
  <style>
    html, body {
      margin: 0;
      padding: 0;
      width: 100%;
      height: 100%;
      overflow: hidden;
      background: #09090b;
      color: #e4e4e7;
      font-family: system-ui, -apple-system, sans-serif;
    }
    #player-container, #player-container iframe {
      width: 100%;
      height: 100%;
      border: 0;
      display: block;
    }
    #status-msg {
      position: fixed;
      inset: 0;
      display: flex;
      align-items: center;
      justify-content: center;
      font-size: 14px;
      color: #a1a1aa;
      background: #09090b;
    }
    #status-msg.hidden { display: none; }
  </style>
</head>
<body>
  <div id="status-msg">Loading YouTube player…</div>
  <div id="player-container"><div id="yt-player"></div></div>

  <script>
    (function () {
      const params = new URLSearchParams(window.location.search);
      const videoId = params.get("v") || "";
      const listId = params.get("list") || "";
      const startSeconds = Math.max(0, Math.floor(Number(params.get("start") || 0)));
      const initialSpeed = Number(params.get("speed") || 1) || 1;

      let player = null;
      let timeInterval = null;
      let loadedApi = false;

      function post(type, payload) {
        try {
          window.parent.postMessage(Object.assign({ source: "lockin-yt", type }, payload || {}), "*");
        } catch (_) {}
      }

      function hideStatus() {
        const el = document.getElementById("status-msg");
        if (el) el.classList.add("hidden");
      }

      function emitTime() {
        if (!player || typeof player.getCurrentTime !== "function") return;
        try {
          const currentTime = Number(player.getCurrentTime() || 0);
          const duration = Number(player.getDuration ? player.getDuration() : 0) || 0;
          const rate = Number(player.getPlaybackRate ? player.getPlaybackRate() : initialSpeed) || 1;
          post("time", { currentTime, duration, rate });
        } catch (_) {}
      }

      window.onYouTubeIframeAPIReady = function () {
        loadedApi = true;
        const playerVars = {
          rel: 0,
          modestbranding: 1,
          iv_load_policy: 3,
          playsinline: 1,
          enablejsapi: 1,
          origin: window.location.origin,
          start: startSeconds,
        };

        const config = {
          host: "https://www.youtube-nocookie.com",
          width: "100%",
          height: "100%",
          playerVars: playerVars,
          events: {
            onReady: function (event) {
              hideStatus();
              try {
                if (initialSpeed && initialSpeed !== 1 && typeof event.target.setPlaybackRate === "function") {
                  event.target.setPlaybackRate(initialSpeed);
                }
                if (startSeconds > 0 && typeof event.target.seekTo === "function") {
                  event.target.seekTo(startSeconds, true);
                  event.target.pauseVideo();
                }
              } catch (_) {}
              post("ready", {
                duration: Number(event.target.getDuration ? event.target.getDuration() : 0) || 0,
                availableRates: event.target.getAvailablePlaybackRates
                  ? event.target.getAvailablePlaybackRates()
                  : [0.5, 0.75, 1, 1.25, 1.5, 1.75, 2],
              });
              if (timeInterval) clearInterval(timeInterval);
              timeInterval = setInterval(emitTime, 1000);
            },
            onStateChange: function (event) {
              // -1 unstarted, 0 ended, 1 playing, 2 paused, 3 buffering, 5 cued
              const map = { "-1": "unstarted", "0": "ended", "1": "playing", "2": "paused", "3": "buffering", "5": "cued" };
              const stateName = map[String(event.data)] || "unknown";
              emitTime();
              post("state", { state: stateName });
            },
            onPlaybackRateChange: function (event) {
              post("rate", { rate: Number(event.data) || 1 });
            },
            onError: function (event) {
              hideStatus();
              post("error", { code: Number(event.data) || -1 });
            },
          },
        };

        if (listId && !videoId) {
          config.playerVars.listType = "playlist";
          config.playerVars.list = listId;
        } else {
          config.videoId = videoId;
          if (listId) {
            config.playerVars.listType = "playlist";
            config.playerVars.list = listId;
          }
        }

        player = new window.YT.Player("yt-player", config);
      };

      window.addEventListener("message", function (event) {
        const msg = event.data;
        if (!msg || msg.target !== "lockin-yt" || !player) return;
        try {
          if (msg.cmd === "pause" && typeof player.pauseVideo === "function") {
            player.pauseVideo();
          } else if (msg.cmd === "play" && typeof player.playVideo === "function") {
            player.playVideo();
          } else if (msg.cmd === "seek" && typeof player.seekTo === "function") {
            player.seekTo(Math.max(0, Number(msg.seconds) || 0), true);
            emitTime();
          } else if (msg.cmd === "setRate" && typeof player.setPlaybackRate === "function") {
            player.setPlaybackRate(Number(msg.rate) || 1);
          } else if (msg.cmd === "replay" && typeof player.seekTo === "function") {
            player.seekTo(0, true);
            player.playVideo();
          }
        } catch (_) {}
      });

      const script = document.createElement("script");
      script.src = "https://www.youtube.com/iframe_api";
      script.async = true;
      script.onerror = function () {
        hideStatus();
        post("error", { code: 999, message: "Could not load YouTube IFrame API (offline or blocked)." });
      };
      document.head.appendChild(script);

      setTimeout(function () {
        if (!loadedApi) {
          post("error", { code: 999, message: "YouTube player timed out loading. Check your internet connection." });
        }
      }, 15000);
    })();
  </script>
</body>
</html>
"#;

pub struct MediaServer {
    pub base_url: String,
}

impl MediaServer {
    pub fn start() -> Result<Self, String> {
        let server = Server::http("127.0.0.1:0")
            .map_err(|e| format!("Failed to start local media server: {e}"))?;
        let port = server
            .server_addr()
            .to_ip()
            .map(|a| a.port())
            .ok_or_else(|| "Failed to read local media server port".to_string())?;
        let base_url = format!("http://127.0.0.1:{port}");

        thread::spawn(move || {
            for request in server.incoming_requests() {
                let url = request.url().to_string();
                let path = url.split('?').next().unwrap_or("/");

                let response = match path {
                    "/youtube-player.html" | "/" => {
                        let mut resp = Response::from_string(YOUTUBE_PLAYER_HTML);
                        if let Ok(h) = Header::from_bytes(
                            &b"Content-Type"[..],
                            &b"text/html; charset=utf-8"[..],
                        ) {
                            resp.add_header(h);
                        }
                        if let Ok(h) = Header::from_bytes(
                            &b"Referrer-Policy"[..],
                            &b"strict-origin-when-cross-origin"[..],
                        ) {
                            resp.add_header(h);
                        }
                        if let Ok(h) =
                            Header::from_bytes(&b"Cache-Control"[..], &b"no-store"[..])
                        {
                            resp.add_header(h);
                        }
                        resp
                    }
                    "/health" => Response::from_string("ok"),
                    _ => Response::from_string("Not found").with_status_code(404),
                };

                let _ = request.respond(response);
            }
        });

        Ok(Self { base_url })
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::io::{Read, Write};
    use std::net::TcpStream;

    #[test]
    fn serves_youtube_wrapper_with_referrer_policy() {
        let server = MediaServer::start().expect("start media server");
        let addr = server.base_url.trim_start_matches("http://");

        let mut stream = TcpStream::connect(addr).expect("connect to local server");
        stream
            .write_all(b"GET /youtube-player.html?v=abc HTTP/1.1\r\nHost: localhost\r\nConnection: close\r\n\r\n")
            .unwrap();
        let mut body = String::new();
        stream.read_to_string(&mut body).unwrap();

        assert!(body.contains("200 OK"));
        assert!(body.contains("Referrer-Policy: strict-origin-when-cross-origin"));
        assert!(body.contains("youtube-nocookie.com"));
    }
}
