import { categoryHref } from "@/lib/data/categories";
import type { Category, Collection } from "@/lib/data/types";

export const mainNav: { label: string; href: string; menu?: "shop" | "collections" }[] = [
  { label: "Shop", href: "/shop", menu: "shop" },
  { label: "New Arrivals", href: "/new-arrivals" },
  { label: "Collections", href: "/collections", menu: "collections" },
  { label: "Fine Jewellery", href: "/fine-jewellery" },
  { label: "Gold Bars", href: "/gold-bars" },
  { label: "Our Story", href: "/about" },
];

/** Menu links for the store's categories (managed in Admin → Categories), plus "Shop all". */
export function categoryLinks(list: Category[]) {
  return [...list.map((c) => ({ label: c.name, href: categoryHref(c.slug) })), { label: "Shop all", href: "/shop" }];
}

export const shopMenu = {
  purity: ["18K", "21K", "22K", "24K"].map((p) => ({ label: `${p} gold`, href: `/shop?purity=${p}` })),
};

/** The shop menu's "Discover" links; the gift collection is listed while it exists (Admin → Collections). */
export function discoverLinks(collections: Collection[]) {
  const gifts = collections.find((c) => c.slug === "gifting");
  return [
    { label: "New arrivals", href: "/new-arrivals" },
    { label: "Fine jewellery", href: "/fine-jewellery" },
    { label: "Most loved", href: "/shop?sort=popular" },
    ...(gifts ? [{ label: gifts.name, href: "/collections/gifting" }] : []),
    { label: "Wishlist", href: "/wishlist" },
  ];
}

/** Menu links for the curated collections (managed in Admin → Collections). */
export function collectionLinks(collections: Collection[]) {
  return collections.map((c) => ({ label: c.name, href: `/collections/${c.slug}`, intro: c.intro }));
}

export const footerNav = {
  service: [
    { label: "Contact us", href: "/contact" },
    { label: "Shipping & delivery", href: "/shipping" },
    { label: "Frequently asked questions", href: "/faq" },
    { label: "Track your order", href: "/account" },
  ],
  house: [
    { label: "Our story", href: "/about" },
    { label: "New arrivals", href: "/new-arrivals" },
    { label: "Collections", href: "/collections" },
    { label: "Gold Bars", href: "/gold-bars" },
  ],
  legal: [
    { label: "Privacy policy", href: "/privacy" },
    { label: "Terms & conditions", href: "/terms" },
  ],
};
