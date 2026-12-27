"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Loader2, RotateCcw, Upload } from "lucide-react";
import { MediaImage } from "@/components/ui/MediaImage";
import { IMAGE_ACCEPT, uploadImage } from "./upload-image";
import { setGiftEdit } from "@/app/admin/(panel)/settings/actions";
import { GIFT_EDIT_DEFAULTS, GIFT_EDIT_LIMITS, type GiftEditContent } from "@/lib/data/gift-edit";
import { adminBtnOutline, adminBtnPrimary } from "./ui";

const label = "mb-1.5 block text-[0.62rem] font-semibold uppercase tracking-[0.16em] text-stone";
const field = "h-10 w-full border border-line bg-white px-3 text-sm outline-none focus:border-ink";

type TextKey = keyof typeof GIFT_EDIT_LIMITS;

function Text({ name, title, hint, value, onChange }: { name: TextKey; title: string; hint?: string; value: string; onChange: (k: TextKey, v: string) => void }) {
  return (
    <label className="block">
      <span className={label}>{title}</span>
      <input className={field} value={value} maxLength={GIFT_EDIT_LIMITS[name]} placeholder={GIFT_EDIT_DEFAULTS[name]} onChange={(e) => onChange(name, e.target.value)} aria-label={title} />
      {hint && <span className="mt-1 block text-xs text-stone">{hint}</span>}
    </label>
  );
}

function Photo({ title, value, fallback, aspect, onChange, disabled }: { title: string; value: string; fallback: string; aspect: string; onChange: (key: string) => void; disabled: boolean }) {
  const input = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");
  const upload = async (file: File | undefined) => {
    if (!file) return;
    setError("");
    setUploading(true);
    const res = await uploadImage(file, "hero");
    setUploading(false);
    if (input.current) input.current.value = "";
    if (res.ok) onChange(res.key);
    else setError(res.error);
  };
  return (
    <div>
      <div className={`relative overflow-hidden bg-sand ${aspect}`}>
        <MediaImage mediaKey={value} alt="" sizes="400px" className="object-cover" />
        <span className="absolute left-2 top-2 bg-ink/70 px-2 py-1 text-[0.6rem] font-semibold uppercase tracking-wide text-ivory">{value === fallback ? "Original photo" : "Your photo"}</span>
      </div>
      <input ref={input} type="file" accept={IMAGE_ACCEPT} className="hidden" aria-label={`Upload ${title}`} onChange={(e) => upload(e.target.files?.[0])} />
      <div className="mt-2 flex flex-wrap gap-2">
        <button type="button" disabled={disabled || uploading} onClick={() => input.current?.click()} className={adminBtnOutline}>
          {uploading ? <Loader2 size={14} className="animate-spin" /> : <Upload size={14} />} {uploading ? "Uploading…" : "Change photo"}
        </button>
        {value !== fallback && (
          <button type="button" disabled={disabled || uploading} onClick={() => onChange(fallback)} className={adminBtnOutline}>
            <RotateCcw size={14} /> Original photo
          </button>
        )}
      </div>
      {error && <p className="mt-1 text-sm text-burgundy">{error}</p>}
    </div>
  );
}

export function GiftEditSettings({ initial }: { initial: GiftEditContent }) {
  const router = useRouter();
  const [v, setV] = useState(initial);
  const [saving, start] = useTransition();
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const changed = JSON.stringify(v) !== JSON.stringify(initial);
  const set = (k: keyof GiftEditContent, value: string) => {
    setMsg(null);
    setV((prev) => ({ ...prev, [k]: value }));
  };
  const save = () =>
    start(async () => {
      const res = await setGiftEdit(v).catch(() => ({ ok: false as const, error: "Couldn't save — please try again." }));
      setMsg(res.ok ? { ok: true, text: "Published — the homepage now shows these words and photos." } : { ok: false, text: res.error });
      if (res.ok) router.refresh();
    });

  return (
    <section className="border border-line bg-white" aria-label="Gift edit section">
      <div className="grid gap-8 p-5 lg:grid-cols-2">
        <div className="space-y-4">
          <h3 className="text-[0.68rem] font-semibold uppercase tracking-[0.18em]">Large photo</h3>
          <Photo title="Large photo" value={v.image} fallback={GIFT_EDIT_DEFAULTS.image} aspect="aspect-[4/5] max-w-xs" onChange={(k) => set("image", k)} disabled={saving} />
          <Text name="eyebrow" title="Small heading" hint="The line above the title. Leave empty to show none." value={v.eyebrow} onChange={set} />
          <div className="grid gap-4 sm:grid-cols-2">
            <Text name="title" title="Title" value={v.title} onChange={set} />
            <Text name="script" title="Gold script word" hint="Shown after the title in gold lettering. Optional." value={v.script} onChange={set} />
          </div>
          <Text name="cta" title="Button text" value={v.cta} onChange={set} />
        </div>
        <div className="space-y-4">
          <h3 className="text-[0.68rem] font-semibold uppercase tracking-[0.18em]">Second photo</h3>
          <Photo title="Second photo" value={v.setsImage} fallback={GIFT_EDIT_DEFAULTS.setsImage} aspect="aspect-[5/4] max-w-sm" onChange={(k) => set("setsImage", k)} disabled={saving} />
          <Text name="setsLabel" title="Photo label" value={v.setsLabel} onChange={set} />
          <p className="text-xs leading-relaxed text-stone">
            The large photo opens the Gifting collection and the second photo opens Jewellery sets. Use clear, well-lit photos; a soft dark shade is added under the words so they stay
            readable.
          </p>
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
