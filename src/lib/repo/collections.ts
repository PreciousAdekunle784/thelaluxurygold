import "server-only";
import { getSettings, setSetting } from "./settings";
import { parseCollections } from "@/lib/data/categories";
import type { Collection } from "@/lib/data/types";

/** The current curated collections, read straight from the database (the admin always sees the latest). */
export async function readCollections(): Promise<Collection[]> {
  const s = await getSettings(["collections"]);
  return parseCollections(s.collections);
}

export async function writeCollections(list: Collection[]) {
  await setSetting("collections", JSON.stringify(list));
}
