"use client";

import { createContext, useContext, useEffect, useMemo, useRef, useState, useTransition, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Trash2, X } from "lucide-react";
import { deleteProductsAction } from "@/app/admin/(panel)/products/actions";
import { adminBtn } from "./ui";
import { cx } from "@/lib/format";

type Item = { id: string; name: string };
type Ctx = { selected: Set<string>; toggle: (id: string, on: boolean) => void; setMany: (ids: string[], on: boolean) => void; pageIds: string[] };

const SelectionContext = createContext<Ctx | null>(null);
const useSelection = () => {
  const ctx = useContext(SelectionContext);
  if (!ctx) throw new Error("ProductBulkSelect is missing");
  return ctx;
};

/**
 * Lets the admin tick products in the list and delete them together. `items` are all products matching the current
 * tab and search (every page), so "select all" can reach past the 50 shown; `pageIds` are the ones on this page.
 */
export function ProductBulkSelect({ items, pageIds, children }: { items: Item[]; pageIds: string[]; children: ReactNode }) {
  const [ticked, setSelected] = useState<Set<string>>(() => new Set());
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();
  const router = useRouter();

  // A new search, tab or a deletion changes which products are listed: only ticks that are still listed count.
  const selected = useMemo(() => {
    const listed = new Set(items.map((i) => i.id));
    return new Set([...ticked].filter((id) => listed.has(id)));
  }, [items, ticked]);

  const ctx = useMemo<Ctx>(
    () => ({
      selected,
      pageIds,
      toggle: (id, on) => setSelected((prev) => { const next = new Set(prev); if (on) next.add(id); else next.delete(id); return next; }),
      setMany: (ids, on) => setSelected((prev) => { const next = new Set(prev); for (const id of ids) { if (on) next.add(id); else next.delete(id); } return next; }),
    }),
    [selected, pageIds],
  );

  const count = selected.size;
  const allSelected = count > 0 && count === items.length;
  const pageAllSelected = pageIds.length > 0 && pageIds.every((id) => selected.has(id));

  const remove = () => {
    const chosen = items.filter((i) => selected.has(i.id));
    const names = chosen.slice(0, 5).map((i) => `• ${i.name}`).join("\n");
    const more = chosen.length > 5 ? `\n…and ${chosen.length - 5} more` : "";
    const what = chosen.length === 1 ? "this product" : `these ${chosen.length} products`;
    if (!window.confirm(`Delete ${what} permanently? This can't be undone. Past orders keep their details.\n\n${names}${more}`)) return;
    setMessage(null);
    start(async () => {
      const res = await deleteProductsAction(chosen.map((i) => i.id)).catch(() => ({ ok: false as const, error: "Couldn't delete — please try again." }));
      if (res.ok) {
        setSelected(new Set());
        setMessage({ ok: true, text: `Deleted ${res.deleted} product${res.deleted === 1 ? "" : "s"}.` });
        router.refresh();
      } else {
        setMessage({ ok: false, text: res.error });
      }
    });
  };

  return (
    <SelectionContext.Provider value={ctx}>
      {children}
      {(count > 0 || message) && <div aria-hidden className="h-20" />}
      {(count > 0 || message) && (
        <div className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-white/95 backdrop-blur lg:left-[250px]" role="region" aria-label="Selected products">
          <div className="mx-auto flex max-w-[1400px] flex-wrap items-center justify-between gap-3 px-4 py-3 md:px-8">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
              {count > 0 ? (
                <>
                  <span className="font-semibold">{count} selected</span>
                  {pageAllSelected && !allSelected && (
                    <button type="button" className="underline hover:text-forest" onClick={() => ctx.setMany(items.map((i) => i.id), true)}>
                      Select all {items.length} listed
                    </button>
                  )}
                  <button type="button" className="inline-flex items-center gap-1 text-stone hover:text-ink" onClick={() => setSelected(new Set())}>
                    <X size={13} /> Clear
                  </button>
                </>
              ) : null}
              {message && <span role="status" className={cx(message.ok ? "text-forest" : "text-burgundy")}>{message.text}</span>}
            </div>
            {count > 0 && (
              <button type="button" onClick={remove} disabled={pending} className={cx(adminBtn, "border border-burgundy bg-white text-burgundy hover:bg-burgundy hover:text-ivory")}>
                {pending ? <Loader2 size={14} className="animate-spin" /> : <Trash2 size={14} />} Delete {count === 1 ? "product" : `${count} products`}
              </button>
            )}
          </div>
        </div>
      )}
    </SelectionContext.Provider>
  );
}

/** Ticks or clears every product on this page. */
export function SelectPageCheckbox() {
  const { selected, setMany, pageIds } = useSelection();
  const ref = useRef<HTMLInputElement>(null);
  const on = pageIds.filter((id) => selected.has(id)).length;
  const all = pageIds.length > 0 && on === pageIds.length;
  useEffect(() => {
    if (ref.current) ref.current.indeterminate = on > 0 && !all;
  }, [on, all]);
  return (
    <input
      ref={ref}
      type="checkbox"
      className="h-4 w-4 accent-ink"
      aria-label="Select all products on this page"
      checked={all}
      disabled={!pageIds.length}
      onChange={(e) => setMany(pageIds, e.target.checked)}
    />
  );
}

export function SelectProductCheckbox({ id, name }: { id: string; name: string }) {
  const { selected, toggle } = useSelection();
  return <input type="checkbox" className="h-4 w-4 accent-ink" aria-label={`Select ${name}`} checked={selected.has(id)} onChange={(e) => toggle(id, e.target.checked)} />;
}
