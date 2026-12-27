import type { Metadata } from "next";
import { connection } from "next/server";
import { PageHeader } from "@/components/admin/ui";
import { HeroSettings } from "@/components/admin/HeroSettings";
import { RateSettings } from "@/components/admin/RateSettings";
import { GiftEditSettings } from "@/components/admin/GiftEditSettings";
import { parseGiftEdit } from "@/lib/data/gift-edit";
import { HomeCollectionsSettings } from "@/components/admin/HomeCollectionsSettings";
import { parseHomeCollections } from "@/lib/data/home-collections";
import { readCategories } from "@/lib/repo/categories";
import { getCatalogue } from "@/lib/data/store-catalogue";
import { categoryCover } from "@/lib/data/categories";
import { getSettings } from "@/lib/repo/settings";
import { DEFAULT_NGN_PER_USD } from "@/lib/config/store";

export const instant = false;
export const metadata: Metadata = { title: "Store settings" };

export default async function SettingsPage() {
  await connection();
  const [s, categories, products] = await Promise.all([getSettings(["heroDesktop", "heroMobile", "ngnPerUsd", "giftEdit", "homeCollections"]), readCategories(), getCatalogue()]);
  // the homepage collections tiles: every category except gold bars (which have their own section)
  const tiles = categories.filter((c) => c.slug !== "gold-bars").map((c) => ({ slug: c.slug, name: c.name, cover: categoryCover(c, products) }));
  const rate = Number(s.ngnPerUsd) > 0 ? Number(s.ngnPerUsd) : DEFAULT_NGN_PER_USD;
  return (
    <>
      <PageHeader title="Store settings" subtitle="Exchange rate and homepage pictures and words — changes are published immediately." />
      <div className="mb-8 max-w-3xl">
        <RateSettings rate={rate} />
      </div>
      <h2 className="mb-4 text-[0.68rem] font-semibold uppercase tracking-[0.18em] text-stone">Homepage hero</h2>
      <p className="mb-4 max-w-2xl text-sm text-stone">By default the homepage shows the LA Luxury Gold campaign image. Upload a photo — for example a campaign shot of a model wearing your pieces — to show it instead.</p>
      <HeroSettings desktop={s.heroDesktop || undefined} mobile={s.heroMobile || undefined} />
      <p className="mt-6 max-w-2xl text-xs leading-relaxed text-stone">
        A soft dark gradient is applied on the left (desktop) and bottom (phones) so the headline stays readable on any photo. JPG, PNG, WebP or AVIF up to 15 MB —
        large photos are resized automatically.
      </p>
      <h2 className="mb-4 mt-12 text-[0.68rem] font-semibold uppercase tracking-[0.18em] text-stone">Homepage — the collections</h2>
      <p className="mb-4 max-w-2xl text-sm text-stone">The photo tiles under the new arrivals, one per category.</p>
      <HomeCollectionsSettings initial={parseHomeCollections(s.homeCollections)} tiles={tiles} />
      <h2 className="mb-4 mt-12 text-[0.68rem] font-semibold uppercase tracking-[0.18em] text-stone">Homepage — the gift edit</h2>
      <p className="mb-4 max-w-2xl text-sm text-stone">
        The section with the large gifting photo and the jewellery sets photo, further down the homepage. Change the words and photos, then save. The two product photos beside it are chosen
        automatically from your gifting collection.
      </p>
      <GiftEditSettings initial={parseGiftEdit(s.giftEdit)} />
    </>
  );
}
