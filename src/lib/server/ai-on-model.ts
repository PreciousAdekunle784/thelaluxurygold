import "server-only";
import { ApiError, FinishReason, GoogleGenAI } from "@google/genai";
import { geminiKey } from "./ai-naming-gemini";
import type { OnModelPiece } from "@/lib/data/on-model";
export { isWearable } from "@/lib/data/on-model";

/**
 * "On-model" photos: Gemini's image model (Nano Banana) takes a product's main photo and pictures the same piece
 * worn by a model. Shown when shoppers hover over the piece in the shop, and in its product page gallery.
 *
 * Uses the same key as name suggestions (GEMINI_API_KEY or GOOGLE_API_KEY). Picture generation is a paid Gemini
 * feature: a key without billing gets a quota of 0 for it, which is reported as `billing`.
 * Model: GEMINI_IMAGE_MODEL, default gemini-3.1-flash-image; if Google retired it, the next ones are tried.
 */
export const onModelConfigured = () => !!geminiKey();
const preferred = () => process.env.GEMINI_IMAGE_MODEL || "gemini-3.1-flash-image";
const FALLBACKS = ["gemini-3.1-flash-image", "gemini-3.1-flash-image-preview", "gemini-3-pro-image", "gemini-3-pro-image-preview"];

/** One picture takes 10–40 seconds; the admin waits at most this long across models. */
const BUDGET_MS = 110_000;
const MODEL_TIMEOUT_MS = 80_000;

let client: GoogleGenAI | null = null;
const gemini = () =>
  (client ??= new GoogleGenAI({
    apiKey: geminiKey(),
    httpOptions: {
      timeout: MODEL_TIMEOUT_MS,
      retryOptions: { attempts: 1 },
      // GEMINI_BASE_URL is only for tests (a stand-in server)
      ...(process.env.GEMINI_BASE_URL ? { baseUrl: process.env.GEMINI_BASE_URL } : {}),
    },
  }));

/** Models this key can't use (retired / not offered), for this server instance. */
const unusable = new Set<string>();
let listed: { at: number; models: string[] } | null = null;

/** Gemini image models offered to this key (from Google's list, cached for an hour), flash before pro. */
async function imageModels(): Promise<string[]> {
  if (listed && Date.now() - listed.at < 3_600_000) return listed.models;
  const names: string[] = [];
  try {
    for await (const m of await gemini().models.list()) {
      const name = (m.name ?? "").replace(/^models\//, "");
      if (/^gemini-.*image/.test(name) && m.supportedActions?.includes("generateContent")) names.push(name);
    }
  } catch (err) {
    console.error("[on-model] could not list Gemini models:", err instanceof Error ? err.message.slice(0, 160) : err);
  }
  const rank = (n: string) => (/preview|exp/.test(n) ? 10 : 0) + (/lite/.test(n) ? 4 : /pro/.test(n) ? 2 : 0);
  const version = (n: string) => Number(/gemini-(\d+(?:\.\d+)?)/.exec(n)?.[1] ?? 0);
  names.sort((a, b) => rank(a) - rank(b) || version(b) - version(a));
  listed = { at: Date.now(), models: names };
  return names;
}

/** Where on the body the piece goes, from its category and name. */
function placement(p: OnModelPiece) {
  const t = `${p.category} ${p.categoryName} ${p.name}`.toLowerCase();
  if (/half.?set|\bsets?\b/.test(t))
    return "Every piece in the photo is worn where it belongs (necklace at the neck, earrings on the ears, bracelet on the wrist, ring on a finger). Frame from the lips down to the upper chest so all the pieces are clearly visible.";
  if (/earring|stud|hoop|drops?\b/.test(t)) return "Worn on the ear: a close side-profile view of the ear, jaw and neck, hair tucked back so the earring is fully visible.";
  if (/necklace|pendant|chain|choker|collar/.test(t)) return "Worn around the neck: frame from the lips down to the upper chest, the necklace resting naturally on the collarbone.";
  if (/bracelet|bangle|cuff/.test(t)) return "Worn on the wrist: a close view of the forearm, wrist and hand in a relaxed, elegant pose.";
  if (/anklet/.test(t)) return "Worn on the ankle: a close view of the ankle and foot, bare skin, elegant pose.";
  if (/watch/.test(t)) return "Worn on the wrist: a close view of the forearm, wrist and hand, the watch face turned towards the camera.";
  if (/ring/.test(t)) return "Worn on a finger: a close view of a relaxed, elegant hand with a natural manicure, the ring facing the camera.";
  return "Worn by the model where this kind of jewellery belongs, in a close view that shows it clearly.";
}

function prompt(p: OnModelPiece) {
  return [
    `This photo shows a piece of fine gold jewellery from LA Luxury Gold (${p.categoryName}: "${p.name}").`,
    "Create a photorealistic luxury jewellery campaign photograph of this exact piece being worn by an adult model.",
    placement(p),
    "The jewellery must stay identical to the photo: the same design, shape, proportions, links, stones, engraving and gold colour. Do not add, remove or change any part of it, and keep it at a realistic size for the body.",
    "Style: high-end editorial, soft natural daylight, warm ivory and sand background, shallow depth of field, the jewellery in sharp focus. Natural skin texture.",
    "Crop so that the model's face is not shown above the lips. No text, logos, watermarks or other jewellery.",
  ].join("\n");
}

export type OnModelResult =
  | { ok: true; image: Buffer; mimeType: string; model: string }
  | { ok: false; reason: "unavailable" | "billing" | "busy" | "declined" | "failed"; message: string };

const short = (m: string) => m.replace(/AIza[0-9A-Za-z_-]{20,}/g, "[key]").replace(/\s+/g, " ").slice(0, 200);

/** Create the on-model picture from the product's photo (a JPEG, no watermark). */
export async function createOnModelPhoto(photoJpeg: Buffer, piece: OnModelPiece): Promise<OnModelResult> {
  if (!onModelConfigured()) return { ok: false, reason: "unavailable", message: "On-model photos need a Gemini API key (GEMINI_API_KEY) in the hosting settings." };
  const started = Date.now();
  const tried = new Set<string>();
  let queue = [...new Set([preferred(), ...FALLBACKS])];
  let discovered = false;
  let last: OnModelResult = { ok: false, reason: "failed", message: "The picture couldn\u2019t be created. Please try again." };
  while (tried.size < 4 && Date.now() - started < BUDGET_MS - 15_000) {
    let model = queue.find((m) => !tried.has(m) && !unusable.has(m));
    if (!model && !discovered) {
      discovered = true;
      queue = [...queue, ...(await imageModels())];
      model = queue.find((m) => !tried.has(m) && !unusable.has(m));
    }
    if (!model) break;
    tried.add(model);
    const res = await ask(model, photoJpeg, piece);
    if (res.ok || res.kind === "final") return res.result;
    last = res.result;
    if (res.kind === "gone") unusable.add(model);
    // busy: the next model is tried straight away
  }
  return last;
}

type Attempt = { ok: true; result: OnModelResult } | { ok: false; kind: "final" | "gone" | "busy"; result: OnModelResult };

async function ask(model: string, photo: Buffer, piece: OnModelPiece): Promise<Attempt> {
  try {
    const res = await gemini().models.generateContent({
      model,
      contents: [{ role: "user", parts: [{ inlineData: { mimeType: "image/jpeg", data: photo.toString("base64") } }, { text: prompt(piece) }] }],
      config: { responseModalities: ["IMAGE"], imageConfig: { aspectRatio: "4:5" } },
    });
    const reason = res.candidates?.[0]?.finishReason;
    const part = res.candidates?.[0]?.content?.parts?.find((x) => x.inlineData?.data && /^image\//.test(x.inlineData.mimeType ?? ""));
    if (part?.inlineData?.data) {
      return { ok: true, result: { ok: true, image: Buffer.from(part.inlineData.data, "base64"), mimeType: part.inlineData.mimeType!, model } };
    }
    console.error("[on-model] Gemini returned no picture:", model, res.promptFeedback?.blockReason ?? reason);
    const declined = res.promptFeedback?.blockReason || reason === FinishReason.SAFETY || reason === FinishReason.PROHIBITED_CONTENT || reason === FinishReason.IMAGE_SAFETY;
    return {
      ok: false,
      kind: "final",
      result: { ok: false, reason: "declined", message: declined ? "Gemini declined to picture this piece on a model. Try again, or use a clearer product photo." : "Gemini didn\u2019t return a picture this time. Please try again." },
    };
  } catch (err) {
    const status = err instanceof ApiError ? err.status : 0;
    const msg = short(err instanceof Error ? err.message : String(err));
    console.error("[on-model]", `Gemini ${status || "error"}, ${model}: ${msg}`);
    if (status === 401 || status === 403 || (status === 400 && /api[_ ]key/i.test(msg)))
      return { ok: false, kind: "final", result: { ok: false, reason: "unavailable", message: "The Gemini API key was not accepted. Check GEMINI_API_KEY in the hosting settings." } };
    if (status === 429 && /limit:\s*0\b|free.?tier|billing|not available in your/i.test(msg))
      return {
        ok: false,
        kind: "final",
        result: { ok: false, reason: "billing", message: "Your Gemini key can\u2019t create pictures yet. Picture generation is a paid Gemini feature: turn on billing for the key in Google AI Studio, then try again." },
      };
    if (status === 404 || /not found|not supported|no longer available/i.test(msg)) return { ok: false, kind: "gone", result: { ok: false, reason: "failed", message: "No Gemini picture model is available to this key." } };
    if (status === 429 || status >= 500 || /timed? ?out|abort|deadline/i.test(msg))
      return { ok: false, kind: "busy", result: { ok: false, reason: "busy", message: "Gemini is busy right now. Please try again in a minute." } };
    return { ok: false, kind: "final", result: { ok: false, reason: "failed", message: "The picture couldn\u2019t be created. Please try again." } };
  }
}
