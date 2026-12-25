// Writes the list of app files, with a fingerprint of each, into sw.js. Phones only move to a new version when this
// changes, so run it (npm run stamp) after any change to the app. "--check" fails instead, and runs on every push.
import { createHash } from "node:crypto";
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
const root = new URL("../", import.meta.url),
  hash = b => createHash("sha256").update(b).digest("hex").slice(0, 16);
const files = [
  "index.html",
  "update.html",
  "styles.css",
  "config.js",
  "manifest.webmanifest",
  ...readdirSync(new URL("js/", root)).filter(f => f.endsWith(".js")).sort().map(f => "js/" + f),
  ...readdirSync(new URL("icons/", root)).sort().map(f => "icons/" + f),
];
const list = Object.fromEntries(files.map(f => [f, hash(readFileSync(new URL(f, root)))])),
  sw = readFileSync(new URL("sw.js", root), "utf8"),
  body = sw.replace(/^const (FILES|VERSION) = .*\/\* stamped \*\/$/gm, ""),
  next = sw
    .replace(/^const FILES = .*\/\* stamped \*\/$/m, () => `const FILES = ${JSON.stringify(list)}; /* stamped */`)
    .replace(/^const VERSION = .*\/\* stamped \*\/$/m, () => `const VERSION = "${hash(JSON.stringify(list) + body)}"; /* stamped */`);
if (process.argv.includes("--check")) {
  if (next === sw) console.log("sw.js matches the app files.");
  else {
    console.error("The app files changed but sw.js doesn't list the new versions, so phones wouldn't update. Run: npm run stamp");
    process.exit(1);
  }
} else {
  writeFileSync(new URL("sw.js", root), next);
  console.log(next === sw ? "Already up to date." : "Stamped sw.js.");
}
