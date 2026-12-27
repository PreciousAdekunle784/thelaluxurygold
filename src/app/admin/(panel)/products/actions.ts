"use server";

import { updateTag, revalidateTag } from "next/cache";
import { imageForAnalysis, processUpload, sniffImageType, UnreadableImageError, WatermarkError } from "@/lib/server/images";
import { KIND_CATEGORY, KIND_LABEL, PIECE_KINDS, suggestProductName, type PieceKind } from "@/lib/server/ai-naming";
import { listProductRows } from "@/lib/repo/products";
import { headers } from "next/headers";
import { media } from "@/lib/data/media";
import { ensureWatermarked, uploadIds } from "@/lib/server/media-watermark";
import { WATERMARK_REVISION } from "@/lib/watermark/revision";
import { requireAdmin } from "@/lib/auth/admin";
import { CATALOGUE_TAG } from "@/lib/data/store-catalogue";
import { deleteProduct, deleteProducts, getProductRow, saveProduct, setArchived, setArchivedMany, slugTaken } from "@/lib/repo/products";
import { getMedia, getMediaOriginal, saveMedia, saveUploadChunk, takeUploadChunks } from "@/lib/repo/misc";
import { builtInMediaKeys } from "@/lib/data/media";
import { purities } from "@/lib/data/categories";
import { readCollections } from "@/lib/repo/collections";
import { readCategories } from "@/lib/repo/categories";
import { newId } from "@/lib/db/client";
import type { Availability, Product, ProductVariant } from "@/lib/data/types";

const availability: Availability[] = ["in_stock", "low_stock", "made_to_order", "sold_out", "out_of_stock"];
const variantNames: ProductVariant["name"][] = ["Ring size", "Chain length", "Bracelet size", "Weight"];

export type SaveResult = { ok: true; id: string; slug: string } | { ok: false; error: string; fields?: Record<string, string> };

/** Refresh the cached catalogue (store pages are rendered per visit, so the next visitor sees the change). */
function refreshStore(_slug?: string) {
  void _slug;
  updateTag(CATALOGUE_TAG);
  revalidateTag(CATALOGUE_TAG, { expire: 0 }); // no stale-while-revalidate: hidden/deleted products go at once
}

/** `hidden`: a NEW product is created hidden from the store (bulk upload: published after review). */
export async function saveProductAction(input: Product, opts: { hidden?: boolean } = {}): Promise<SaveResult> {
  await requireAdmin();
  const f: Record<string, string> = {};
  const str = (v: unknown, n = 300) => (typeof v === "string" ? v.trim().slice(0, n) : "");

  const name = str(input.name, 120);
  const slug = str(input.slug, 120).toLowerCase();
  if (!name) f.name = "Name is required.";
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug)) f.slug = "Use lowercase letters, numbers and hyphens only.";
  if (!(await readCategories()).some((c) => c.slug === input.category)) f.category = "Choose a category.";
  const purity = input.purity ? input.purity : null; // "None": no purity is shown for the piece
  if (purity !== null && !purities.includes(purity)) f.purity = "Choose a gold purity, or None.";
  if (!availability.includes(input.availability)) f.availability = "Choose availability.";
  const price = input.price == null || (input.price as unknown) === "" ? null : Math.round(Number(input.price));
  if (price != null && (!Number.isFinite(price) || price < 0)) f.price = "Enter a valid price, or leave empty for price on request.";
  const weight = input.weightGrams == null || (input.weightGrams as unknown) === "" ? undefined : Number(input.weightGrams);
  if (weight != null && (!Number.isFinite(weight) || weight <= 0)) f.weightGrams = "Enter a valid weight in grams.";
  const images = (input.images ?? [])
    .map((i) => ({ media: str(i.media, 120), alt: str(i.alt, 200) || name }))
    .filter((i) => builtInMediaKeys.includes(i.media) || /^uploads\/m[a-f0-9]{16}$/.test(i.media));
  if (!images.length) f.images = "Add at least one image.";
  const id = /^[\w-]{3,60}$/.test(input.id ?? "") ? input.id : newId("p-");
  if (!f.slug && (await slugTaken(slug, id))) f.slug = "Another product already uses this web address.";
  if (Object.keys(f).length) return { ok: false, error: "Please check the highlighted fields.", fields: f };

  // Every uploaded image is published watermarked. Images uploaded before watermarking existed (or picked
  // from the library) are watermarked now, from their preserved originals; if that fails, nothing is published.
  const marks = await Promise.allSettled(uploadIds(images).map((m) => ensureWatermarked(m)));
  if (marks.some((r) => r.status === "fulfilled" && !r.value))
    return { ok: false, error: "One of the images no longer exists. Remove it and upload it again.", fields: { images: "An image is missing." } };
  if (marks.some((r) => r.status === "rejected")) {
    console.error("[watermark]", marks.filter((r) => r.status === "rejected").map((r) => (r as PromiseRejectedResult).reason));
    return { ok: false, error: "The LA Luxury Gold watermark couldn\u2019t be added to one of the images, so nothing was published. Please try again.", fields: { images: "Watermarking failed." } };
  }

  const [existing, collectionList] = await Promise.all([getProductRow(id), readCollections()]);
  const product: Product = {
    id,
    slug,
    name,
    category: input.category,
    collections: (input.collections ?? []).filter((c) => collectionList.some((x) => x.slug === c)),
    purity,
    // how many are left: only with "Only … left", a whole number from 1 to 5
    ...(input.availability === "low_stock" && Number.isInteger(Number(input.stockLeft)) && Number(input.stockLeft) >= 1 && Number(input.stockLeft) <= 5 ? { stockLeft: Number(input.stockLeft) } : {}),
    weightGrams: weight,
    price: price,
    availability: input.availability,
    tagline: str(input.tagline, 240),
    description: (input.description ?? []).map((d) => str(d, 2000)).filter(Boolean),
    specs: (input.specs ?? []).map((s) => ({ label: str(s.label, 80), value: str(s.value, 200) })).filter((s) => s.label && s.value),
    variants: (input.variants ?? [])
      .filter((v) => variantNames.includes(v.name))
      .map((v) => ({ name: v.name, options: (v.options ?? []).map((o) => ({ value: str(o.value, 40), ...(o.priceDelta ? { priceDelta: Math.round(Number(o.priceDelta)) || 0 } : {}), ...(o.available === false ? { available: false } : {}) })).filter((o) => o.value) }))
      .filter((v) => v.options.length),
    images,
    createdAt: existing?.product.createdAt ?? new Date().toISOString().slice(0, 10),
    popularity: Number.isFinite(Number(input.popularity)) ? Number(input.popularity) : 50,
    featured: !!input.featured,
    isNew: !!input.isNew,
    illustrativeImages: !!input.illustrativeImages,
    private: !!input.private,
  };
  if (!product.variants?.length) delete product.variants;
  await saveProduct(product);
  if (!existing && opts.hidden) await setArchived(id, true); // before the store refresh, so it never shows
  refreshStore(existing && existing.product.slug !== slug ? existing.product.slug : slug);
  return { ok: true, id, slug };
}

export async function setArchivedAction(id: string, archived: boolean) {
  await requireAdmin();
  const row = await getProductRow(id);
  await setArchived(id, archived);
  refreshStore(row?.product.slug);
}

export async function deleteProductAction(id: string) {
  await requireAdmin();
  const row = await getProductRow(id);
  await deleteProduct(id);
  refreshStore(row?.product.slug);
}

/** Most products one bulk action may change (the whole catalogue is a few hundred). */
const MAX_BULK = 1000;

type BulkResult = { ok: true; count: number } | { ok: false; error: string };

/** The product ids of a bulk request, checked; a string is an error message. */
function bulkIds(ids: unknown): string[] | string {
  const list = Array.isArray(ids) ? [...new Set(ids.filter((v): v is string => typeof v === "string" && /^[\w-]{1,80}$/.test(v)))] : [];
  if (!list.length) return "Select at least one product.";
  if (list.length > MAX_BULK) return `Choose at most ${MAX_BULK} products at a time.`;
  return list;
}

export async function deleteProductsAction(ids: unknown): Promise<BulkResult> {
  await requireAdmin();
  const list = bulkIds(ids);
  if (typeof list === "string") return { ok: false, error: list };
  const deleted = await deleteProducts(list);
  refreshStore();
  return { ok: true, count: deleted.length };
}

/** Hide several products from the store (archived = true), or show them again. */
export async function setArchivedManyAction(ids: unknown, archived: boolean): Promise<BulkResult> {
  await requireAdmin();
  const list = bulkIds(ids);
  if (typeof list === "string") return { ok: false, error: list };
  const changed = await setArchivedMany(list, archived === true);
  refreshStore();
  return { ok: true, count: changed.length };
}

type UploadResult = { ok: true; key: string } | { ok: false; error: string };

/** Largest file accepted (in pieces); bigger than any phone or camera JPEG/HEIC, and most TIFFs. */
const MAX_UPLOAD_BYTES = 100 * 1024 * 1024;
const MAX_CHUNK_BYTES = 4 * 1024 * 1024;

/**
 * Store an upload: the original file exactly as received, plus the image the site shows. Product images
 * (everything except the homepage hero) get the LA Luxury Gold watermark in their pixels; if that fails the
 * upload is refused rather than stored without it.
 */
async function storeUpload(bytes: Buffer, purposeField: FormDataEntryValue | null, name: string): Promise<UploadResult> {
  const purpose = purposeField === "hero" ? "hero" : "product";
  try {
    const img = await processUpload(bytes, { large: purpose === "hero", watermark: purpose === "product" });
    const id = await saveMedia({
      bytes: img.data,
      contentType: "image/webp",
      width: img.width,
      height: img.height,
      purpose,
      watermark: img.watermarked ? WATERMARK_REVISION : null,
      original: { bytes, contentType: sniffImageType(bytes), filename: name },
    });
    return { ok: true, key: `uploads/${id}` };
  } catch (err) {
    if (err instanceof WatermarkError) {
      console.error("[upload] watermark failed", err);
      return { ok: false, error: `The LA Luxury Gold watermark couldn\u2019t be added to \u201c${name.slice(0, 80) || "this image"}\u201d, so it wasn\u2019t uploaded. Please try again.` };
    }
    if (!(err instanceof UnreadableImageError)) console.error("[upload]", err);
    const label = name ? `\u201c${name.slice(0, 80)}\u201d` : "That file";
    return { ok: false, error: `${label} couldn\u2019t be read as a picture. If it opens on your device, export or screenshot it as a JPG or PNG and try again.` };
  }
}

/** Upload one picture (any format) in a single request. The admin page uses this for files under ~3.5 MB. */
export async function uploadImageAction(form: FormData): Promise<UploadResult> {
  await requireAdmin();
  const file = form.get("file");
  if (!(file instanceof Blob) || !file.size) return { ok: false, error: "Choose an image to upload." };
  if (file.size > MAX_UPLOAD_BYTES) return { ok: false, error: "Images must be under 100 MB." };
  return storeUpload(Buffer.from(await file.arrayBuffer()), form.get("purpose"), String(form.get("name") ?? ""));
}

/**
 * Upload a large picture in pieces (hosting platforms cap a single request at ~4.5 MB). Pieces are sent in
 * order; the last one joins them, converts the picture and returns its key. Unfinished uploads expire after an hour.
 */
export async function uploadImageChunkAction(form: FormData): Promise<UploadResult | { ok: true; key: null }> {
  await requireAdmin();
  const uploadId = String(form.get("uploadId") ?? "");
  const index = Number(form.get("index"));
  const total = Number(form.get("total"));
  const chunk = form.get("chunk");
  if (!/^[a-f0-9]{32}$/.test(uploadId) || !Number.isInteger(index) || !Number.isInteger(total) || total < 1 || index < 0 || index >= total)
    return { ok: false, error: "Upload failed. Please try again." };
  if (total * MAX_CHUNK_BYTES > MAX_UPLOAD_BYTES + MAX_CHUNK_BYTES) return { ok: false, error: "Images must be under 100 MB." };
  if (!(chunk instanceof Blob) || !chunk.size || chunk.size > MAX_CHUNK_BYTES) return { ok: false, error: "Upload failed. Please try again." };
  await saveUploadChunk(uploadId, index, Buffer.from(await chunk.arrayBuffer()));
  if (index < total - 1) return { ok: true, key: null };
  const parts = await takeUploadChunks(uploadId);
  if (parts.length !== total) return { ok: false, error: "Part of the upload went missing. Please try again." };
  return storeUpload(Buffer.concat(parts), form.get("purpose"), String(form.get("name") ?? ""));
}

// ---------------------------------------------------------------- AI name suggestions

export type NameSuggestionResult =
  | { ok: true; name: string; kind: PieceKind; kindLabel: string; category: Product["category"] | null; features: string }
  | { ok: false; error: string; unavailable?: boolean };

/** The photo to analyse: an upload's ORIGINAL (no watermark), or a built-in product photo. */
async function photoFor(key: string): Promise<Buffer | null> {
  const upload = /^uploads\/(m[a-f0-9]{16})$/.exec(key);
  if (upload) {
    const original = await getMediaOriginal(upload[1]);
    if (original) return original.bytes;
    const served = await getMedia(upload[1]); // uploads from before originals were kept
    return served?.bytes ?? null;
  }
  if (!builtInMediaKeys.includes(key)) return null;
  // Built-in photos are static files served by the site itself.
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host");
  if (!host) return null;
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") || host.startsWith("127.") ? "http" : "https");
  const res = await fetch(`${proto}://${host}${media(key).src}`, { cache: "no-store" }).catch(() => null);
  return res?.ok ? Buffer.from(await res.arrayBuffer()) : null;
}

/**
 * Suggest a product name from the product's main photo. Only a suggestion: nothing is saved here, and the
 * product form only uses it when the admin approves it.
 *  - `previous`: names already suggested in this form session (never suggested again).
 *  - `kind`: the type of piece found earlier, kept when regenerating.
 */
export async function suggestNameAction(input: { media: string; previous?: string[]; kind?: string }): Promise<NameSuggestionResult> {
  await requireAdmin();
  const key = String(input.media ?? "").slice(0, 120);
  const previous = (Array.isArray(input.previous) ? input.previous : []).map((n) => String(n).trim().slice(0, 40)).filter(Boolean).slice(-500); // a whole bulk batch, not just the last few
  const kind = PIECE_KINDS.includes(input.kind as PieceKind) ? (input.kind as PieceKind) : undefined;

  const photo = await photoFor(key);
  if (!photo) return { ok: false, error: "That image couldn\u2019t be found. Upload it again, or type the name yourself." };
  let jpeg: Buffer;
  try {
    jpeg = await imageForAnalysis(photo);
  } catch {
    return { ok: false, error: "That image couldn\u2019t be read for a name suggestion. Type the name yourself." };
  }
  // Existing product names are avoided too, so a suggestion never clashes with another product.
  const existing = (await listProductRows({ includeArchived: true, visibility: "all" })).map((r) => r.product.name);
  const result = await suggestProductName(jpeg, { avoid: [...previous, ...existing], kind });
  if (!result.ok) return { ok: false, error: result.message, unavailable: result.reason === "unavailable" };
  return { ok: true, name: result.name, kind: result.kind, kindLabel: KIND_LABEL[result.kind], category: KIND_CATEGORY[result.kind], features: result.features };
}
