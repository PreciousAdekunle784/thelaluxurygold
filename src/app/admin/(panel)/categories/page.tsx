import type { Metadata } from "next";
import { connection } from "next/server";
import { PageHeader } from "@/components/admin/ui";
import { CategoriesManager } from "@/components/admin/CategoriesManager";
import { readCategories } from "@/lib/repo/categories";
import { listProductRows } from "@/lib/repo/products";

export const instant = false;
export const metadata: Metadata = { title: "Categories" };

export default async function CategoriesPage() {
  await connection();
  const [categories, rows] = await Promise.all([readCategories(), listProductRows({ includeArchived: true, visibility: "all" })]);
  const counts: Record<string, number> = {};
  for (const r of rows) counts[r.product.category] = (counts[r.product.category] ?? 0) + 1;
  return (
    <>
      <PageHeader
        title="Categories"
        subtitle="The categories shoppers browse by: the shop filters, the menus, the footer and each category's own page. Changes show on the store straight away."
      />
      <CategoriesManager categories={categories} counts={counts} />
    </>
  );
}
