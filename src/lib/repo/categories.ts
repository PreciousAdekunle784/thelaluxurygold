import "server-only";
import { getSettings, setSetting } from "./settings";
import { parseCategories } from "@/lib/data/categories";
import type { Category } from "@/lib/data/types";

/** The current category list, read straight from the database (the admin always sees the latest). */
export async function readCategories(): Promise<Category[]> {
  const s = await getSettings(["categories"]);
  return parseCategories(s.categories);
}

export async function writeCategories(list: Category[]) {
  await setSetting("categories", JSON.stringify(list));
}
