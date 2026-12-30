/** A category's web address (e.g. "rings"). Categories are managed in Admin → Categories, so any slug is possible. */
export type CategorySlug = string;
export type Purity = "18K" | "21K" | "22K" | "24K";
export type Availability = "in_stock" | "low_stock" | "made_to_order" | "sold_out" | "out_of_stock";

export interface ProductImage {
  /** Key in the media registry (src/lib/data/media.ts). */
  media: string;
  alt: string;
}

export interface VariantOption {
  value: string;
  /** Price difference in USD relative to the base price. */
  priceDelta?: number;
  available?: boolean;
}

export interface ProductVariant {
  name: "Ring size" | "Chain length" | "Bracelet size" | "Weight";
  options: VariantOption[];
}

export interface ProductSpec {
  label: string;
  value: string;
}

export interface Product {
  id: string;
  slug: string;
  name: string;
  category: CategorySlug;
  collections: string[];
  /** Gold purity; `null` when none applies or it isn't stated (e.g. watches) — then no purity is shown. */
  purity: Purity | null;
  /** Weight in grams, where known. */
  weightGrams?: number;
  /** Price in US dollars. `null` means price on request. */
  price: number | null;
  compareAt?: number;
  availability: Availability;
  /** With "low_stock": exactly how many are left (1–5), shown as "Only 3 left" and the most one order can take. */
  stockLeft?: number;
  tagline: string;
  description: string[];
  specs: ProductSpec[];
  variants?: ProductVariant[];
  images: ProductImage[];
  createdAt: string;
  /** Relative popularity used for sorting (higher = more popular). */
  popularity: number;
  featured?: boolean;
  isNew?: boolean;
  /** True while the images are studio renders rather than photographs of the piece itself. */
  illustrativeImages?: boolean;
  /** AI picture of the piece worn by a model (media key): shown on hover in the shop and in the product gallery. */
  onModel?: string;
  /** Private Collection only: never listed in the public store; visible to invited customers. */
  private?: boolean;
}

export interface Category {
  slug: CategorySlug;
  name: string;
  singular: string;
  intro: string;
  /** Cover photo (media key). Categories added in the admin have none: the first piece's photo is used. */
  media?: string;
}

/** A curated collection (e.g. The Gift Edit): a hand-picked group of pieces across categories (Admin → Collections). */
export interface Collection {
  slug: string;
  name: string;
  intro: string;
  /** Cover photo (media key). Collections added in the admin may have none: the first piece's photo is used. */
  media?: string;
}
