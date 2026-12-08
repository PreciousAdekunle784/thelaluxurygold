// Startup file for Namecheap shared hosting (cPanel → Setup Node.js App → "Application startup file": app.js).
// See docs/namecheap-hosting.md.
//
// Layout in the application root (the deploy workflow creates it):
//   app.js                  this file
//   current -> releases/…   the live release (a ready-built Next.js standalone server)
//   releases/<version>/     the last few releases, so a bad deploy can be rolled back by moving the link
//   cache/img/              resized photos, kept between deploys
//   tmp/restart.txt         touched after each deploy so the host restarts the site
"use strict";
const fs = require("node:fs");
const path = require("node:path");

const [major, minor] = process.versions.node.split(".").map(Number);
if (major < 20 || (major === 20 && minor < 9)) {
  throw new Error(
    `This site needs Node.js 20.9 or newer (22 or newer recommended) but the host started Node.js ${process.versions.node}. ` +
      "In cPanel → Setup Node.js App, edit the application and pick the highest Node.js version, then restart it.",
  );
}

const root = __dirname;
const release = path.join(root, "current");
if (!fs.existsSync(path.join(release, "server.js"))) {
  throw new Error(`No release found at ${release}. Run the "Deploy to Namecheap" workflow on GitHub first.`);
}

// Without DATABASE_URL the site would quietly use a small local database file holding only the starter catalogue
// (and orders would be saved there). Refuse to start instead, with the fix in the app's log.
if (!process.env.DATABASE_URL && process.env.LLG_ALLOW_LOCAL_DB !== "1") {
  throw new Error(
    "DATABASE_URL is not set, so the site would show the starter catalogue instead of your products. " +
      "In cPanel → Setup Node.js App, edit the app, add the DATABASE_URL environment variable (Supabase → Connect → " +
      "Transaction pooler), click Save, then Restart.",
  );
}

process.env.NODE_ENV = "production";
// Which release is running, for /api/health (the release folder is named after its git commit).
process.env.LLG_RELEASE = path.basename(fs.realpathSync(release));
// Keep resized photos on disk between visits and deploys (src/app/img/route.ts).
process.env.IMG_CACHE_DIR ||= path.join(root, "cache", "img");
// The host may define HOSTNAME as the server's own name; the site must listen locally (the host forwards to it).
process.env.HOSTNAME = process.env.LLG_HOSTNAME || "127.0.0.1";

require(path.join(release, "server.js"));
