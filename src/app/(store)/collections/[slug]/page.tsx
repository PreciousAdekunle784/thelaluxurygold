import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { categoryCover, collections, findCategory, getCollection } from "@/lib/data/categories";
import { getCategories } from "@/lib/data/site-settings";
import { getCatalogue } from "@/lib/data/store-catalogue";
import { media } from "@/lib/data/media";
import { PageIntro } from "@/components/shop/PageIntro";
import { ShopView } from "@/components/shop/ShopView";
import { ShopSkeleton } from "@/components/shop/ShopSkeleton";
import { MediaImage } from "@/components/ui/MediaImage";
import type { CategorySlug } from "@/lib/data/types";

export async function generateStaticParams() {
  const categories = await getCategories();
  return [...categories.filter((c) => c.slug !== "gold-bars").map((c) => ({ slug: c.slug })), ...collections.map((c) => ({ slug: c.slug }))];
}

async function resolve(slug: string) {
  const category = findCategory(await getCategories(), slug);
  if (category) return { kind: "category" as const, name: category.name, intro: category.intro, media: categoryCover(category, await getCatalogue()) };
  const collection = getCollection(slug);
  if (collection) return { kind: "collection" as const, name: collection.name, intro: collection.intro, media: collection.media };
  return null;
}

export async function generateMetadata({ params }: PageProps<"/collections/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const r = await resolve(slug);
  if (!r) return { title: "Collection not found" };
  return {
    title: r.kind === "category" ? `Gold ${r.name}` : r.name,
    description: r.intro,
    alternates: { canonical: `/collections/${slug}` },
    openGraph: { images: [{ url: media(r.media).src }] },
  };
}

export default async function CollectionPage({ params }: PageProps<"/collections/[slug]">) {
  const { slug } = await params;
  const r = await resolve(slug);
  if (!r) notFound();
  const preset = r.kind === "category" ? { category: slug as CategorySlug } : { collection: slug };

  return (
    <>
      <section className="relative h-[46vh] min-h-[340px] overflow-hidden bg-obsidian md:h-[56vh]">
        <MediaImage mediaKey={r.media} alt="" priority sizes="100vw" className="object-cover" />
        <div className="absolute inset-0 bg-[linear-gradient(180deg,rgba(17,16,15,0.45)_0%,rgba(17,16,15,0)_40%)]" />
      </section>
      <PageIntro
        crumbs={[{ name: "Home", href: "/" }, { name: "Collections", href: "/collections" }, { name: r.name }]}
        eyebrow={r.kind === "category" ? "Category" : "Curated edit"}
        title={r.name}
        intro={r.intro}
      />
      <Suspense fallback={<ShopSkeleton preset={preset} />}>
        <ShopView preset={preset} />
      </Suspense>
    </>
  );
}
