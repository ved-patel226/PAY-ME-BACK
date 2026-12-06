import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import type { ZeroShotObjectDetectionPipeline } from "@huggingface/transformers";

/**
 * Feet check for participant photos: OWLv2 (open-vocabulary object detector) looks for feet: bare, in socks or
 * in shoes. Each detected box keeps only its best label; the photo passes if some box's best label is an ACCEPT
 * label with at least MIN_SCORE. Look-alikes (REJECT) compete for the same boxes, so a hand or a pant leg loses.
 * Tester with live camera: tools/owlv2-test.
 */
const MODEL = process.env.FEET_MODEL ?? "Xenova/owlv2-base-patch16-ensemble";
const MIN_SCORE = Number(process.env.FEET_MIN_SCORE ?? 0.35);
const ACCEPT = ["a bare foot", "a foot in a sock", "a sock", "a shoe", "a sneaker"];
const REJECT = ["a hand", "a face", "pants"];

export interface FeetBox { label: string; score: number; accept: boolean; box: { xmin: number; ymin: number; xmax: number; ymax: number } }
export interface FeetResult { ok: boolean; best: FeetBox | null; boxes: FeetBox[]; width: number; height: number; ms: number }

// One model per server process, kept across Next dev hot reloads.
const g = globalThis as { feetDetector?: Promise<ZeroShotObjectDetectionPipeline> };
function detector() {
  g.feetDetector ??= import("@huggingface/transformers")
    .then(({ pipeline }) => pipeline("zero-shot-object-detection", MODEL, { dtype: "q8" }) as Promise<ZeroShotObjectDetectionPipeline>)
    .catch((e) => { g.feetDetector = undefined; throw e; });
  return g.feetDetector;
}

/** Run the detector on a JPEG data URL. */
export async function checkFeet(dataUrl: string): Promise<FeetResult> {
  const { RawImage } = await import("@huggingface/transformers");
  const det = await detector();
  const bytes = Buffer.from(dataUrl.slice(dataUrl.indexOf(",") + 1), "base64");
  const image = await RawImage.fromBlob(new Blob([new Uint8Array(bytes)], { type: "image/jpeg" }));
  const t = Date.now();
  const raw = (await det(image, [...ACCEPT, ...REJECT], { threshold: 0.1 })) as { label: string; score: number; box: FeetBox["box"] }[];

  // The detector lists a box once per label that fired on it: keep each box's best label.
  const byBox = new Map<string, FeetBox>();
  for (const d of raw) {
    const key = `${d.box.xmin},${d.box.ymin},${d.box.xmax},${d.box.ymax}`;
    if ((byBox.get(key)?.score ?? 0) < d.score) byBox.set(key, { ...d, accept: ACCEPT.includes(d.label) });
  }
  const boxes = [...byBox.values()].filter((b) => b.score >= MIN_SCORE).sort((a, b) => b.score - a.score);
  const best = boxes.find((b) => b.accept) ?? null;
  return { ok: Boolean(best), best, boxes, width: image.width, height: image.height, ms: Date.now() - t };
}

/**
 * Proof that this exact photo passed, so the join route needn't run the model again.
 * Signed with SESSION_SECRET over the photo's hash.
 */
function secret() {
  const s = process.env.SESSION_SECRET;
  if (!s || s.length < 16) throw new Error("SESSION_SECRET must be set (16+ chars)");
  return s;
}
const sign = (dataUrl: string) =>
  createHmac("sha256", secret()).update("feet:").update(createHash("sha256").update(dataUrl).digest()).digest("base64url");

export const feetToken = sign;

export function verifyFeetToken(dataUrl: string, token: string | undefined): boolean {
  if (!token) return false;
  const a = Buffer.from(sign(dataUrl));
  const b = Buffer.from(token);
  return a.length === b.length && timingSafeEqual(a, b);
}
