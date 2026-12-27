"use server";

import { revalidateTag, updateTag } from "next/cache";
import { requireAdmin } from "@/lib/auth/admin";
import { DEFAULT_COLLECTIONS } from "@/lib/data/categories";
import { getMediaState } from "@/lib/repo/misc";
import { CATALOGUE_TAG } from "@/lib/data/store-catalogue";
import type { Collection } from "@/lib/data/types";
import { readCategories } from "@/lib/repo/categories";
import { readCollections, writeCollections } from "@/lib/repo/collections";
import { listProductRows, saveProduct } from "@/lib/repo/products";
import { publishSettings } from "@/lib/server/publish-settings";

export type CollectionResult = { ok: true } | { ok: false; error: string };

/** Store pages read the collections from the cached site settings: expire them so the change shows at once. */
function publish(productsChanged = false) {
  publishSettings("/admin/collections", "/admin/products", "/admin/settings");
  if (productsChanged) {
    updateTag(CATALOGUE_TAG);
    revalidateTag(CATALOGUE_TAG, { expire: 0 });
  }
}

const clean = (v: unknown, n: number) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, n) : "");

/** "Bridal & Wedding" → "bridal-and-wedding" */
function slugify(name: string) {
  return name
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40)
    .replace(/-+$/, "");
}

export async function addCollection(input: { name: string; intro?: string }): Promise<CollectionResult> {
  await requireAdmin();
  const name = clean(input.name, 40);
  const intro = clean(input.intro, 300);
  if (name.length < 2) return { ok: false, error: "Give the collection a name (at least 2 characters)." };
  const slug = slugify(name);
  if (!slug) return { ok: false, error: "Use letters or numbers in the name." };
  const list = await readCollections();
  if (list.some((c) => c.slug === slug || c.name.toLowerCase() === name.toLowerCase())) return { ok: false, error: `There is already a collection called “${name}”.` };
  // collections and categories share the /collections/<name> addresses
  if ((await readCategories()).some((c) => c.slug === slug)) return { ok: false, error: `“${name}” is already the name of a category. Choose another name.` };
  await writeCollections([...list, { slug, name, intro: intro || `A curated edit of ${name.toLowerCase()} pieces.` }]);
  publish();
  return { ok: true };
}

export async function updateCollection(input: { slug: string; name: string; intro?: string }): Promise<CollectionResult> {
  await requireAdmin();
  const name = clean(input.name, 40);
  const intro = clean(input.intro, 300);
  if (name.length < 2) return { ok: false, error: "Give the collection a name (at least 2 characters)." };
  const list = await readCollections();
  if (!list.some((c) => c.slug === input.slug)) return { ok: false, error: "This collection no longer exists." };
  if (list.some((c) => c.slug !== input.slug && c.name.toLowerCase() === name.toLowerCase())) return { ok: false, error: `There is already a collection called “${name}”.` };
  // the web address stays the same, so links to the collection keep working
  await writeCollections(list.map((c) => (c.slug === input.slug ? { ...c, name, intro: intro || c.intro } : c)));
  publish();
  return { ok: true };
}

export async function moveCollection(slug: string, direction: -1 | 1): Promise<CollectionResult> {
  await requireAdmin();
  const list = await readCollections();
  const i = list.findIndex((c) => c.slug === slug);
  const j = i + direction;
  if (i < 0 || j < 0 || j >= list.length) return { ok: true };
  const next = [...list];
  [next[i], next[j]] = [next[j], next[i]];
  await writeCollections(next);
  publish();
  return { ok: true };
}

/** Remove a collection. Its pieces stay on the store; they are only taken out of this collection. */
export async function removeCollection(slug: string): Promise<CollectionResult> {
  await requireAdmin();
  const list = await readCollections();
  if (!list.some((c) => c.slug === slug)) return { ok: true };
  const rows = (await listProductRows({ includeArchived: true, visibility: "all" })).filter((r) => r.product.collections.includes(slug));
  for (const row of rows) await saveProduct({ ...row.product, collections: row.product.collections.filter((c) => c !== slug) });
  await writeCollections(list.filter((c) => c.slug !== slug));
  publish(rows.length > 0);
  return { ok: true };
}

/**
 * Set a collection's cover photo (an image uploaded on the Collections page), or with `key: null` go back to the
 * default: the original photo for the starting collections, otherwise the photo of the collection's first piece.
 */
export async function setCollectionCover(slug: string, key: string | null): Promise<CollectionResult> {
  await requireAdmin();
  const list = await readCollections();
  if (!list.some((c) => c.slug === slug)) return { ok: false, error: "This collection no longer exists." };
  if (key !== null) {
    const id = /^uploads\/(m[a-f0-9]{16})$/.exec(key)?.[1];
    if (!id || !(await getMediaState(id))) return { ok: false, error: "That photo couldn\u2019t be found. Please upload it again." };
  }
  const fallback = DEFAULT_COLLECTIONS.find((c) => c.slug === slug)?.media;
  await writeCollections(
    list.map((c) => {
      if (c.slug !== slug) return c;
      const media = key ?? fallback;
      const next: Collection = { ...c, media };
      if (!media) delete next.media;
      return next;
    }),
  );
  publish();
  return { ok: true };
}
