// Builds ready-to-load Chrome and Firefox Manifest V3 extension folders
// with exact 16x16, 48x48, and 128x128 PNG icons from shared sources.
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";

const sharedDir = path.resolve("browser-extension/shared");
const targets = ["chrome", "firefox"];

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) {
      c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
    }
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, "ascii");
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

function encodePNG(size) {
  const rgba = Buffer.alloc(size * size * 4);
  const cx = (size - 1) / 2;
  const cy = (size - 1) / 2;
  const ringOuter = size * 0.34;
  const ringInner = size * 0.22;
  const dotRadius = size * 0.1;
  const corner = size * 0.22;

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const idx = (y * size + x) * 4;
      const dx = x - cx;
      const dy = y - cy;
      const dist = Math.hypot(dx, dy);

      const ax = Math.max(Math.abs(dx) - (size / 2 - corner), 0);
      const ay = Math.max(Math.abs(dy) - (size / 2 - corner), 0);
      if (Math.hypot(ax, ay) > corner) {
        rgba[idx + 3] = 0;
        continue;
      }

      let r = 22, g = 22, b = 20;
      if (dist >= ringInner && dist <= ringOuter) {
        r = 214; g = 163; b = 84;
      } else if (dist <= dotRadius) {
        r = 227; g = 180; b = 106;
      }

      rgba[idx] = r;
      rgba[idx + 1] = g;
      rgba[idx + 2] = b;
      rgba[idx + 3] = 255;
    }
  }

  const raw = Buffer.alloc(size * (size * 4 + 1));
  for (let y = 0; y < size; y++) {
    raw[y * (size * 4 + 1)] = 0;
    rgba.copy(raw, y * (size * 4 + 1) + 1, y * size * 4, (y + 1) * size * 4);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  const idat = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    pngChunk("IHDR", ihdr),
    pngChunk("IDAT", idat),
    pngChunk("IEND", Buffer.alloc(0)),
  ]);
}

const baseManifest = {
  manifest_version: 3,
  name: "LockIn Focus Guard",
  version: "0.1.0",
  description:
    "Blocks distracting websites during active LockIn desktop focus sessions using a secure local-only connection.",
  permissions: ["storage", "tabs", "alarms"],
  host_permissions: ["http://127.0.0.1/*"],
  icons: {
    "16": "icons/icon-16.png",
    "48": "icons/icon-48.png",
    "128": "icons/icon-128.png",
  },
  action: {
    default_title: "LockIn Focus Guard",
    default_popup: "popup.html",
    default_icon: {
      "16": "icons/icon-16.png",
      "48": "icons/icon-48.png",
    },
  },
};

const sharedFiles = fs.readdirSync(sharedDir);

for (const browserName of targets) {
  const outDir = path.resolve("browser-extension", browserName);
  const iconsDir = path.join(outDir, "icons");
  fs.mkdirSync(iconsDir, { recursive: true });

  for (const file of sharedFiles) {
    fs.copyFileSync(path.join(sharedDir, file), path.join(outDir, file));
  }

  for (const size of [16, 48, 128]) {
    fs.writeFileSync(path.join(iconsDir, `icon-${size}.png`), encodePNG(size));
  }

  const manifest =
    browserName === "chrome"
      ? {
          ...baseManifest,
          background: { service_worker: "background.js" },
        }
      : {
          ...baseManifest,
          background: { scripts: ["background.js"] },
          browser_specific_settings: {
            gecko: {
              id: "lockin-guard@lockin.local",
              strict_min_version: "121.0",
            },
          },
        };

  fs.writeFileSync(
    path.join(outDir, "manifest.json"),
    JSON.stringify(manifest, null, 2) + "\n"
  );
}

console.log("Built browser-extension/chrome and browser-extension/firefox");
