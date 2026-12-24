// Automatic signed update checker via Tauri v2 updater plugin.
// Works seamlessly on signed GitHub Releases (Windows .exe/.msi and Ubuntu AppImage),
// and degrades gracefully when running unsigned dev/local builds or while offline.

import { check, type Update } from "@tauri-apps/plugin-updater";
import { relaunch } from "@tauri-apps/plugin-process";

export interface UpdateCheckResult {
  status: "available" | "up_to_date" | "unconfigured" | "error";
  version?: string;
  body?: string;
  update?: Update;
  message?: string;
}

export async function checkForAppUpdate(): Promise<UpdateCheckResult> {
  try {
    const update = await check();
    if (update) {
      return {
        status: "available",
        version: update.version,
        body: update.body ?? undefined,
        update,
      };
    }
    return {
      status: "up_to_date",
      message: "You're running the latest version of LockIn.",
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    const lower = msg.toLowerCase();
    if (
      lower.includes("updater") ||
      lower.includes("plugin not found") ||
      lower.includes("pubkey")
    ) {
      return {
        status: "unconfigured",
        message:
          "Automatic updates activate on signed GitHub Releases (Ubuntu AppImage & Windows installers).",
      };
    }
    if (
      lower.includes("dns") ||
      lower.includes("network") ||
      lower.includes("failed to send request") ||
      lower.includes("connection") ||
      lower.includes("timed out")
    ) {
      return {
        status: "error",
        message: "Offline — connect to the internet to check for updates.",
      };
    }
    return {
      status: "error",
      message: `Could not check for updates: ${msg}`,
    };
  }
}

export async function installAppUpdate(
  update: Update,
  onProgress?: (percent: number) => void
): Promise<void> {
  let downloaded = 0;
  let contentLength = 0;
  await update.downloadAndInstall((event) => {
    if (event.event === "Started") {
      contentLength = event.data.contentLength ?? 0;
    } else if (event.event === "Progress") {
      downloaded += event.data.chunkLength;
      if (contentLength > 0 && onProgress) {
        onProgress(Math.min(100, Math.round((downloaded / contentLength) * 100)));
      }
    } else if (event.event === "Finished" && onProgress) {
      onProgress(100);
    }
  });
  await relaunch();
}
