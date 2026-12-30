import Link from "next/link";
import type { Metadata } from "next";
import { connection } from "next/server";
import { ArrowLeft } from "lucide-react";
import { PageHeader } from "@/components/admin/ui";
import { OnModelRunner, type OnModelItem } from "@/components/admin/OnModelRunner";
import { listProductRows } from "@/lib/repo/products";
import { readCategories } from "@/lib/repo/categories";
import { isWearable } from "@/lib/data/on-model";
import { onModelConfigured } from "@/lib/server/ai-on-model";

export const instant = false;
export const metadata: Metadata = { title: "On-model photos" };

export default async function OnModelPage() {
  await connection();
  const [rows, categories] = await Promise.all([listProductRows({ includeArchived: true, visibility: "all" }), readCategories()]);
  const items: OnModelItem[] = [];
  let skipped = 0;
  for (const { product: p, archived } of rows) {
    const categoryName = categories.find((c) => c.slug === p.category)?.name ?? p.category;
    if (!p.images[0] || !isWearable({ name: p.name, category: p.category, categoryName })) {
      skipped++;
      continue;
    }
    items.push({ id: p.id, name: p.name, photo: p.images[0].media, ...(p.onModel ? { onModel: p.onModel } : {}), hidden: archived });
  }
  return (
    <>
      <Link href="/admin/products" className="mb-4 inline-flex items-center gap-2 text-xs text-stone hover:text-ink">
        <ArrowLeft size={13} /> Products
      </Link>
      <PageHeader
        title="On-model photos"
        subtitle="Gemini AI pictures each piece worn by a model, from its main photo. Shoppers see it when they hover over a piece in the shop, and as the last photo on its page. New products get one automatically when they are saved."
      />
      <OnModelRunner items={items} ready={onModelConfigured()} skipped={skipped} />
    </>
  );
}
