#!/usr/bin/env node
// Bumps the LockIn version consistently across package.json, src-tauri/Cargo.toml,
// and src-tauri/tauri.conf.json so tagged GitHub Releases always match.

import fs from "node:fs";
import path from "node:path";

const rawArg = process.argv[2]?.trim();
const version = rawArg?.replace(/^v/, "");

if (!version || !/^\d+\.\d+\.\d+(-[0-9A-Za-z.-]+)?$/.test(version)) {
  console.error("Usage: npm run release:bump -- <semver>  (e.g. 0.2.0)");
  process.exit(1);
}

const root = process.cwd();

// 1. package.json
const pkgPath = path.join(root, "package.json");
const pkg = JSON.parse(fs.readFileSync(pkgPath, "utf8"));
pkg.version = version;
fs.writeFileSync(pkgPath, JSON.stringify(pkg, null, 2) + "\n");

// 2. src-tauri/tauri.conf.json
const tauriPath = path.join(root, "src-tauri", "tauri.conf.json");
const tauri = JSON.parse(fs.readFileSync(tauriPath, "utf8"));
tauri.version = version;
fs.writeFileSync(tauriPath, JSON.stringify(tauri, null, 2) + "\n");

// 3. src-tauri/Cargo.toml (only the [package] version line)
const cargoPath = path.join(root, "src-tauri", "Cargo.toml");
const cargoText = fs.readFileSync(cargoPath, "utf8");
const updatedCargo = cargoText.replace(
  /^(version\s*=\s*)"[^"]+"/m,
  `$1"${version}"`
);
if (updatedCargo === cargoText && !cargoText.includes(`version = "${version}"`)) {
  console.error("Could not find version line in src-tauri/Cargo.toml");
  process.exit(1);
}
fs.writeFileSync(cargoPath, updatedCargo);

console.log(`Updated LockIn version to v${version} in:`);
console.log("  - package.json");
console.log("  - src-tauri/tauri.conf.json");
console.log("  - src-tauri/Cargo.toml");
console.log(`\nNext steps:\n  git add package.json src-tauri/tauri.conf.json src-tauri/Cargo.toml\n  git commit -m "Release v${version}"\n  git tag v${version}\n  git push origin main v${version}`);
