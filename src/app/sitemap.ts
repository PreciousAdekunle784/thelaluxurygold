import type { MetadataRoute } from "next";
import { store } from "@/lib/config/store";
import { getCatalogue } from "@/lib/data/store-catalogue";
import { collections } from "@/lib/data/categories";
import { getCategories } from "@/lib/data/site-settings";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [products, categories] = await Promise.all([getCatalogue(), getCategories()]);
  const base = store.url;
  const pages = ["", "/shop", "/new-arrivals", "/fine-jewellery", "/collections", "/gold-bars", "/about", "/contact", "/shipping", "/faq", "/privacy", "/terms"];
  return [
    ...pages.map((p) => ({ url: `${base}${p}`, changeFrequency: "weekly" as const, priority: p === "" ? 1 : 0.7 })),
    ...categories.filter((c) => c.slug !== "gold-bars").map((c) => ({ url: `${base}/collections/${c.slug}`, priority: 0.8 })),
    ...collections.map((c) => ({ url: `${base}/collections/${c.slug}`, priority: 0.6 })),
    ...products.map((p) => ({ url: `${base}/product/${p.slug}`, lastModified: p.createdAt, priority: 0.8 })),
  ];
}
