"use server";

import { requireAdmin } from "@/lib/auth/admin";
import { setSetting } from "@/lib/repo/settings";
import { publishSettings } from "@/lib/server/publish-settings";
import { GIFT_EDIT_LIMITS, isGiftEditImage, type GiftEditContent } from "@/lib/data/gift-edit";
import { HOME_COLLECTIONS_LIMITS, type HomeCollectionsContent } from "@/lib/data/home-collections";

/** Save the homepage "The collections" heading and link words. Empty fields fall back to the original words. */
export async function setHomeCollections(input: HomeCollectionsContent): Promise<{ ok: true } | { ok: false; error: string }> {
  await requireAdmin();
  const out: Record<string, string> = {};
  for (const [k, max] of Object.entries(HOME_COLLECTIONS_LIMITS)) {
    const v = typeof input?.[k as keyof HomeCollectionsContent] === "string" ? input[k as keyof HomeCollectionsContent].trim() : "";
    if (v.length > max) return { ok: false, error: `Keep that text to ${max} characters or fewer.` };
    out[k] = v;
  }
  await setSetting("homeCollections", JSON.stringify(out));
  publishSettings("/admin/settings");
  return { ok: true };
}

/** Save the homepage "Gift edit" words and photos. Empty title, button or label fall back to the original text. */
export async function setGiftEdit(input: GiftEditContent): Promise<{ ok: true } | { ok: false; error: string }> {
  await requireAdmin();
  const out: Record<string, string> = {};
  for (const [k, max] of Object.entries(GIFT_EDIT_LIMITS)) {
    const v = typeof input?.[k as keyof GiftEditContent] === "string" ? input[k as keyof GiftEditContent].trim() : "";
    if (v.length > max) return { ok: false, error: `Keep that text to ${max} characters or fewer.` };
    out[k] = v;
  }
  if (!isGiftEditImage(input?.image) || !isGiftEditImage(input?.setsImage)) return { ok: false, error: "One of the photos isn't valid. Upload it again." };
  out.image = input.image;
  out.setsImage = input.setsImage;
  await setSetting("giftEdit", JSON.stringify(out));
  publishSettings("/admin/settings");
  return { ok: true };
}

export async function setHeroImage(slot: "heroDesktop" | "heroMobile", key: string | null) {
  await requireAdmin();
  if (slot !== "heroDesktop" && slot !== "heroMobile") throw new Error("Unknown setting");
  if (key !== null && !/^uploads\/m[a-f0-9]{16}$/.test(key) && !/^editorial\/[a-z0-9-]+$/.test(key)) throw new Error("Invalid image");
  await setSetting(slot, key);
  publishSettings("/admin/settings");
}

export async function setNgnRate(rate: number): Promise<{ ok: true } | { ok: false; error: string }> {
  await requireAdmin();
  const n = Math.round(Number(rate) * 100) / 100;
  if (!Number.isFinite(n) || n < 1 || n > 100_000) return { ok: false, error: "Enter the number of naira per US dollar, e.g. 1550." };
  await setSetting("ngnPerUsd", String(n));
  publishSettings("/admin/settings");
  return { ok: true };
}
