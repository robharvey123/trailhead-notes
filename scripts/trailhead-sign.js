#!/usr/bin/env node
// Trailhead Notes: sign the locally packed .app, and optionally install it.
//
// macOS ties privacy grants (Microphone, System Audio Recording, Calendar,
// Accessibility) to the app's code signature. An ad-hoc signature changes on
// every build, so the grants reset each time. Signing with a stable identity
// from the login keychain keeps them.
//
// Identity, in order of preference:
//   1. TRAILHEAD_SIGN_IDENTITY (a certificate name or SHA-1 hash, or "-" for ad-hoc)
//   2. the first valid code signing identity in the keychain
//   3. ad-hoc
//
// Usage:
//   node scripts/trailhead-sign.js            sign dist/mac-arm64/Trailhead Notes.app
//   node scripts/trailhead-sign.js --install  also copy it to /Applications

const fs = require("fs");
const path = require("path");
const { execFileSync } = require("child_process");

const ROOT = path.join(__dirname, "..");
const APP_NAME = "Trailhead Notes.app";
const ENTITLEMENTS = path.join(ROOT, "resources", "mac", "entitlements.mac.plist");

function findApp() {
  const dist = path.join(ROOT, "dist");
  for (const dir of ["mac-arm64", "mac", "mac-x64"]) {
    const candidate = path.join(dist, dir, APP_NAME);
    if (fs.existsSync(candidate)) return candidate;
  }
  throw new Error(`No ${APP_NAME} under dist/. Run "npm run pack:trailhead" first.`);
}

function resolveIdentity() {
  const override = (process.env.TRAILHEAD_SIGN_IDENTITY || "").trim();
  if (override) return override;
  try {
    const out = execFileSync("security", ["find-identity", "-v", "-p", "codesigning"], {
      encoding: "utf8",
    });
    const match = out.match(/^\s*\d+\)\s+([0-9A-F]{40})\s+"/m);
    if (match) return match[1];
  } catch {
    // fall through to ad-hoc
  }
  return "-";
}

function sign(appPath, identity) {
  execFileSync(
    "codesign",
    [
      "--force",
      "--deep",
      "--sign",
      identity,
      "--entitlements",
      ENTITLEMENTS,
      "--timestamp=none",
      appPath,
    ],
    { stdio: "inherit" }
  );
  execFileSync("codesign", ["--verify", "--deep", "--strict", appPath], { stdio: "inherit" });
}

function install(appPath) {
  const target = path.join("/Applications", APP_NAME);
  fs.rmSync(target, { recursive: true, force: true });
  // ditto preserves the signature, symlinks and extended attributes.
  execFileSync("ditto", [appPath, target], { stdio: "inherit" });
  return target;
}

function main() {
  if (process.platform !== "darwin") {
    console.log("[trailhead-sign] Skipping: not on macOS");
    return;
  }
  const appPath = findApp();
  const identity = resolveIdentity();
  console.log(
    `[trailhead-sign] Signing ${path.relative(ROOT, appPath)} with ${
      identity === "-" ? "an ad-hoc signature (privacy grants will reset on each rebuild)" : "a keychain identity"
    }`
  );
  sign(appPath, identity);
  console.log("[trailhead-sign] Signature verified");

  if (process.argv.includes("--install")) {
    const target = install(appPath);
    console.log(`[trailhead-sign] Installed to ${target}`);
  }
}

main();
