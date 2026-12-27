"use server";

import { revalidateTag, updateTag } from "next/cache";
import { requireAdmin } from "@/lib/auth/admin";
import { categoryHref, DEFAULT_CATEGORIES } from "@/lib/data/categories";
import { readCollections } from "@/lib/repo/collections";
import { getMediaState } from "@/lib/repo/misc";
import { CATALOGUE_TAG } from "@/lib/data/store-catalogue";
import type { Category } from "@/lib/data/types";
import { readCategories, writeCategories } from "@/lib/repo/categories";
import { listProductRows, saveProduct } from "@/lib/repo/products";
import { publishSettings } from "@/lib/server/publish-settings";

export type CategoryResult = { ok: true } | { ok: false; error: string };

/** Store pages read the categories from the cached site settings: expire them so the change shows at once. */
function publish(slug: string, productsMoved = false) {
  // the category's own page too, so a removed category's page is gone for the very next visitor
  publishSettings("/admin/categories", "/admin/products", "/shop", "/collections", "/fine-jewellery", categoryHref(slug));
  if (productsMoved) {
    updateTag(CATALOGUE_TAG);
    revalidateTag(CATALOGUE_TAG, { expire: 0 });
  }
}

const clean = (v: unknown, n: number) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, n) : "");

/** "Anklets & Toe Rings" → "anklets-toe-rings" */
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

/** Every product (public, private and hidden) in a category. */
async function productsIn(slug: string) {
  return (await listProductRows({ includeArchived: true, visibility: "all" })).filter((r) => r.product.category === slug);
}

export async function addCategory(input: { name: string; intro?: string }): Promise<CategoryResult> {
  await requireAdmin();
  const name = clean(input.name, 40);
  const intro = clean(input.intro, 300);
  if (name.length < 2) return { ok: false, error: "Give the category a name (at least 2 characters)." };
  const slug = slugify(name);
  if (!slug) return { ok: false, error: "Use letters or numbers in the name." };
  const list = await readCategories();
  if (list.some((c) => c.slug === slug || c.name.toLowerCase() === name.toLowerCase())) return { ok: false, error: `There is already a category called “${name}”.` };
  // categories and curated collections share the /collections/<name> addresses
  if ((await readCollections()).some((c) => c.slug === slug)) return { ok: false, error: `“${name}” is already used by a curated collection. Choose another name.` };
  const entry: Category = { slug, name, singular: name, intro: intro || `Discover our ${name.toLowerCase()}.` };
  await writeCategories([...list, entry]);
  publish(slug);
  return { ok: true };
}

export async function updateCategory(input: { slug: string; name: string; intro?: string }): Promise<CategoryResult> {
  await requireAdmin();
  const name = clean(input.name, 40);
  const intro = clean(input.intro, 300);
  if (name.length < 2) return { ok: false, error: "Give the category a name (at least 2 characters)." };
  const list = await readCategories();
  const current = list.find((c) => c.slug === input.slug);
  if (!current) return { ok: false, error: "This category no longer exists." };
  if (list.some((c) => c.slug !== input.slug && c.name.toLowerCase() === name.toLowerCase())) return { ok: false, error: `There is already a category called “${name}”.` };
  // the web address stays the same, so links to the category keep working
  await writeCategories(list.map((c) => (c.slug === input.slug ? { ...c, name, singular: c.singular === c.name ? name : c.singular, intro: intro || c.intro } : c)));
  publish(input.slug);
  return { ok: true };
}

export async function moveCategory(slug: string, direction: -1 | 1): Promise<CategoryResult> {
  await requireAdmin();
  const list = await readCategories();
  const i = list.findIndex((c) => c.slug === slug);
  const j = i + direction;
  if (i < 0 || j < 0 || j >= list.length) return { ok: true };
  const next = [...list];
  [next[i], next[j]] = [next[j], next[i]];
  await writeCategories(next);
  publish(slug);
  return { ok: true };
}

/**
 * Remove a category. Its products (public, private and hidden ones) are first moved to `moveTo`, so no piece
 * is ever left without a category. A category with products can't be removed without choosing where they go.
 */
export async function removeCategory(input: { slug: string; moveTo?: string }): Promise<CategoryResult> {
  await requireAdmin();
  const list = await readCategories();
  if (!list.some((c) => c.slug === input.slug)) return { ok: true };
  if (list.length <= 1) return { ok: false, error: "The store needs at least one category." };
  const pieces = await productsIn(input.slug);
  if (pieces.length) {
    const target = list.find((c) => c.slug === input.moveTo && c.slug !== input.slug);
    if (!target) return { ok: false, error: `Choose a category for the ${pieces.length} piece${pieces.length === 1 ? "" : "s"} in this category first.` };
    for (const row of pieces) await saveProduct({ ...row.product, category: target.slug });
  }
  await writeCategories(list.filter((c) => c.slug !== input.slug));
  publish(input.slug, pieces.length > 0);
  return { ok: true };
}

/**
 * Set a category's cover photo (an image uploaded on the Categories page), or with `key: null` go back to the
 * default: the built-in cover for the starting categories, otherwise the photo of the category's first piece.
 */
export async function setCategoryCover(slug: string, key: string | null): Promise<CategoryResult> {
  await requireAdmin();
  const list = await readCategories();
  if (!list.some((c) => c.slug === slug)) return { ok: false, error: "This category no longer exists." };
  if (key !== null) {
    const id = /^uploads\/(m[a-f0-9]{16})$/.exec(key)?.[1];
    if (!id || !(await getMediaState(id))) return { ok: false, error: "That photo couldn\u2019t be found. Please upload it again." };
  }
  const fallback = DEFAULT_CATEGORIES.find((c) => c.slug === slug)?.media;
  await writeCategories(
    list.map((c) => {
      if (c.slug !== slug) return c;
      const media = key ?? fallback;
      const next: Category = { ...c, media };
      if (!media) delete next.media;
      return next;
    }),
  );
  publish(slug);
  return { ok: true };
}
