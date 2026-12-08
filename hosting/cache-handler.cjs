// "use cache" handler for self-hosting (Namecheap shared hosting and any server that runs more than one copy of the site).
//
// Next.js keeps "use cache" results (the catalogue, the site settings) in each process's memory. When the admin saves
// a product, updateTag() clears the cache of the process that handled the save, but the host may run several
// processes, and the others would keep showing the old catalogue for hours.
//
// This handler keeps Next's own in-memory cache, and also appends every invalidation to a small log file that all the
// processes on the server share. Before each request reads the cache, a process checks the log's size (one stat call,
// no database query) and applies any new lines, so a change saved in one process reaches every process at once.
//
// Only used for self-hosted builds (LLG_SELF_HOSTED=1, see next.config.ts); Vercel keeps its own handler.
"use strict";
const fs = require("node:fs");
const path = require("node:path");
const { createDefaultCacheHandler } = require("next/dist/server/lib/cache-handlers/default");
const { tagsManifest } = require("next/dist/server/lib/incremental-cache/tags-manifest.external");

const dir = process.env.LLG_CACHE_DIR || path.join(process.cwd(), ".next", "cache", "llg");
const logFile = path.join(dir, "tags.log");
const inner = createDefaultCacheHandler(50 * 1024 * 1024);
let offset = 0;
let partial = "";

// The build (on GitHub) has no access to the live database, so whatever it cached (the catalogue, the settings) came
// from the starter catalogue, and Next.js would keep serving those build-time results until they expired, hours later.
// Mark everything cached before this server started as out of date, through the root layout's implicit tag, which
// every cached result carries. Results cached from now on are unaffected.
tagsManifest.set("_N_T_/layout", { ...tagsManifest.get("_N_T_/layout"), expired: Date.now() });

function apply(line) {
  let rec;
  try {
    rec = JSON.parse(line);
  } catch {
    return;
  }
  if (!rec || typeof rec.tag !== "string") return;
  const cur = tagsManifest.get(rec.tag) || {};
  const next = { ...cur };
  if (typeof rec.stale === "number" && rec.stale > (cur.stale || 0)) next.stale = rec.stale;
  if (typeof rec.expired === "number" && rec.expired > (cur.expired || 0)) next.expired = rec.expired;
  tagsManifest.set(rec.tag, next);
}

/** Apply any lines other processes have added since the last look. */
function sync() {
  let size;
  try {
    size = fs.statSync(logFile).size;
  } catch {
    return; // no invalidations yet
  }
  if (size < offset) {
    offset = 0; // log was replaced: read it again from the start
    partial = "";
  }
  if (size === offset) return;
  const fd = fs.openSync(logFile, "r");
  try {
    const buf = Buffer.alloc(size - offset);
    const read = fs.readSync(fd, buf, 0, buf.length, offset);
    offset += read;
    const text = partial + buf.subarray(0, read).toString("utf8");
    const lines = text.split("\n");
    partial = lines.pop() || "";
    for (const line of lines) if (line) apply(line);
  } finally {
    fs.closeSync(fd);
  }
}

module.exports = {
  get: (key, softTags) => inner.get(key, softTags),
  set: (key, pending) => inner.set(key, pending),
  getExpiration: (tags) => inner.getExpiration(tags),

  async refreshTags() {
    try {
      sync();
    } catch (err) {
      console.error("[cache] could not read the shared invalidation log:", err && err.message);
    }
  },

  async updateTags(tags, durations) {
    await inner.updateTags(tags, durations);
    try {
      // Write what this process now holds for each tag; appends of one small write are atomic,
      // so lines from different processes never interleave.
      const lines = tags.map((tag) => JSON.stringify({ tag, ...tagsManifest.get(tag) }) + "\n").join("");
      fs.mkdirSync(dir, { recursive: true });
      fs.appendFileSync(logFile, lines);
    } catch (err) {
      console.error("[cache] could not share an invalidation with the other processes:", err && err.message);
    }
  },
};
