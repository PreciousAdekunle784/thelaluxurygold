import Link from "next/link";
import type { Metadata } from "next";
import { connection } from "next/server";
import { ArrowLeft } from "lucide-react";
import { PageHeader } from "@/components/admin/ui";
import { BulkUpload } from "@/components/admin/BulkUpload";
import { readCategories } from "@/lib/repo/categories";
import { namingConfigured } from "@/lib/server/ai-naming";

export const instant = false;
export const metadata: Metadata = { title: "Bulk upload" };

export default async function BulkUploadPage() {
  await connection();
  const categories = await readCategories();
  return (
    <>
      <Link href="/admin/products" className="mb-4 inline-flex items-center gap-2 text-xs text-stone hover:text-ink"><ArrowLeft size={13} /> Products</Link>
      <PageHeader
        title="Bulk upload"
        subtitle="Add many products at once: choose the batch's settings, add the photos, check the names and details, then create them all."
      />
      <BulkUpload categories={categories} aiAvailable={namingConfigured()} />
    </>
  );
}
