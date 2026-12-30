/** A piece as the on-model photo needs it: its name and category (slug and name, e.g. "rings" / "Rings"). */
export interface OnModelPiece {
  name: string;
  category: string;
  categoryName: string;
}

/** Gold bars and coins are not worn, so they get no on-model photo. */
export function isWearable(p: OnModelPiece) {
  return p.category !== "gold-bars" && !/\b(bar|bars|coin|coins|ingot)\b/i.test(`${p.categoryName} ${p.name}`);
}
