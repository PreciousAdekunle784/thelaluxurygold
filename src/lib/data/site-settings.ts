import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { getSettings } from "@/lib/repo/settings";
import { withTimeout } from "@/lib/db/client";
import { DEFAULT_NGN_PER_USD } from "@/lib/config/store";
import { parseTestimonials, type Testimonial } from "./testimonials";
import { DEFAULT_CATEGORIES, DEFAULT_COLLECTIONS, parseCategories, parseCollections } from "./categories";
import { GIFT_EDIT_DEFAULTS, parseGiftEdit, type GiftEditContent } from "./gift-edit";
import { HOME_COLLECTIONS_DEFAULTS, parseHomeCollections, type HomeCollectionsContent } from "./home-collections";
import type { Category, Collection } from "./types";

export const SETTINGS_TAG = "site-settings";

export interface SiteSettings {
  /** Media key for the homepage hero background (desktop / wide screens). */
  heroDesktop?: string;
  /** Media key for the hero on phones (falls back to the desktop image). */
  heroMobile?: string;
  /** Naira per US dollar for the currency switcher (set in Admin → Store settings). */
  ngnPerUsd: number;
  /** Published client testimonials (the homepage section is hidden when empty). */
  testimonials: Testimonial[];
  /** Product categories, in menu order (Admin → Categories). */
  categories: Category[];
  /** Curated collections, in menu order (Admin → Collections). */
  collections: Collection[];
  /** Words and photos of the homepage "Gift edit" section (Admin → Store settings). */
  giftEdit: GiftEditContent;
  /** Words of the homepage "The collections" section (Admin → Store settings). */
  homeCollections: HomeCollectionsContent;
}

function parseRate(v?: string) {
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? n : DEFAULT_NGN_PER_USD;
}

export async function getSiteSettings(): Promise<SiteSettings> {
  "use cache";
  cacheTag(SETTINGS_TAG);
  try {
    const s = await withTimeout(getSettings(["heroDesktop", "heroMobile", "ngnPerUsd", "testimonials", "categories", "collections", "giftEdit", "homeCollections"]), 12_000);
    cacheLife("hours");
    return { heroDesktop: s.heroDesktop || undefined, heroMobile: s.heroMobile || undefined, ngnPerUsd: parseRate(s.ngnPerUsd), testimonials: parseTestimonials(s.testimonials).filter((t) => t.published), categories: parseCategories(s.categories), collections: parseCollections(s.collections), giftEdit: parseGiftEdit(s.giftEdit), homeCollections: parseHomeCollections(s.homeCollections) };
  } catch (err) {
    console.error("[settings] database unavailable, using default hero:", err instanceof Error ? err.message : err);
    cacheLife("minutes");
    return { ngnPerUsd: DEFAULT_NGN_PER_USD, testimonials: [], categories: DEFAULT_CATEGORIES, collections: DEFAULT_COLLECTIONS, giftEdit: GIFT_EDIT_DEFAULTS, homeCollections: HOME_COLLECTIONS_DEFAULTS };
  }
}

/** The store's curated collections, in menu order (cached with the site settings). */
export async function getCollections() {
  return (await getSiteSettings()).collections;
}

/** The store's categories, in menu order (cached with the site settings). */
export async function getCategories() {
  return (await getSiteSettings()).categories;
}
