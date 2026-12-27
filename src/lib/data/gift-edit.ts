/** Words and photos of the homepage "Gift edit" section, editable in Admin → Store settings. */
export interface GiftEditContent {
  /** Small line above the title, e.g. "Gifting". */
  eyebrow: string;
  /** Main title, e.g. "The gift". */
  title: string;
  /** Optional word(s) after the title in the gold script lettering, e.g. "edit". */
  script: string;
  /** Button text, e.g. "Shop gifts". */
  cta: string;
  /** Media key of the large photo. */
  image: string;
  /** Label on the second photo, e.g. "Jewellery sets". */
  setsLabel: string;
  /** Media key of the second photo. */
  setsImage: string;
}

export const GIFT_EDIT_DEFAULTS: GiftEditContent = {
  eyebrow: "Gifting",
  title: "The gift",
  script: "edit",
  cta: "Shop gifts",
  image: "details/premium-packaging",
  setsLabel: "Jewellery sets",
  setsImage: "collections/collection-sets",
};

/** Longest text each field accepts (the layout is designed around short lines). */
export const GIFT_EDIT_LIMITS = { eyebrow: 40, title: 40, script: 30, cta: 30, setsLabel: 40 } as const;

/** A photo the admin uploaded, or one of the site's built-in images. */
export const isGiftEditImage = (key: unknown): key is string =>
  typeof key === "string" && (/^uploads\/m[a-f0-9]{16}$/.test(key) || /^(details|collections|campaign|editorial)\/[a-z0-9-]+$/.test(key));

/** Saved settings merged over the defaults; anything missing or invalid falls back to the default. */
export function parseGiftEdit(raw?: string): GiftEditContent {
  let saved: Record<string, unknown> = {};
  try {
    const v = raw ? JSON.parse(raw) : {};
    if (v && typeof v === "object") saved = v;
  } catch {}
  const text = (k: keyof typeof GIFT_EDIT_LIMITS, allowEmpty = false) => {
    const v = typeof saved[k] === "string" ? (saved[k] as string).trim().slice(0, GIFT_EDIT_LIMITS[k]) : undefined;
    return v === undefined || (!v && !allowEmpty) ? GIFT_EDIT_DEFAULTS[k] : v;
  };
  return {
    eyebrow: text("eyebrow", true),
    title: text("title"),
    script: text("script", true),
    cta: text("cta"),
    image: isGiftEditImage(saved.image) ? saved.image : GIFT_EDIT_DEFAULTS.image,
    setsLabel: text("setsLabel"),
    setsImage: isGiftEditImage(saved.setsImage) ? saved.setsImage : GIFT_EDIT_DEFAULTS.setsImage,
  };
}
