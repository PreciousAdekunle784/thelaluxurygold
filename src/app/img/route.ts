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

const fail = (status: number, message: string) => new NextResponse(message, { status, headers: { "Cache-Control": "no-store" } });

export async function GET(req: NextRequest) {
  await connection();
  const params = req.nextUrl.searchParams;
  const src = params.get("src") ?? "";
  const width = Number(params.get("w"));
  const quality = Math.min(90, Math.max(40, Math.round(Number(params.get("q")) || 75)));
  if (!WIDTHS.has(width)) return fail(400, "Unsupported width");

  let input: Buffer;
  let longLived: boolean;
  const media = MEDIA.exec(src);
  if (media) {
    const res = await serveMedia(media[1], "immutable");
    if (!res.ok) return fail(res.status, "Image not available");
    input = Buffer.from(await res.arrayBuffer());
    longLived = true; // versioned address: the content never changes
  } else if (STATIC.test(src) && !src.includes("..")) {
    const res = await fetch(new URL(src, req.nextUrl.origin));
    if (!res.ok) return fail(404, "Not found");
    input = Buffer.from(await res.arrayBuffer());
    longLived = false;
  } else {
    return fail(400, "Unsupported image");
  }

  try {
    const out = await sharp(input).rotate().resize({ width, withoutEnlargement: true }).webp({ quality, effort: 4 }).toBuffer();
    return new NextResponse(new Uint8Array(out), {
      headers: {
        "Content-Type": "image/webp",
        "Content-Length": String(out.length),
        "Cache-Control": longLived
          ? "public, max-age=31536000, s-maxage=31536000, immutable"
          : "public, max-age=604800, s-maxage=2592000, stale-while-revalidate=2592000",
      },
    });
  } catch (err) {
    console.error("[img] resize failed", src, err);
    return fail(500, "Could not resize the image");
  }
}
