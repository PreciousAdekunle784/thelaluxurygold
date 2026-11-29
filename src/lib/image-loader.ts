/**
 * next/image loader: photos are resized by the site's own /img route (sharp) instead of Vercel's paid Image
 * Optimization service, whose monthly allowance ran out and left product photos blank (402 errors).
 *
 * /img resizes once per address and the CDN keeps the result, so there is no per-month transformation limit.
 * Anything that isn't one of the site's own raster images is used as it is.
 */
export default function imageLoader({ src, width, quality }: { src: string; width: number; quality?: number }) {
  if (/^\/(media\/m[a-f0-9]{16}\/[a-z0-9]+|images\/[\w./-]+\.(webp|jpe?g|png))$/i.test(src)) {
    return `/img?src=${encodeURIComponent(src)}&w=${width}&q=${quality ?? 75}`;
  }
  return src;
}
