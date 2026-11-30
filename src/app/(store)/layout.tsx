import { connection } from "next/server";
import { StoreChrome } from "@/components/layout/StoreChrome";

/**
 * Shop pages are rendered when they are visited, not prerendered into Vercel's ISR cache.
 *
 * ISR is metered on Vercel (reads per 8 KB served, writes per page rebuilt): every deploy prebuilt every product
 * page, and every product save marked every page stale, which ran the allowance out. The data behind the pages
 * (catalogue, settings) is still cached in the server's memory with "use cache", and refreshed when the admin
 * saves, so pages stay quick without touching the database on each visit.
 */
export const instant = false;

export default async function StoreLayout({ children }: LayoutProps<"/">) {
  await connection();
  return <StoreChrome>{children}</StoreChrome>;
}
