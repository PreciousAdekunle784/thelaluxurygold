// Checks that this server can run a release, before the deploy switches to it:
//   node check.cjs
// Exits non-zero (and the deploy stops, leaving the live site untouched) if Node.js is too old or the image
// library (sharp) can't load or process a photo on this server.
"use strict";
const path = require("node:path");

let failed = false;
const report = (ok, what, info = "") => {
  console.log(`${ok ? "ok  " : "FAIL"}  ${what}${info ? ` — ${info}` : ""}`);
  if (!ok) failed = true;
};

(async () => {
  const [major, minor] = process.versions.node.split(".").map(Number);
  report(major > 20 || (major === 20 && minor >= 9), "Node.js version", process.versions.node);
  const glibc = process.report?.getReport?.().header?.glibcVersionRuntime;
  if (glibc) console.log(`      system C library (glibc) ${glibc}`);

  try {
    const sharp = require(require.resolve("sharp", { paths: [__dirname] }));
    const png = await sharp({ create: { width: 64, height: 64, channels: 3, background: "#c9a227" } }).png().toBuffer();
    const webp = await sharp(png).resize({ width: 32 }).webp().toBuffer();
    report(webp.length > 0, "image library (sharp)", `libvips ${sharp.versions.vips}`);
  } catch (err) {
    report(false, "image library (sharp)", String(err && err.message).split("\n")[0]);
  }

  try {
    require(require.resolve("next/dist/server/lib/cache-handlers/default", { paths: [__dirname] }));
    report(true, "Next.js server files", path.basename(__dirname));
  } catch (err) {
    report(false, "Next.js server files", String(err && err.message).split("\n")[0]);
  }

  process.exit(failed ? 1 : 0);
})();
