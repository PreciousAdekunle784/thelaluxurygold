import type { Metadata } from "next";
import { connection } from "next/server";
import { PageHeader } from "@/components/admin/ui";
import { CollectionsManager } from "@/components/admin/CollectionsManager";
import { readCollections } from "@/lib/repo/collections";
import { listProductRows } from "@/lib/repo/products";
import { collectionCover } from "@/lib/data/categories";

export const instant = false;
export const metadata: Metadata = { title: "Collections" };

export default async function CollectionsPage() {
  await connection();
  const [collections, rows] = await Promise.all([readCollections(), listProductRows({ includeArchived: true, visibility: "all" })]);
  const counts: Record<string, number> = {};
  for (const r of rows) for (const c of r.product.collections) counts[c] = (counts[c] ?? 0) + 1;
  // what each collection shows as its cover right now (its own photo, else its first public piece)
  const live = rows.filter((r) => !r.archived && !r.product.private).map((r) => r.product);
  const covers = Object.fromEntries(collections.map((c) => [c.slug, collectionCover(c, live)]));
  return (
    <>
      <PageHeader
        title="Collections"
        subtitle="Curated edits such as The Gift Edit: hand-picked pieces across categories, shown in the Collections menu, the shop filters and each collection's own page. Changes show on the store straight away."
      />
      <CollectionsManager collections={collections} counts={counts} covers={covers} />
    </>
  );
}
