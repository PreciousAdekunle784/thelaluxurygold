"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, RefreshCw, Sparkles, Square } from "lucide-react";
import { MediaImage } from "@/components/ui/MediaImage";
import { createOnModelAction, type OnModelActionResult } from "@/app/admin/(panel)/products/on-model-actions";
import { adminBtnOutline, adminBtnPrimary } from "./ui";

export interface OnModelItem {
  id: string;
  name: string;
  photo: string;
  onModel?: string;
  hidden: boolean;
}

type Status = { key?: string | null; state?: "working" | "error"; error?: string };

const failed: OnModelActionResult = { ok: false, error: "That didn\u2019t work \u2014 please try again.", reason: "failed" };
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
/** A busy Gemini is asked again this many times, a little later each time, before the piece is skipped. */
const BUSY_RETRIES = 3;

/** Create the AI on-model photos for every product that has none, one after another, with live progress. */
export function OnModelRunner({ items, ready, skipped }: { items: OnModelItem[]; ready: boolean; skipped: number }) {
  const router = useRouter();
  const [status, setStatus] = useState<Record<string, Status>>({});
  const [running, setRunning] = useState(false);
  const [current, setCurrent] = useState<{ index: number; total: number; name: string } | null>(null);
  const [notice, setNotice] = useState<{ kind: "ok" | "error"; text: string } | null>(null);
  const stop = useRef(false);

  const keyOf = (it: OnModelItem) => (status[it.id] && "key" in status[it.id] ? status[it.id].key : it.onModel) ?? null;
  const missing = items.filter((it) => !keyOf(it));
  const done = items.length - missing.length;
  const set = (id: string, s: Status) => setStatus((x) => ({ ...x, [id]: { ...x[id], ...s } }));

  /** One piece, asking again later while Gemini is busy. Returns false when the whole run must stop. */
  const createOne = async (it: OnModelItem): Promise<{ ok: boolean; stopAll?: string }> => {
    set(it.id, { state: "working", error: undefined });
    for (let attempt = 0; ; attempt++) {
      const res = await createOnModelAction(it.id).catch(() => failed);
      if (res.ok) {
        set(it.id, { key: res.key, state: undefined });
        return { ok: true };
      }
      if (res.reason === "busy" && attempt < BUSY_RETRIES && !stop.current) {
        await sleep(20_000 * (attempt + 1));
        continue;
      }
      set(it.id, { state: "error", error: res.error });
      return { ok: false, stopAll: res.reason === "billing" || res.reason === "unavailable" ? res.error : undefined };
    }
  };

  const runAll = async () => {
    const queue = missing;
    if (!queue.length) return;
    stop.current = false;
    setRunning(true);
    setNotice(null);
    let made = 0;
    let errors = 0;
    for (const [i, it] of queue.entries()) {
      if (stop.current) break;
      setCurrent({ index: i + 1, total: queue.length, name: it.name });
      const res = await createOne(it);
      if (res.ok) made++;
      else errors++;
      if (res.stopAll) {
        setNotice({ kind: "error", text: res.stopAll });
        setRunning(false);
        setCurrent(null);
        router.refresh();
        return;
      }
    }
    setRunning(false);
    setCurrent(null);
    setNotice({
      kind: errors ? "error" : "ok",
      text: `${stop.current ? "Stopped. " : ""}${made} on-model photo${made === 1 ? "" : "s"} created${errors ? `; ${errors} couldn\u2019t be created (see below, and use Create again)` : ""}.`,
    });
    router.refresh();
  };

  return (
    <div className="space-y-6">
      <div className="border border-line bg-white p-5">
        <p className="font-display text-2xl">
          {done} of {items.length} pieces have an on-model photo
        </p>
        <p className="mt-1 text-sm text-stone">
          {missing.length ? `${missing.length} still need one.` : "Every piece has one."}
          {skipped > 0 && ` ${skipped} piece${skipped === 1 ? " is" : "s are"} left out (gold bars and coins, or no photo).`}
        </p>
        {!ready ? (
          <p className="mt-4 text-sm text-burgundy">On-model photos need a Gemini API key (GEMINI_API_KEY) in the hosting settings.</p>
        ) : (
          <div className="mt-4 flex flex-wrap items-center gap-3">
            {running ? (
              <button type="button" onClick={() => (stop.current = true)} className={adminBtnOutline}>
                <Square size={14} /> Stop after this one
              </button>
            ) : (
              missing.length > 0 && (
                <button type="button" onClick={() => void runAll()} className={adminBtnPrimary}>
                  <Sparkles size={14} /> Create for all {missing.length} missing
                </button>
              )
            )}
            {current && (
              <p className="flex items-center gap-2 text-sm text-stone" role="status">
                <Loader2 size={14} className="animate-spin" /> Creating {current.index} of {current.total}: {current.name}
              </p>
            )}
          </div>
        )}
        {notice && (
          <p className={`mt-3 text-sm ${notice.kind === "error" ? "text-burgundy" : "text-forest"}`} role="alert">
            {notice.text}
          </p>
        )}
        <p className="mt-4 text-xs text-stone">
          Each picture takes about 20–40 seconds, so keep this page open while it runs; pieces that are done stay done if you stop or leave. Pictures are created by Gemini and billed to the Gemini account
          of the API key (a few US cents each). Check them below and use <strong className="font-semibold">Create again</strong> on any that don’t look right.
        </p>
      </div>

      <ul className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5" aria-label="Pieces">
        {[...missing, ...items.filter((it) => keyOf(it))].map((it) => {
          const key = keyOf(it);
          const s = status[it.id];
          return (
            <li key={it.id} className="border border-line bg-white" data-testid="on-model-item">
              <div className="grid grid-cols-2 gap-px bg-line">
                <div className="relative aspect-[4/5] bg-sand">
                  <MediaImage mediaKey={it.photo} alt={it.name} sizes="120px" className="object-cover" />
                </div>
                <div className="relative aspect-[4/5] bg-sand">
                  {key ? (
                    <MediaImage mediaKey={key} alt={`${it.name} on a model`} sizes="120px" className="object-cover" />
                  ) : (
                    <span className="absolute inset-0 flex items-center justify-center p-2 text-center text-[0.65rem] text-stone">{s?.state === "error" ? "Not created" : "Missing"}</span>
                  )}
                  {s?.state === "working" && (
                    <span className="absolute inset-0 flex items-center justify-center bg-ink/50 text-ivory">
                      <Loader2 size={16} className="animate-spin" />
                    </span>
                  )}
                </div>
              </div>
              <div className="space-y-2 p-3">
                <Link href={`/admin/products/${it.id}`} className="block truncate text-sm hover:underline" title={it.name}>
                  {it.name}
                </Link>
                {it.hidden && <p className="text-[0.65rem] uppercase tracking-wide text-stone">Hidden</p>}
                {s?.state === "error" && <p className="text-xs text-burgundy">{s.error}</p>}
                <button type="button" disabled={!ready || running || s?.state === "working"} onClick={() => void createOne(it).then(() => router.refresh())} className={`${adminBtnOutline} w-full`}>
                  {key ? <RefreshCw size={13} /> : <Sparkles size={13} />} {key ? "Create again" : "Create"}
                </button>
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
