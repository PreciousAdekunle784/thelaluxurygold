import "server-only";
import { headers } from "next/headers";
import { builtInMediaKeys, media } from "@/lib/data/media";
import { getMedia, getMediaOriginal } from "@/lib/repo/misc";

/** The photo to analyse: an upload's ORIGINAL (no watermark), or a built-in product photo. */
export async function photoFor(key: string): Promise<Buffer | null> {
  const upload = /^uploads\/(m[a-f0-9]{16})$/.exec(key);
  if (upload) {
    const original = await getMediaOriginal(upload[1]);
    if (original) return original.bytes;
    const served = await getMedia(upload[1]); // uploads from before originals were kept
    return served?.bytes ?? null;
  }
  if (!builtInMediaKeys.includes(key)) return null;
  // Built-in photos are static files served by the site itself.
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host");
  if (!host) return null;
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") || host.startsWith("127.") ? "http" : "https");
  const res = await fetch(`${proto}://${host}${media(key).src}`, { cache: "no-store" }).catch(() => null);
  return res?.ok ? Buffer.from(await res.arrayBuffer()) : null;
}

