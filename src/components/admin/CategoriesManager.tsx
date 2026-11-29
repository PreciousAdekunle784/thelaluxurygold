"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ArrowDown, ArrowUp, ImageUp, Loader2, Pencil, Plus, RotateCcw, Trash2 } from "lucide-react";
import type { Category } from "@/lib/data/types";
import { categoryHref, DEFAULT_CATEGORIES } from "@/lib/data/categories";
import { MediaImage } from "@/components/ui/MediaImage";
import { IMAGE_ACCEPT, uploadImage } from "./upload-image";
import { addCategory, moveCategory, removeCategory, setCategoryCover, updateCategory, type CategoryResult } from "@/app/admin/(panel)/categories/actions";
import { adminBtnOutline, adminBtnPrimary } from "./ui";

const field = "w-full border border-line bg-white px-3 py-2.5 text-sm outline-none focus:border-ink";
const label = "mb-1.5 block text-[0.62rem] font-semibold uppercase tracking-[0.16em] text-stone";

function useAction() {
  const router = useRouter();
  const [busy, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const run = (fn: () => Promise<CategoryResult>, after?: () => void) =>
    start(async () => {
      setError(null);
      const res = await fn();
      if (!res.ok) return setError(res.error);
      router.refresh();
      after?.();
    });
  return { busy, error, run };
}

function Editor({ initial, submitLabel, onSubmit, onCancel }: { initial: { name: string; intro: string }; submitLabel: string; onSubmit: (d: { name: string; intro: string }) => Promise<CategoryResult>; onCancel?: () => void }) {
  const [d, setD] = useState(initial);
  const { busy, error, run } = useAction();
  return (
    <form
      className="space-y-4 border border-line bg-white p-5"
      onSubmit={(e) => {
        e.preventDefault();
        run(() => onSubmit(d), () => (onCancel ? onCancel() : setD({ name: "", intro: "" })));
      }}
    >
      <div className="grid gap-4 sm:grid-cols-[1fr_2fr]">
        <label className="block">
          <span className={label}>Category name</span>
          <input name="name" maxLength={40} value={d.name} onChange={(e) => setD({ ...d, name: e.target.value })} className={field} placeholder="e.g. Anklets" required />
        </label>
        <label className="block">
          <span className={label}>Short description (optional)</span>
          <input name="intro" maxLength={300} value={d.intro} onChange={(e) => setD({ ...d, intro: e.target.value })} className={field} placeholder="Shown at the top of the category's page" />
        </label>
      </div>
      {error && <p className="text-sm text-burgundy" role="alert">{error}</p>}
      <div className="flex flex-wrap gap-2">
        <button type="submit" disabled={busy} className={adminBtnPrimary}>
          {busy && <Loader2 size={14} className="animate-spin" />} {submitLabel}
        </button>
        {onCancel && (
          <button type="button" onClick={onCancel} className={adminBtnOutline}>
            Cancel
          </button>
        )}
      </div>
    </form>
  );
}

/** The category's cover photo, with upload and reset. */
function Cover({ c, cover }: { c: Category; cover: string }) {
  const input = useRef<HTMLInputElement>(null);
  const { busy, error, run } = useAction();
  const [done, setDone] = useState<string | null>(null);
  const custom = !!c.media && c.media.startsWith("uploads/");
  const builtIn = DEFAULT_CATEGORIES.some((d) => d.slug === c.slug && d.media);
  const upload = (file: File | undefined) => {
    if (!file) return;
    setDone(null);
    run(async () => {
      const res = await uploadImage(file, "hero");
      if (!res.ok) return res;
      return setCategoryCover(c.slug, res.key);
    }, () => setDone("Cover updated on the store."));
  };
  return (
    <div className="w-full shrink-0 sm:w-40" data-testid="category-cover">
      <div className="relative aspect-[3/4] overflow-hidden bg-sand">
        <MediaImage mediaKey={cover} alt={`${c.name} cover`} sizes="160px" className="object-cover" />
        {busy && (
          <span className="absolute inset-0 flex items-center justify-center bg-ink/40 text-ivory">
            <Loader2 size={18} className="animate-spin" />
          </span>
        )}
        <span className="absolute left-2 top-2 bg-ink/70 px-1.5 py-0.5 text-[0.55rem] font-semibold uppercase tracking-wide text-ivory">
          {custom ? "Your photo" : builtIn && c.media ? "Default cover" : "First piece"}
        </span>
      </div>
      <input ref={input} type="file" accept={IMAGE_ACCEPT} className="hidden" aria-label={`Upload a cover photo for ${c.name}`} onChange={(e) => upload(e.target.files?.[0])} />
      <button type="button" disabled={busy} onClick={() => input.current?.click()} className={`${adminBtnOutline} mt-2 w-full`}>
        <ImageUp size={14} /> {custom ? "Change cover" : "Upload cover"}
      </button>
      {custom && (
        <button type="button" disabled={busy} onClick={() => run(() => setCategoryCover(c.slug, null), () => setDone(builtIn ? "Back to the default cover." : "Now using the first piece\u2019s photo."))} className="mt-2 flex w-full items-center justify-center gap-1.5 text-xs text-stone underline underline-offset-4">
          <RotateCcw size={12} /> {builtIn ? "Use the default cover" : "Use the first piece\u2019s photo"}
        </button>
      )}
      {error && <p className="mt-2 text-xs text-burgundy" role="alert">{error}</p>}
      {done && !error && <p className="mt-2 text-xs text-forest">{done}</p>}
    </div>
  );
}

function Row({ c, index, total, count, others, cover }: { c: Category; index: number; total: number; count: number; others: Category[]; cover: string }) {
  const [mode, setMode] = useState<"view" | "edit" | "remove">("view");
  const [moveTo, setMoveTo] = useState("");
  const { busy, error, run } = useAction();

  if (mode === "edit") {
    return (
      <li>
        <Editor initial={{ name: c.name, intro: c.intro }} submitLabel="Save category" onSubmit={(d) => updateCategory({ slug: c.slug, ...d })} onCancel={() => setMode("view")} />
      </li>
    );
  }
  return (
    <li className="border border-line bg-white p-5" data-testid="category-row">
      <div className="flex flex-col gap-5 sm:flex-row sm:items-start">
        <Cover c={c} cover={cover} />
        <div className="flex-1">
          <p className="font-display text-xl">{c.name}</p>
          <p className="mt-1 text-xs text-stone">
            <a href={categoryHref(c.slug)} target="_blank" rel="noreferrer" className="underline underline-offset-4">
              {categoryHref(c.slug)}
            </a>{" "}
            · {count} piece{count === 1 ? "" : "s"}
          </p>
          {c.intro && <p className="mt-2 max-w-2xl text-sm text-stone">{c.intro}</p>}
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" disabled={busy || index === 0} onClick={() => run(() => moveCategory(c.slug, -1))} className={adminBtnOutline} aria-label={`Move ${c.name} up`}>
            <ArrowUp size={14} />
          </button>
          <button type="button" disabled={busy || index === total - 1} onClick={() => run(() => moveCategory(c.slug, 1))} className={adminBtnOutline} aria-label={`Move ${c.name} down`}>
            <ArrowDown size={14} />
          </button>
          <button type="button" disabled={busy} onClick={() => setMode("edit")} className={adminBtnOutline}>
            <Pencil size={14} /> Edit
          </button>
          <button type="button" disabled={busy || total <= 1} onClick={() => setMode(mode === "remove" ? "view" : "remove")} className={`${adminBtnOutline} text-burgundy`}>
            <Trash2 size={14} /> Remove
          </button>
        </div>
      </div>
      {mode === "remove" && (
        <div className="mt-4 border-t border-line pt-4 text-sm">
          {count > 0 ? (
            <label className="block max-w-md">
              <span className={label}>
                Move its {count} piece{count === 1 ? "" : "s"} to
              </span>
              <select value={moveTo} onChange={(e) => setMoveTo(e.target.value)} className={field} aria-label="Move its pieces to">
                <option value="">Choose a category…</option>
                {others.map((o) => (
                  <option key={o.slug} value={o.slug}>
                    {o.name}
                  </option>
                ))}
              </select>
            </label>
          ) : (
            <p className="text-stone">No pieces are in this category.</p>
          )}
          {error && <p className="mt-3 text-burgundy" role="alert">{error}</p>}
          <div className="mt-4 flex flex-wrap gap-2">
            <button type="button" disabled={busy || (count > 0 && !moveTo)} onClick={() => run(() => removeCategory({ slug: c.slug, moveTo: moveTo || undefined }))} className={`${adminBtnPrimary} bg-burgundy`}>
              {busy && <Loader2 size={14} className="animate-spin" />} Remove {c.name}
            </button>
            <button type="button" onClick={() => setMode("view")} className={adminBtnOutline}>
              Cancel
            </button>
          </div>
        </div>
      )}
      {mode === "view" && error && <p className="mt-3 text-sm text-burgundy" role="alert">{error}</p>}
    </li>
  );
}

export function CategoriesManager({ categories, counts, covers }: { categories: Category[]; counts: Record<string, number>; covers: Record<string, string> }) {
  const [adding, setAdding] = useState(false);
  return (
    <div className="max-w-4xl space-y-6">
      {adding ? (
        <Editor initial={{ name: "", intro: "" }} submitLabel="Add category" onSubmit={addCategory} onCancel={() => setAdding(false)} />
      ) : (
        <button type="button" onClick={() => setAdding(true)} className={adminBtnPrimary}>
          <Plus size={14} /> Add a category
        </button>
      )}
      <ol className="space-y-3">
        {categories.map((c, i) => (
          <Row key={c.slug} c={c} index={i} total={categories.length} count={counts[c.slug] ?? 0} others={categories.filter((o) => o.slug !== c.slug)} cover={covers[c.slug] ?? "brand/our-story"} />
        ))}
      </ol>
      <p className="text-xs text-stone">The order here is the order of the menus and filters on the store. Renaming a category keeps its web address, so existing links keep working.</p>
      <p className="text-xs text-stone">Cover photos appear as the banner on the category\u2019s page and as its tile on the homepage and the Collections page. Any picture format works; keep the jewellery near the centre, as the banner is cropped wide and the tiles tall. A category without its own photo shows its first piece.</p>
    </div>
  );
}
