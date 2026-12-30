"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { CheckCircle2, Combine, Loader2, Sparkles, Trash2, Upload } from "lucide-react";
import type { Category, Product } from "@/lib/data/types";
import { purities } from "@/lib/data/categories";
import { media } from "@/lib/data/media";
import { saveProductAction, setArchivedAction, suggestNameAction } from "@/app/admin/(panel)/products/actions";
import { emptyProduct } from "./ProductForm";
import { IMAGE_ACCEPT, uploadImage } from "./upload-image";
import { adminBtnOutline, adminBtnPrimary } from "./ui";

/**
 * Bulk upload: many photos → many products. Each photo becomes a product (photos of the same piece can be
 * combined), named by the AI from its photo, with the batch's shared settings. Nothing is created until
 * "Create products"; by default the new products start hidden, to be published after a check.
 */

type Item = {
  key: number;
  files: string[];
  photos: string[];
  pending: number;
  error?: string;
  name: string;
  nameStatus: "idle" | "loading" | "ready" | "error";
  nameError?: string;
  aiCategory?: string | null;
  features?: string;
  category: string;
  price: string;
  tagline: string;
  selected: boolean;
  created?: { id: string; slug: string };
  createError?: string;
};

const field = "w-full border border-line bg-white px-3 py-2 text-sm outline-none focus:border-ink";
const label = "mb-1.5 block text-[0.62rem] font-semibold uppercase tracking-[0.16em] text-stone";
const AUTO = "__auto__";

function slugify(s: string) {
  return s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
}

const sentence = (s?: string) => {
  const t = (s ?? "").trim().replace(/\.$/, "");
  return t ? `${t[0].toUpperCase()}${t.slice(1)}.` : "";
};

/** Run async jobs with a limited number at once (uploads, AI names). */
function createQueue(limit: number) {
  let running = 0;
  const waiting: (() => Promise<void>)[] = [];
  const pump = () => {
    while (running < limit && waiting.length) {
      const job = waiting.shift()!;
      running++;
      job().finally(() => {
        running--;
        pump();
      });
    }
  };
  return (job: () => Promise<void>) => {
    waiting.push(job);
    pump();
  };
}

export function BulkUpload({ categories, aiAvailable }: { categories: Category[]; aiAvailable: boolean }) {
  const [items, setItems] = useState<Item[]>([]);
  const [category, setCategory] = useState<string>(aiAvailable ? AUTO : (categories[0]?.slug ?? ""));
  const [purity, setPurity] = useState<string>("18K");
  const [availability, setAvailability] = useState("in_stock");
  const [price, setPrice] = useState("");
  const [visibility, setVisibility] = useState<"public" | "private">("public");
  const [hidden, setHidden] = useState(true);
  const [aiNames, setAiNames] = useState(aiAvailable);
  const [creating, setCreating] = useState(false);
  const [done, setDone] = useState<{ ok: number; failed: number } | null>(null);
  const [published, setPublished] = useState<number[]>([]);
  const [publishing, setPublishing] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const nextKey = useRef(1);
  const itemsRef = useRef(items);
  useEffect(() => {
    itemsRef.current = items;
  }, [items]);
  const [uploads] = useState(() => createQueue(3));
  const [namer] = useState(() => createQueue(2));

  const patch = useCallback((key: number, p: Partial<Item> | ((i: Item) => Partial<Item>)) => setItems((list) => list.map((i) => (i.key === key ? { ...i, ...(typeof p === "function" ? p(i) : p) } : i))), []);
  const fallbackCategory = category === AUTO ? (categories[0]?.slug ?? "") : category;

  // names given out in this batch, recorded at once (two suggestions can be in progress at the same time)
  const taken = useRef(new Map<number, string>());
  const inflight = useRef(new Map<number, Promise<unknown>>());
  const gate = useRef<Promise<void>>(Promise.resolve());
  const suggest = useCallback(
    (key: number, photo: string) =>
      namer(async () => {
        patch(key, { nameStatus: "loading", nameError: undefined });
        taken.current.delete(key);
        const others = () => [...new Set([...itemsRef.current.filter((i) => i.key !== key && i.name).map((i) => i.name), ...[...taken.current].filter(([k]) => k !== key).map(([, n]) => n)])];
        const fail = { ok: false as const, error: "No name could be suggested. Type it yourself." };
        const ask = async (alone = false) => {
          if (!alone) await gate.current; // a retry running alone holds new suggestions back
          // only a request actually sent counts as "in progress" (one waiting at the gate must not be waited for)
          const call = suggestNameAction({ media: photo, previous: others() }).catch(() => fail);
          inflight.current.set(key, call);
          try {
            return await call;
          } finally {
            inflight.current.delete(key);
          }
        };
        let res = await ask();
        // A name another piece in this batch got in the meantime (two suggestions run side by side). Retry ALONE:
        // hold back new suggestions, wait for the ones in progress, then ask with every name given out so far.
        const clashes = (r: typeof res) => r.ok && others().some((x) => x.toLowerCase() === r.name.toLowerCase());
        if (clashes(res)) {
          let release = () => {};
          const before = gate.current;
          gate.current = new Promise<void>((r) => (release = r));
          try {
            await before;
            for (let n = 0; n < 3 && clashes(res); n++) {
              await Promise.allSettled([...inflight.current].filter(([k]) => k !== key).map(([, p]) => p));
              res = await ask(true);
            }
          } finally {
            release();
          }
        }
        if (!res.ok) return patch(key, { nameStatus: "error", nameError: res.error });
        if (clashes(res)) return patch(key, { nameStatus: "error", nameError: "Another piece in this batch already has the suggested name. Type a name, or ask again." });
        taken.current.set(key, res.name);
        patch(key, (i) => ({
          nameStatus: "ready",
          name: i.name || res.name,
          aiCategory: res.category,
          features: res.features,
          tagline: i.tagline || sentence(res.features),
          // "chosen from each photo": use the AI's category when the store has it
          ...(category === AUTO && res.category && categories.some((c) => c.slug === res.category) ? { category: res.category } : {}),
        }));
      }),
    [namer, patch, category, categories],
  );

  const addFiles = (files: FileList | null) => {
    if (!files?.length) return;
    setDone(null);
    const list = Array.from(files);
    const added: Item[] = list.map((f) => ({ key: nextKey.current++, files: [f.name], photos: [], pending: 1, name: "", nameStatus: "idle", category: fallbackCategory, price, tagline: "", selected: false }));
    setItems((cur) => [...cur, ...added]);
    added.forEach((item, n) =>
      uploads(async () => {
        const res = await uploadImage(list[n], "product");
        if (!res.ok) return patch(item.key, (i) => ({ pending: i.pending - 1, error: res.error }));
        patch(item.key, (i) => ({ pending: i.pending - 1, photos: [...i.photos, res.key] }));
        if (aiNames) suggest(item.key, res.key);
      }),
    );
    if (input.current) input.current.value = "";
  };

  const selected = items.filter((i) => i.selected && !i.created);
  const combine = () => {
    if (selected.length < 2) return;
    const [first, ...rest] = selected;
    setItems((list) =>
      list
        .filter((i) => !rest.some((r) => r.key === i.key))
        .map((i) =>
          i.key === first.key
            ? { ...i, selected: false, files: [...i.files, ...rest.flatMap((r) => r.files)], photos: [...i.photos, ...rest.flatMap((r) => r.photos)], pending: i.pending + rest.reduce((n, r) => n + r.pending, 0), name: i.name || rest.find((r) => r.name)?.name || "", tagline: i.tagline || rest.find((r) => r.tagline)?.tagline || "" }
            : i,
        ),
    );
  };

  const ready = items.filter((i) => !i.created && i.photos.length && !i.pending && i.name.trim());
  const waiting = items.filter((i) => !i.created && (i.pending || i.nameStatus === "loading"));
  const missingName = items.filter((i) => !i.created && i.photos.length && !i.pending && i.nameStatus !== "loading" && !i.name.trim());

  const create = async () => {
    setCreating(true);
    let ok = 0;
    let failed = 0;
    const [avail, left] = availability.split(":");
    for (const item of ready) {
      const name = item.name.trim();
      const base: Product = {
        ...emptyProduct,
        name,
        slug: slugify(name),
        category: item.category || fallbackCategory,
        purity: (purity || null) as Product["purity"],
        availability: avail as Product["availability"],
        ...(left ? { stockLeft: Number(left) } : {}),
        price: item.price.trim() === "" ? null : Math.round(Number(item.price.replace(/[^\d.]/g, ""))) || null,
        tagline: item.tagline.trim(),
        description: item.features ? [sentence(item.features)] : [],
        specs: [],
        images: item.photos.map((m) => ({ media: m, alt: name })),
        private: visibility === "private",
        isNew: true,
      };
      // a web address already in use gets a number added (aurelia-pendant-2, -3, …)
      let res = await saveProductAction(base, { hidden });
      for (let n = 2; !res.ok && res.fields?.slug && n < 30; n++) res = await saveProductAction({ ...base, slug: `${base.slug}-${n}` }, { hidden });
      if (res.ok) {
        ok++;
        patch(item.key, { created: { id: res.id, slug: res.slug }, createError: undefined, selected: false });
      } else {
        failed++;
        patch(item.key, { createError: Object.values(res.fields ?? {})[0] ?? res.error });
      }
    }
    setCreating(false);
    setDone({ ok, failed });
  };

  // publish just this batch's hidden products (never older hidden ones)
  const toPublish = hidden ? items.filter((i) => i.created && !published.includes(i.key)) : [];
  const publishBatch = async () => {
    setPublishing(true);
    for (const i of toPublish) {
      await setArchivedAction(i.created!.id, false);
      setPublished((p) => [...p, i.key]);
    }
    setPublishing(false);
  };

  const applyPriceToAll = () => setItems((list) => list.map((i) => (i.created ? i : { ...i, price })));

  return (
    <div className="space-y-6">
      <section className="border border-line bg-white p-5">
        <h2 className="mb-4 text-[0.68rem] font-semibold uppercase tracking-[0.18em]">1 · Settings for this batch</h2>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <label className="block">
            <span className={label}>Category</span>
            <select className={field} value={category} onChange={(e) => setCategory(e.target.value)} aria-label="Category for this batch">
              {aiAvailable && <option value={AUTO}>Chosen from each photo (AI)</option>}
              {categories.map((c) => (
                <option key={c.slug} value={c.slug}>
                  {c.name}
                </option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className={label}>Gold purity</span>
            <select className={field} value={purity} onChange={(e) => setPurity(e.target.value)} aria-label="Gold purity for this batch">
              {purities.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
              <option value="">None (not shown)</option>
            </select>
          </label>
          <label className="block">
            <span className={label}>Availability</span>
            <select className={field} value={availability} onChange={(e) => setAvailability(e.target.value)} aria-label="Availability for this batch">
              <option value="in_stock">In stock</option>
              <option value="low_stock">Only a few left</option>
              {[1, 2, 3, 4, 5].map((n) => (
                <option key={n} value={`low_stock:${n}`}>
                  Only {n} left
                </option>
              ))}
              <option value="made_to_order">Made to order</option>
              <option value="sold_out">Sold out</option>
              <option value="out_of_stock">Unavailable</option>
            </select>
          </label>
          <label className="block">
            <span className={label}>Price (USD)</span>
            <div className="flex gap-2">
              <input className={field} inputMode="numeric" value={price} onChange={(e) => setPrice(e.target.value.replace(/[^\d]/g, ""))} placeholder="Price on request" aria-label="Price for this batch" />
              {items.some((i) => !i.created) && (
                <button type="button" onClick={applyPriceToAll} className={`${adminBtnOutline} shrink-0 px-3`}>
                  Apply to all
                </button>
              )}
            </div>
          </label>
          <label className="block">
            <span className={label}>Where</span>
            <select className={field} value={visibility} onChange={(e) => setVisibility(e.target.value as "public" | "private")} aria-label="Public shop or Private Collection">
              <option value="public">Public shop</option>
              <option value="private">Private Collection (invited customers)</option>
            </select>
          </label>
          <label className="block">
            <span className={label}>When</span>
            <select className={field} value={hidden ? "hidden" : "live"} onChange={(e) => setHidden(e.target.value === "hidden")} aria-label="Publish now or keep hidden">
              <option value="hidden">Keep hidden until I publish them</option>
              <option value="live">Publish straight away</option>
            </select>
          </label>
        </div>
        <label className="mt-4 flex items-center gap-3 text-sm">
          <input type="checkbox" className="h-4 w-4" checked={aiNames} disabled={!aiAvailable} onChange={(e) => setAiNames(e.target.checked)} />
          <span>
            <Sparkles size={13} className="mr-1 inline text-champagne" />
            Suggest a name for each piece from its photo {!aiAvailable && <span className="text-stone">(needs an AI key on this site)</span>}
          </span>
        </label>
      </section>

      <section className="border border-line bg-white p-5">
        <h2 className="mb-4 text-[0.68rem] font-semibold uppercase tracking-[0.18em]">2 · Photos</h2>
        <input ref={input} type="file" accept={IMAGE_ACCEPT} multiple className="hidden" aria-label="Choose photos" onChange={(e) => addFiles(e.target.files)} />
        <div className="flex flex-wrap items-center gap-3">
          <button type="button" onClick={() => input.current?.click()} className={adminBtnPrimary}>
            <Upload size={14} /> Choose photos
          </button>
          <p className="text-xs text-stone">Any format, any number. Each photo becomes one product; to put several photos on one product, tick them and choose Combine. Every photo gets the LA LUXURY GOLD watermark.</p>
        </div>
      </section>

      {items.length > 0 && (
        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-[0.68rem] font-semibold uppercase tracking-[0.18em]">3 · Check the products ({items.filter((i) => !i.created).length})</h2>
            <div className="flex flex-wrap gap-2">
              <button type="button" disabled={selected.length < 2} onClick={combine} className={adminBtnOutline}>
                <Combine size={14} /> Combine {selected.length >= 2 ? `${selected.length} into one product` : "selected"}
              </button>
            </div>
          </div>
          <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3" data-testid="bulk-items">
            {items.map((i) => (
              <li key={i.key} className={`border bg-white p-4 ${i.created ? "border-forest/40" : i.selected ? "border-ink" : "border-line"}`} data-testid="bulk-item">
                <div className="flex gap-3">
                  <div className="grid w-24 shrink-0 grid-cols-2 gap-1">
                    {i.photos.map((m, n) => (
                      <Image key={m} src={media(m).src} alt="" width={n === 0 ? 96 : 46} height={n === 0 ? 120 : 58} className={`${n === 0 ? "col-span-2 h-[120px] w-24" : "h-[58px] w-[46px]"} object-cover`} />
                    ))}
                    {i.pending > 0 && (
                      <span className="col-span-2 flex h-[120px] items-center justify-center bg-sand text-stone">
                        <Loader2 size={18} className="animate-spin" />
                      </span>
                    )}
                  </div>
                  <div className="min-w-0 flex-1 space-y-2">
                    {i.created ? (
                      <p className="flex items-start gap-2 text-sm">
                        <CheckCircle2 size={16} className="mt-0.5 shrink-0 text-forest" />
                        <span>
                          <Link href={`/admin/products/${i.created.id}`} className="font-semibold underline underline-offset-4">
                            {i.name}
                          </Link>
                          <span className="block text-xs text-stone">{hidden && !published.includes(i.key) ? "Created, hidden until you publish it" : "Created and live on the store"}</span>
                        </span>
                      </p>
                    ) : (
                      <>
                        <div className="flex items-start justify-between gap-2">
                          <label className="flex items-center gap-2 text-xs text-stone">
                            <input type="checkbox" className="h-4 w-4" checked={i.selected} onChange={(e) => patch(i.key, { selected: e.target.checked })} aria-label={`Select ${i.files[0]}`} />
                            {i.photos.length > 1 ? `${i.photos.length} photos` : i.files[0]}
                          </label>
                          <button type="button" onClick={() => setItems((l) => l.filter((x) => x.key !== i.key))} className="text-stone hover:text-burgundy" aria-label={`Remove ${i.files[0]}`}>
                            <Trash2 size={14} />
                          </button>
                        </div>
                        <div className="relative">
                          <input className={field} value={i.name} onChange={(e) => patch(i.key, { name: e.target.value })} placeholder={i.nameStatus === "loading" ? "Suggesting a name…" : "Product name"} aria-label="Product name" />
                          {i.nameStatus === "loading" && <Loader2 size={14} className="absolute right-2.5 top-2.5 animate-spin text-stone" />}
                        </div>
                        {i.nameStatus === "error" && <p className="text-xs text-burgundy">{i.nameError}</p>}
                        <div className="grid grid-cols-[1fr_7rem] gap-2">
                          <select className={field} value={i.category} onChange={(e) => patch(i.key, { category: e.target.value })} aria-label="Category">
                            {categories.map((c) => (
                              <option key={c.slug} value={c.slug}>
                                {c.name}
                              </option>
                            ))}
                          </select>
                          <input className={field} inputMode="numeric" value={i.price} onChange={(e) => patch(i.key, { price: e.target.value.replace(/[^\d]/g, "") })} placeholder="On request" aria-label="Price (USD)" />
                        </div>
                        <input className={field} value={i.tagline} onChange={(e) => patch(i.key, { tagline: e.target.value })} placeholder="Short tagline (optional)" aria-label="Short tagline" />
                        {i.error && <p className="text-xs text-burgundy">{i.error}</p>}
                        {i.createError && <p className="text-xs text-burgundy">{i.createError}</p>}
                        {aiNames && i.photos[0] && i.nameStatus !== "loading" && (
                          <button type="button" onClick={() => suggest(i.key, i.photos[0])} className="text-xs text-stone underline underline-offset-4">
                            {i.name ? "Suggest another name" : "Suggest a name"}
                          </button>
                        )}
                      </>
                    )}
                  </div>
                </div>
              </li>
            ))}
          </ul>

          <div className="sticky bottom-0 z-10 flex flex-wrap items-center justify-between gap-3 border border-line bg-white/95 p-4 backdrop-blur">
            <p className="text-sm text-stone" aria-live="polite">
              {creating
                ? "Creating products…"
                : done
                  ? `${done.ok} product${done.ok === 1 ? "" : "s"} created${done.failed ? `, ${done.failed} need attention` : ""}.`
                  : `${ready.length} ready${waiting.length ? ` · ${waiting.length} still uploading or being named` : ""}${missingName.length ? ` · ${missingName.length} need a name` : ""}`}
              {done && done.ok > 0 && (
                <>
                  {" "}
                  <Link href={hidden ? "/admin/products?view=archived" : "/admin/products"} className="font-semibold text-ink underline underline-offset-4">
                    {hidden ? "Review and publish them" : "See them in Products"}
                  </Link>
                  {" · "}
                  <Link href="/admin/products/on-model" className="font-semibold text-ink underline underline-offset-4">
                    Create their on-model photos
                  </Link>
                </>
              )}
            </p>
            <div className="flex flex-wrap gap-2">
              {toPublish.length > 0 && !creating && (
                <button type="button" disabled={publishing} onClick={publishBatch} className={adminBtnOutline}>
                  {publishing && <Loader2 size={14} className="animate-spin" />} Publish {toPublish.length === 1 ? "it" : `these ${toPublish.length}`} now
                </button>
              )}
              <button type="button" disabled={creating || !ready.length} onClick={create} className={adminBtnPrimary}>
                {creating && <Loader2 size={14} className="animate-spin" />} Create {ready.length || ""} product{ready.length === 1 ? "" : "s"}
              </button>
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
