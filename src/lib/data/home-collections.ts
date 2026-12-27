/** Words of the homepage "The collections" section, editable in Admin → Store settings. (Each tile's name, photo and
 *  order come from Admin → Categories.) */
export interface HomeCollectionsContent {
  /** Heading before the script word, e.g. "The". */
  title: string;
  /** Heading word(s) in script lettering, e.g. "collections". */
  script: string;
  /** Link to all collections, e.g. "View all". */
  viewAll: string;
  /** Words on each tile, e.g. "Explore collection". */
  explore: string;
}

export const HOME_COLLECTIONS_DEFAULTS: HomeCollectionsContent = { title: "The", script: "collections", viewAll: "View all", explore: "Explore collection" };

export const HOME_COLLECTIONS_LIMITS = { title: 30, script: 30, viewAll: 24, explore: 24 } as const;

/** Saved settings merged over the defaults. The title may be empty (script word only); the others fall back when empty. */
export function parseHomeCollections(raw?: string): HomeCollectionsContent {
  let saved: Record<string, unknown> = {};
  try {
    const v = raw ? JSON.parse(raw) : {};
    if (v && typeof v === "object") saved = v;
  } catch {}
  const text = (k: keyof HomeCollectionsContent, allowEmpty = false) => {
    const v = typeof saved[k] === "string" ? (saved[k] as string).trim().slice(0, HOME_COLLECTIONS_LIMITS[k]) : undefined;
    return v === undefined || (!v && !allowEmpty) ? HOME_COLLECTIONS_DEFAULTS[k] : v;
  };
  const out = { title: text("title", true), script: text("script", true), viewAll: text("viewAll"), explore: text("explore") };
  if (!out.title && !out.script) return { ...out, title: HOME_COLLECTIONS_DEFAULTS.title, script: HOME_COLLECTIONS_DEFAULTS.script };
  return out;
}
