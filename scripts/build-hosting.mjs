// Build the site for our own hosting (Namecheap shared hosting, see docs/namecheap-hosting.md).
//   node scripts/build-hosting.mjs            → dist/hosting/{app.js, release/}
//   node scripts/build-hosting.mjs --no-build → package an existing LLG_SELF_HOSTED=1 build
//
// dist/hosting/release is a complete, ready-to-run Next.js standalone server (its own node_modules included), so the
// host never has to install packages or build anything; it only runs app.js.
import { execFileSync, spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const root = process.cwd();
const out = path.join(root, "dist", "hosting");
const release = path.join(out, "release");

// GitHub passes settings that were never filled in as empty strings; drop them so the site's own defaults apply
// (an empty NEXT_PUBLIC_SITE_URL would otherwise be built into every page).
for (const key of Object.keys(process.env)) {
  if ((key.startsWith("NEXT_PUBLIC_") || key === "DATABASE_URL") && process.env[key] === "") delete process.env[key];
}

if (!process.argv.includes("--no-build")) {
  const res = spawnSync("npx", ["next", "build"], { stdio: "inherit", env: { ...process.env, LLG_SELF_HOSTED: "1", NEXT_TELEMETRY_DISABLED: "1" } });
  if (res.status !== 0) process.exit(res.status ?? 1);
}

const standalone = path.join(root, ".next", "standalone");
if (!fs.existsSync(path.join(standalone, "server.js"))) {
  console.error("No standalone build found. Build with LLG_SELF_HOSTED=1 (or run this script without --no-build).");
  process.exit(1);
}

fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(out, { recursive: true });
fs.cpSync(standalone, release, { recursive: true, verbatimSymlinks: true });
// Not traced into the standalone folder by Next.js: the browser's JavaScript and CSS, and the public files.
fs.cpSync(path.join(root, ".next", "static"), path.join(release, ".next", "static"), { recursive: true });
fs.cpSync(path.join(root, "public"), path.join(release, "public"), { recursive: true });
// The local development database must never travel to the server (production uses DATABASE_URL).
fs.rmSync(path.join(release, ".data"), { recursive: true, force: true });
fs.copyFileSync(path.join(root, "hosting", "check.cjs"), path.join(release, "check.cjs"));
fs.copyFileSync(path.join(root, "hosting", "app.js"), path.join(out, "app.js"));

let commit = process.env.GITHUB_SHA || "";
try {
  commit ||= execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf8" }).trim();
} catch {}
fs.writeFileSync(path.join(release, "release.json"), JSON.stringify({ commit, builtAt: new Date().toISOString(), node: process.versions.node }, null, 2));

const size = (dir) => {
  let n = 0;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    n += e.isDirectory() ? size(p) : e.isFile() ? fs.statSync(p).size : 0;
  }
  return n;
};
console.log(`\nHosting release ready in ${path.relative(root, out)} (${(size(out) / 1e6).toFixed(0)} MB), commit ${commit.slice(0, 7) || "unknown"}.`);
