import type { Category, Collection, Product } from "./types";

/**
 * The starting categories. The live list is managed in Admin → Categories and stored in the site settings
 * ("categories"); until it has been changed there, this list is used.
 */
export const DEFAULT_CATEGORIES: Category[] = [
  {
    slug: "rings",
    name: "Rings",
    singular: "Ring",
    intro: "Bands, signets and sculptural domes in 18K to 22K gold — made to be worn every day and kept for a lifetime.",
    media: "collections/collection-rings",
  },
  {
    slug: "necklaces",
    name: "Necklaces",
    singular: "Necklace",
    intro: "Fluid chains and polished pendants, designed to rest beautifully at the neckline alone or layered.",
    media: "collections/collection-necklaces",
  },
  {
    slug: "bracelets",
    name: "Bracelets",
    singular: "Bracelet",
    intro: "Bangles, cuffs and link bracelets with a confident presence on the wrist.",
    media: "collections/collection-bracelets",
  },
  {
    slug: "earrings",
    name: "Earrings",
    singular: "Earrings",
    intro: "From essential hoops to luminous drops — gold that frames the face.",
    media: "collections/collection-earrings",
  },
  {
    slug: "sets",
    name: "Jewellery Sets",
    singular: "Set",
    intro: "Pieces designed to be worn together, presented as one — a considered gift or a complete look.",
    media: "collections/collection-sets",
  },
  {
    slug: "gold-bars",
    name: "Gold Bars",
    singular: "Gold Bar",
    intro: "24K gold bars in a range of weights — a timeless way to own a piece of enduring value.",
    media: "collections/collection-gold-bars",
  },
];

/** The starting curated collections (Admin → Collections can rename, reorder, add and remove them). */
export const DEFAULT_COLLECTIONS: Collection[] = [
  {
    slug: "signature",
    name: "The Signature Edit",
    intro: "Our most distinctive pieces — sculpted silhouettes that define the house of LA Luxury Gold.",
    media: "brand/our-story",
  },
  {
    slug: "everyday-gold",
    name: "Everyday Gold",
    intro: "Refined essentials designed to be worn daily, layered freely and loved for years.",
    media: "products/riviera-cable-chain-2",
  },
  {
    slug: "gifting",
    name: "The Gift Edit",
    intro: "Meaningful pieces for milestones, celebrations and the people who matter most.",
    media: "details/premium-packaging",
  },
  {
    slug: "investment-gold",
    name: "Investment Gold",
    intro: "24K gold bars — minted and cast — for those who wish to own something that lasts.",
    media: "campaign/gold-bars-wide",
  },
];

export const purities = ["18K", "21K", "22K", "24K"] as const;

/** Read the stored collection list (JSON), falling back to the starting collections. An empty list is allowed. */
export function parseCollections(raw?: string | null): Collection[] {
  if (!raw) return DEFAULT_COLLECTIONS;
  try {
    const list = JSON.parse(raw) as unknown;
    if (!Array.isArray(list)) return DEFAULT_COLLECTIONS;
    return list
      .filter((c): c is Collection => !!c && typeof c.slug === "string" && typeof c.name === "string" && /^[a-z0-9-]{1,40}$/.test(c.slug))
      .map((c) => ({ slug: c.slug, name: c.name, intro: typeof c.intro === "string" ? c.intro : "", ...(typeof c.media === "string" && c.media ? { media: c.media } : {}) }));
  } catch {
    return DEFAULT_COLLECTIONS;
  }
}

export function findCollection(list: Collection[], slug: string) {
  return list.find((c) => c.slug === slug);
}

/** A collection's cover: its own photo, else its first public piece's photo. */
export function collectionCover(collection: Collection, products: Product[]) {
  return collection.media ?? products.find((p) => p.collections.includes(collection.slug) && p.images[0])?.images[0].media ?? "brand/our-story";
}

/** Read the stored category list (JSON), falling back to the starting categories. */
export function parseCategories(raw?: string | null): Category[] {
  if (!raw) return DEFAULT_CATEGORIES;
  try {
    const list = JSON.parse(raw) as unknown;
    if (!Array.isArray(list)) return DEFAULT_CATEGORIES;
    const clean = list
      .filter((c): c is Category => !!c && typeof c.slug === "string" && typeof c.name === "string" && /^[a-z0-9-]{1,40}$/.test(c.slug))
      .map((c) => ({ slug: c.slug, name: c.name, singular: typeof c.singular === "string" && c.singular ? c.singular : c.name, intro: typeof c.intro === "string" ? c.intro : "", ...(typeof c.media === "string" && c.media ? { media: c.media } : {}) }));
    return clean.length ? clean : DEFAULT_CATEGORIES;
  } catch {
    return DEFAULT_CATEGORIES;
  }
}

export function findCategory(list: Category[], slug: string) {
  return list.find((c) => c.slug === slug);
}

/** Store page for a category (gold bars have their own page). */
export function categoryHref(slug: string) {
  return slug === "gold-bars" ? "/gold-bars" : `/collections/${slug}`;
}

/** Every category except gold bars (the Fine Jewellery page). */
export function jewellerySlugs(list: Category[]) {
  return list.filter((c) => c.slug !== "gold-bars").map((c) => c.slug);
}

/** Cover photo for a category: its own, else the first piece's photo, else a brand image. */
export function categoryCover(category: Category, products: Product[]) {
  return category.media ?? products.find((p) => p.category === category.slug && p.images[0])?.images[0].media ?? "brand/our-story";
}


