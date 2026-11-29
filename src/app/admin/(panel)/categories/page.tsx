import type { Metadata } from "next";
import { connection } from "next/server";
import { PageHeader } from "@/components/admin/ui";
import { CategoriesManager } from "@/components/admin/CategoriesManager";
import { readCategories } from "@/lib/repo/categories";
import { listProductRows } from "@/lib/repo/products";
import { categoryCover } from "@/lib/data/categories";

export const instant = false;
export const metadata: Metadata = { title: "Categories" };

export default async function CategoriesPage() {
  await connection();
  const [categories, rows] = await Promise.all([readCategories(), listProductRows({ includeArchived: true, visibility: "all" })]);
  const counts: Record<string, number> = {};
  for (const r of rows) counts[r.product.category] = (counts[r.product.category] ?? 0) + 1;
  // what each category shows as its cover right now (its own photo, else its first public piece)
  const live = rows.filter((r) => !r.archived && !r.product.private).map((r) => r.product);
  const covers = Object.fromEntries(categories.map((c) => [c.slug, categoryCover(c, live)]));
  return (
    <>
      <PageHeader
        title="Categories"
        subtitle="The categories shoppers browse by: the shop filters, the menus, the footer and each category's own page. Changes show on the store straight away."
      />
      <CategoriesManager categories={categories} counts={counts} covers={covers} />
    </>
  );
}
