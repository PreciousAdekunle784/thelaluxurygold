import { createHash } from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { connection, NextResponse, type NextRequest } from "next/server";
import sharp from "sharp";
import { serveMedia } from "@/lib/server/serve-media";

/**
 * Responsive image sizes for next/image (see src/lib/image-loader.ts): /img?src=/media/m…/w5&w=640&q=75.
 *
 * Replaces Vercel's Image Optimization (a metered service). Only the site's own images are accepted, only at the
 * widths next/image asks for, so the cache can't be filled with arbitrary variants. Product uploads come through
 * serveMedia, so they are always the watermarked version.
 */
const WIDTHS = new Set([16, 32, 48, 64, 96, 128, 256, 384, 640, 750, 828, 1080, 1200, 1920, 2048, 3840]);
const MEDIA = /^\/media\/(m[a-f0-9]{16})\/[a-z0-9]+$/;
const STATIC = /^\/images\/[\w./-]+\.(webp|jpe?g|png)$/i;

/**
 * On our own hosting there is no CDN in front of the site, so every new visitor would make the server resize every
 * photo again. With IMG_CACHE_DIR set (hosting/app.js sets it), each resized image is kept on disk and served from
 * there afterwards. Unset on Vercel, whose CDN keeps the resized images instead.
 */
const CACHE_DIR = process.env.IMG_CACHE_DIR || "";

async function fromDisk(file: string) {
  try {
    const out = await fs.readFile(file);
    const now = new Date();
    fs.utimes(file, now, now).catch(() => {}); // mark as recently used, for pruning
    return out;
  } catch {
    return null;
  }
}

async function toDisk(file: string, data: Buffer) {
  try {
    await fs.mkdir(path.dirname(file), { recursive: true });
    const tmp = `${file}.${process.pid}.${Date.now()}.tmp`;
    await fs.writeFile(tmp, data);
    await fs.rename(tmp, file); // never leave a half-written image for another request to serve
  } catch (err) {
    console.error("[img] could not keep the resized image:", err instanceof Error ? err.message : err);
  }
}

/** A static image straight from the public folder when the server has it (our own hosting); otherwise over HTTP. */
async function readStatic(src: string, origin: string): Promise<{ data: Buffer; version: string } | null> {
  const file = path.join(process.cwd(), "public", src);
  try {
    const [data, stat] = await Promise.all([fs.readFile(file), fs.stat(file)]);
    return { data, version: `${stat.size}-${Math.round(stat.mtimeMs)}` };
  } catch {
    const res = await fetch(new URL(src, origin));
    if (!res.ok) return null;
    const data = Buffer.from(await res.arrayBuffer());
    return { data, version: res.headers.get("etag") || String(data.length) };
  }
}

function diskKey(src: string, width: number, quality: number, version: string) {
  const hash = createHash("sha256").update(`${src}|${width}|${quality}|${version}`).digest("hex");
  return path.join(CACHE_DIR, hash.slice(0, 2), `${hash.slice(2, 40)}.webp`);
}

const fail = (status: number, message: string) => new NextResponse(message, { status, headers: { "Cache-Control": "no-store" } });

export async function GET(req: NextRequest) {
  await connection();
  const params = req.nextUrl.searchParams;
  const src = params.get("src") ?? "";
  const width = Number(params.get("w"));
  const quality = Math.min(90, Math.max(40, Math.round(Number(params.get("q")) || 75)));
  if (!WIDTHS.has(width)) return fail(400, "Unsupported width");

  const media = MEDIA.exec(src);
  const isStatic = !media && STATIC.test(src) && !src.includes("..");
  if (!media && !isStatic) return fail(400, "Unsupported image");
  const longLived = !!media; // media addresses are versioned: the content never changes

  const send = (out: Buffer, hit: boolean) =>
    new NextResponse(new Uint8Array(out), {
      headers: {
        "Content-Type": "image/webp",
        "Content-Length": String(out.length),
        "X-Image-Cache": hit ? "HIT" : "MISS",
        // Lets LiteSpeed (on our own hosting) serve repeat requests itself, without asking the site again.
        "X-LiteSpeed-Cache-Control": `public,max-age=${longLived ? 31536000 : 604800}`,
        "Cache-Control": longLived
          ? "public, max-age=31536000, s-maxage=31536000, immutable"
          : "public, max-age=604800, s-maxage=2592000, stale-while-revalidate=2592000",
      },
    });

  let input: Buffer;
  let version = "";
  if (media) {
    const key = CACHE_DIR ? diskKey(src, width, quality, "") : "";
    if (key) {
      const cached = await fromDisk(key);
      if (cached) return send(cached, true);
    }
    const res = await serveMedia(media[1], "immutable");
    if (!res.ok) return fail(res.status, "Image not available");
    input = Buffer.from(await res.arrayBuffer());
  } else {
    const found = await readStatic(src, req.nextUrl.origin);
    if (!found) return fail(404, "Not found");
    input = found.data;
    version = found.version;
    if (CACHE_DIR) {
      const cached = await fromDisk(diskKey(src, width, quality, version));
      if (cached) return send(cached, true);
    }
  }

  try {
    const out = await sharp(input).rotate().resize({ width, withoutEnlargement: true }).webp({ quality, effort: 4 }).toBuffer();
    if (CACHE_DIR) await toDisk(diskKey(src, width, quality, version), out);
    return send(out, false);
  } catch (err) {
    console.error("[img] resize failed", src, err);
    return fail(500, "Could not resize the image");
  }
}
