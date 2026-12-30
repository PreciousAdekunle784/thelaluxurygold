import Link from "next/link";
import type { Metadata } from "next";
import { connection } from "next/server";
import { Plus, Upload, Sparkles } from "lucide-react";
import { Card, Empty, PageHeader, Pager, Table, Tabs, adminBtnOutline, adminBtnPrimary } from "@/components/admin/ui";
import { ProductRowActions } from "@/components/admin/ProductRowActions";
import { ProductBulkSelect, SelectPageCheckbox, SelectProductCheckbox } from "@/components/admin/ProductBulkSelect";
import Image from "next/image";
import { media } from "@/lib/data/media";
import { listProductRows } from "@/lib/repo/products";
import { stockLabel } from "@/lib/data/catalogue";
import { findCategory } from "@/lib/data/categories";
import { readCategories } from "@/lib/repo/categories";
import { formatMoney } from "@/lib/format";
import { formatDateTime } from "@/lib/time";
import { normalise } from "@/lib/data/catalogue";

/** Products per page: the list shows a page at a time (all ~400 at once made a 2.4 MB page with 370 thumbnails). */
const PAGE_SIZE = 50;

export const instant = false;
export const metadata: Metadata = { title: "Products" };

export default async function ProductsPage({ searchParams }: PageProps<"/admin/products">) {
  await connection();
  const sp = await searchParams;
  const view = sp.view === "archived" ? "archived" : "live";
  const q = typeof sp.q === "string" ? sp.q.trim().slice(0, 80) : "";
  const page = Math.max(1, Math.floor(Number(sp.page)) || 1);
  const [all, categories] = await Promise.all([listProductRows({ includeArchived: true, visibility: "all" }), readCategories()]);
  const terms = normalise(q).split(/\s+/).filter(Boolean);
  const matches = all.filter((r) => {
    if (view === "archived" ? !r.archived : r.archived) return false;
    if (!terms.length) return true;
    const p = r.product;
    const hay = normalise(`${p.name} ${p.slug} ${findCategory(categories, p.category)?.name ?? p.category} ${p.private ? "private" : ""}`);
    return terms.every((t) => hay.includes(t));
  });
  const pages = Math.max(1, Math.ceil(matches.length / PAGE_SIZE));
  const current = Math.min(page, pages);
  const rows = matches.slice((current - 1) * PAGE_SIZE, current * PAGE_SIZE);
  const href = (n: number) => {
    const u = new URLSearchParams();
    if (view === "archived") u.set("view", "archived");
    if (q) u.set("q", q);
    if (n > 1) u.set("page", String(n));
    const s = u.toString();
    return s ? `/admin/products?${s}` : "/admin/products";
  };

  return (
    <>
      <PageHeader
        title="Products"
        subtitle="Changes are published to the store immediately."
        actions={<div className="flex flex-wrap gap-2"><Link href="/admin/products/on-model" className={adminBtnOutline}><Sparkles size={14} /> On-model photos</Link><Link href="/admin/products/bulk" className={adminBtnOutline}><Upload size={14} /> Bulk upload</Link><Link href="/admin/products/new" className={adminBtnPrimary}><Plus size={14} /> New product</Link></div>}
      />
      <Tabs
        active={view}
        items={[
          { key: "live", label: "On the store", count: all.filter((r) => !r.archived).length, href: "/admin/products" },
          { key: "archived", label: "Hidden", count: all.filter((r) => r.archived).length, href: "/admin/products?view=archived" },
        ]}
      />
      <form action="/admin/products" className="mb-4 flex max-w-md gap-2" role="search">
        {view === "archived" && <input type="hidden" name="view" value="archived" />}
        <input type="search" name="q" defaultValue={q} placeholder="Search products by name or category" aria-label="Search products" className="h-10 flex-1 border border-line bg-white px-3 text-sm outline-none focus:border-ink" />
        <button type="submit" className="h-10 border border-line bg-white px-4 text-[0.68rem] font-semibold uppercase tracking-[0.16em] hover:border-ink">Search</button>
      </form>
      <ProductBulkSelect items={matches.map((r) => ({ id: r.product.id, name: r.product.name }))} pageIds={rows.map((r) => r.product.id)} view={view}>
      <Card pad={false}>
        <Table head={[<SelectPageCheckbox key="all" />, "", "Product", "Category", "Purity", "Price", "Availability", "Updated", ""]} empty={!rows.length && <Empty>{q ? `No products match “${q}”.` : view === "archived" ? "No hidden products." : "No products yet — add your first one."}</Empty>}>
          {rows.map(({ product: p, archived, updatedAt }) => (
            <tr key={p.id} className="hover:bg-linen/60">
              <td className="w-10 py-2.5 pl-4 pr-0"><SelectProductCheckbox id={p.id} name={p.name} /></td>
              <td className="w-16 px-4 py-2.5">
                <Link href={`/admin/products/${p.id}`} className="relative block h-16 w-12 overflow-hidden bg-sand">
                  {/* fixed-size thumbnail: 1x/2x sources only (a responsive image listed 16 sizes per row) */}
                  {p.images[0] && <Image src={media(p.images[0].media).src} alt="" width={48} height={64} className="h-16 w-12 object-cover" />}
                </Link>
              </td>
              <td className="px-4 py-2.5">
                <Link href={`/admin/products/${p.id}`} className="font-semibold hover:underline">{p.name}</Link>
                <span className="mt-0.5 flex flex-wrap gap-1.5 text-[0.62rem] font-semibold uppercase tracking-wide text-stone">
                  {p.private && <span className="bg-forest px-1.5 py-0.5 text-ivory">Private</span>}
                  {p.featured && <span className="bg-gold-pale px-1.5 py-0.5 text-ink">Featured</span>}
                  {p.isNew && <span className="bg-sage-mist px-1.5 py-0.5 text-forest">New</span>}
                </span>
              </td>
              <td className="px-4 py-2.5">{findCategory(categories, p.category)?.name ?? p.category}</td>
              <td className="px-4 py-2.5">{p.purity ?? "—"}</td>
              <td className="whitespace-nowrap px-4 py-2.5 tabular-nums">{p.price == null ? "On request" : formatMoney(p.price)}</td>
              <td className="whitespace-nowrap px-4 py-2.5">{stockLabel(p)}</td>
              <td className="whitespace-nowrap px-4 py-2.5 text-xs text-stone">{formatDateTime(updatedAt)}</td>
              <td className="px-4 py-2.5 text-right"><ProductRowActions id={p.id} slug={p.slug} archived={archived} /></td>
            </tr>
          ))}
        </Table>
        <Pager
          page={current}
          hasMore={current < pages}
          href={href}
          prevLabel="← Previous"
          nextLabel="Next →"
          note={`${(current - 1) * PAGE_SIZE + 1}–${(current - 1) * PAGE_SIZE + rows.length} of ${matches.length}${q ? ` matching “${q}”` : ""} · page ${current} of ${pages}`}
        />
      </Card>
      </ProductBulkSelect>
    </>
  );
}
