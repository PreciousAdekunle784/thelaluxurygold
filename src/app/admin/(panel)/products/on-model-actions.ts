"use server";

import { revalidateTag, updateTag } from "next/cache";
import { requireAdmin } from "@/lib/auth/admin";
import { CATALOGUE_TAG } from "@/lib/data/store-catalogue";
import { getProductRow, saveProduct } from "@/lib/repo/products";
import { readCategories } from "@/lib/repo/categories";
import { saveMedia } from "@/lib/repo/misc";
import { createOnModelPhoto, isWearable } from "@/lib/server/ai-on-model";
import { imageForAnalysis, processUpload } from "@/lib/server/images";
import { photoFor } from "@/lib/server/product-photo";
import { WATERMARK_REVISION } from "@/lib/watermark/revision";

export type OnModelActionResult = { ok: true; key: string | null } | { ok: false; error: string; reason?: "unavailable" | "billing" | "busy" | "declined" | "failed" | "skip" };

function refreshStore() {
  updateTag(CATALOGUE_TAG);
  revalidateTag(CATALOGUE_TAG, { expire: 0 });
}

const validId = (id: unknown): id is string => typeof id === "string" && /^[\w-]{1,80}$/.test(id);

/**
 * Create (or create again) the AI picture of a product worn by a model, from its main photo, and publish it.
 * The picture gets the LA Luxury Gold watermark like every product photo.
 */
export async function createOnModelAction(id: unknown): Promise<OnModelActionResult> {
  await requireAdmin();
  if (!validId(id)) return { ok: false, error: "This product no longer exists.", reason: "skip" };
  const row = await getProductRow(id);
  if (!row) return { ok: false, error: "This product no longer exists.", reason: "skip" };
  const p = row.product;
  const categoryName = (await readCategories()).find((c) => c.slug === p.category)?.name ?? p.category;
  const piece = { name: p.name, category: p.category, categoryName };
  if (!isWearable(piece)) return { ok: false, error: "Gold bars and coins aren\u2019t worn, so they don\u2019t get an on-model photo.", reason: "skip" };
  if (!p.images[0]) return { ok: false, error: "Add a product photo first.", reason: "skip" };

  const photo = await photoFor(p.images[0].media);
  if (!photo) return { ok: false, error: "The product\u2019s main photo couldn\u2019t be found.", reason: "skip" };
  let jpeg: Buffer;
  try {
    jpeg = await imageForAnalysis(photo);
  } catch {
    return { ok: false, error: "The product\u2019s main photo couldn\u2019t be read.", reason: "skip" };
  }

  const result = await createOnModelPhoto(jpeg, piece);
  if (!result.ok) return { ok: false, error: result.message, reason: result.reason };

  let key: string;
  try {
    const img = await processUpload(result.image, { watermark: true });
    const mediaId = await saveMedia({
      bytes: img.data,
      contentType: "image/webp",
      width: img.width,
      height: img.height,
      purpose: "product",
      watermark: img.watermarked ? WATERMARK_REVISION : null,
      original: { bytes: result.image, contentType: result.mimeType, filename: `on-model-${p.slug}` },
    });
    key = `uploads/${mediaId}`;
  } catch (err) {
    console.error("[on-model] could not store the picture", err);
    return { ok: false, error: "The picture was created but couldn\u2019t be saved. Please try again.", reason: "failed" };
  }

  // the product may have been edited meanwhile: change only the on-model photo of its latest version
  const latest = await getProductRow(id);
  if (!latest) return { ok: false, error: "This product was deleted meanwhile.", reason: "skip" };
  await saveProduct({ ...latest.product, onModel: key });
  refreshStore();
  return { ok: true, key };
}

/** Take the on-model photo off a product (the shop goes back to showing its second photo on hover). */
export async function removeOnModelAction(id: unknown): Promise<OnModelActionResult> {
  await requireAdmin();
  if (!validId(id)) return { ok: false, error: "This product no longer exists." };
  const row = await getProductRow(id);
  if (!row) return { ok: false, error: "This product no longer exists." };
  const next = { ...row.product };
  delete next.onModel;
  await saveProduct(next);
  refreshStore();
  return { ok: true, key: null };
}
