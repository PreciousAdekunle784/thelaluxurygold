"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ArrowDown, ArrowUp, Loader2, Pencil, Plus, Trash2 } from "lucide-react";
import type { Category } from "@/lib/data/types";
import { categoryHref } from "@/lib/data/categories";
import { addCategory, moveCategory, removeCategory, updateCategory, type CategoryResult } from "@/app/admin/(panel)/categories/actions";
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

function Row({ c, index, total, count, others }: { c: Category; index: number; total: number; count: number; others: Category[] }) {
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
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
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

export function CategoriesManager({ categories, counts }: { categories: Category[]; counts: Record<string, number> }) {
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
          <Row key={c.slug} c={c} index={i} total={categories.length} count={counts[c.slug] ?? 0} others={categories.filter((o) => o.slug !== c.slug)} />
        ))}
      </ol>
      <p className="text-xs text-stone">The order here is the order of the menus and filters on the store. Renaming a category keeps its web address, so existing links keep working.</p>
    </div>
  );
}
