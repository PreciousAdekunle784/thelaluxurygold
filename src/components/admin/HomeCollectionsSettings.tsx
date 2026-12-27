"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, Loader2 } from "lucide-react";
import { MediaImage } from "@/components/ui/MediaImage";
import { setHomeCollections } from "@/app/admin/(panel)/settings/actions";
import { HOME_COLLECTIONS_DEFAULTS, HOME_COLLECTIONS_LIMITS, type HomeCollectionsContent } from "@/lib/data/home-collections";
import { adminBtnOutline, adminBtnPrimary } from "./ui";

const label = "mb-1.5 block text-[0.62rem] font-semibold uppercase tracking-[0.16em] text-stone";
const field = "h-10 w-full border border-line bg-white px-3 text-sm outline-none focus:border-ink";

type Key = keyof HomeCollectionsContent;

function Text({ name, title, hint, value, onChange }: { name: Key; title: string; hint?: string; value: string; onChange: (k: Key, v: string) => void }) {
  return (
    <label className="block">
      <span className={label}>{title}</span>
      <input className={field} value={value} maxLength={HOME_COLLECTIONS_LIMITS[name]} placeholder={HOME_COLLECTIONS_DEFAULTS[name]} onChange={(e) => onChange(name, e.target.value)} aria-label={title} />
      {hint && <span className="mt-1 block text-xs text-stone">{hint}</span>}
    </label>
  );
}

/** The homepage collections section: its heading and link words here; each tile's name, photo and order in Categories. */
export function HomeCollectionsSettings({ initial, tiles }: { initial: HomeCollectionsContent; tiles: { slug: string; name: string; cover: string }[] }) {
  const router = useRouter();
  const [v, setV] = useState(initial);
  const [saving, start] = useTransition();
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const changed = JSON.stringify(v) !== JSON.stringify(initial);
  const set = (k: Key, value: string) => {
    setMsg(null);
    setV((prev) => ({ ...prev, [k]: value }));
  };
  const save = () =>
    start(async () => {
      const res = await setHomeCollections(v).catch(() => ({ ok: false as const, error: "Couldn't save — please try again." }));
      setMsg(res.ok ? { ok: true, text: "Published — the homepage now shows these words." } : { ok: false, text: res.error });
      if (res.ok) router.refresh();
    });

  return (
    <section className="border border-line bg-white" aria-label="Collections section">
      <div className="grid gap-8 p-5 lg:grid-cols-2">
        <div className="space-y-4">
          <h3 className="text-[0.68rem] font-semibold uppercase tracking-[0.18em]">Heading and links</h3>
          <div className="grid gap-4 sm:grid-cols-2">
            <Text name="title" title="Heading" hint="Optional if you use a script word." value={v.title} onChange={set} />
            <Text name="script" title="Heading script word" hint="Shown after the heading in script lettering. Optional." value={v.script} onChange={set} />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Text name="viewAll" title="View all link" value={v.viewAll} onChange={set} />
            <Text name="explore" title="Tile link text" hint="Shown on every tile, under its name." value={v.explore} onChange={set} />
          </div>
        </div>
        <div>
          <h3 className="text-[0.68rem] font-semibold uppercase tracking-[0.18em]">Tiles</h3>
          <p className="mt-1 text-xs leading-relaxed text-stone">Each tile is one of your categories, in menu order. Change a tile&rsquo;s name, photo or position — or add and remove tiles — in Categories.</p>
          <ul className="mt-3 grid grid-cols-3 gap-2 sm:grid-cols-5" aria-label="Collection tiles">
            {tiles.map((t) => (
              <li key={t.slug}>
                <div className="relative aspect-[3/4] overflow-hidden bg-sand">
                  <MediaImage mediaKey={t.cover} alt="" sizes="120px" className="object-cover" />
                  <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-obsidian/80 to-transparent px-1.5 pb-1.5 pt-6 text-[0.7rem] font-semibold leading-tight text-ivory">{t.name}</span>
                </div>
              </li>
            ))}
          </ul>
          <Link href="/admin/categories" className={`${adminBtnOutline} mt-3`}>
            Edit tiles in Categories <ArrowRight size={14} />
          </Link>
        </div>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line px-5 py-3.5">
        <p role="status" className={msg?.ok === false ? "text-sm text-burgundy" : "text-sm text-forest"}>{msg?.text ?? (changed ? "You have unsaved changes." : "")}</p>
        <div className="flex gap-2">
          {changed && (
            <button type="button" disabled={saving} onClick={() => { setV(initial); setMsg(null); }} className={adminBtnOutline}>
              Undo changes
            </button>
          )}
          <button type="button" disabled={saving || !changed} onClick={save} className={adminBtnPrimary}>
            {saving && <Loader2 size={14} className="animate-spin" />} Save and publish
          </button>
        </div>
      </div>
    </section>
  );
}
