"use client";

import { useEffect, useRef, useState } from "react";
import { Loader2, RefreshCw, Sparkles, Trash2 } from "lucide-react";
import { MediaImage } from "@/components/ui/MediaImage";
import { createOnModelAction, removeOnModelAction, type OnModelActionResult } from "@/app/admin/(panel)/products/on-model-actions";
import { adminBtnOutline, adminBtnPrimary } from "./ui";

const failed: OnModelActionResult = { ok: false, error: "That didn\u2019t work \u2014 please try again." };

/**
 * The product's AI on-model photo (Gemini pictures the piece worn by a model from the main photo). It is saved as
 * soon as it is created, separately from the rest of the form. `auto`: create it straight away (a new product).
 */
export function OnModelPhoto({ productId, initial, ready, wearable, hasPhoto, auto }: { productId: string | null; initial?: string; ready: boolean; wearable: boolean; hasPhoto: boolean; auto: boolean }) {
  const [key, setKey] = useState(initial ?? null);
  const [busy, setBusy] = useState<"create" | "remove" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const started = useRef(false);
  const canCreate = !!productId && ready && wearable && hasPhoto;

  const create = async () => {
    if (!productId) return;
    setBusy("create");
    setError(null);
    const res = await createOnModelAction(productId).catch(() => failed);
    setBusy(null);
    if (res.ok) setKey(res.key);
    else setError(res.error);
  };
  const remove = async () => {
    if (!productId) return;
    setBusy("remove");
    setError(null);
    const res = await removeOnModelAction(productId).catch(() => failed);
    setBusy(null);
    if (res.ok) setKey(null);
    else setError(res.error);
  };

  // a product that was just created gets its on-model photo straight away
  useEffect(() => {
    if (!auto || started.current || key || !canCreate) return;
    started.current = true;
    const t = window.setTimeout(() => void create(), 0);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, when the page opens
  }, []);

  let note: string | null = null;
  if (!wearable) note = "Gold bars and coins aren\u2019t worn, so they don\u2019t get an on-model photo.";
  else if (!ready) note = "On-model photos need a Gemini API key (GEMINI_API_KEY) in the hosting settings.";
  else if (!productId) note = "Created automatically from the main photo when you save the product.";
  else if (!hasPhoto) note = "Add a product photo and save, then create the on-model photo.";

  return (
    <div className="flex flex-col gap-5 sm:flex-row sm:items-start" data-testid="on-model">
      <div className="relative aspect-[4/5] w-40 shrink-0 overflow-hidden bg-sand">
        {key ? (
          <MediaImage mediaKey={key} alt="On-model photo" sizes="160px" className="object-cover" />
        ) : (
          <span className="absolute inset-0 flex items-center justify-center p-4 text-center text-xs text-stone">No on-model photo yet</span>
        )}
        {busy === "create" && (
          <span className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-ink/50 p-3 text-center text-xs text-ivory">
            <Loader2 size={18} className="animate-spin" /> Creating…
          </span>
        )}
      </div>
      <div className="flex-1 space-y-3 text-sm">
        {note ? (
          <p className="text-stone">{note}</p>
        ) : (
          <>
            <p className="text-stone">
              {busy === "create"
                ? "Gemini is picturing the piece on a model. This takes about 20\u201340 seconds; you can keep editing meanwhile."
                : key
                  ? "Created by AI from the main photo. Check that the piece looks right; if not, create it again or remove it."
                  : "Gemini can picture this piece worn by a model, from its main photo."}
            </p>
            <div className="flex flex-wrap gap-2">
              <button type="button" disabled={!!busy || !canCreate} onClick={() => void create()} className={key ? adminBtnOutline : adminBtnPrimary}>
                {busy === "create" ? <Loader2 size={14} className="animate-spin" /> : key ? <RefreshCw size={14} /> : <Sparkles size={14} />} {key ? "Create again" : "Create with AI"}
              </button>
              {key && (
                <button type="button" disabled={!!busy} onClick={() => void remove()} className={`${adminBtnOutline} text-burgundy`}>
                  {busy === "remove" ? <Loader2 size={14} className="animate-spin" /> : <Trash2 size={14} />} Remove
                </button>
              )}
            </div>
          </>
        )}
        {error && (
          <p className="text-burgundy" role="alert">
            {error}
          </p>
        )}
      </div>
    </div>
  );
}
