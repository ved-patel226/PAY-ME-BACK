/**
 * TypeScript port of penalizacion_app.py: when a debt goes unpaid past its deadline, post the photo the
 * debtor uploaded themselves to the app's Instagram account, with a caption mentioning their username.
 *
 * The consent gates in canPublish() are the point of the module (step 5 of the original): the person must
 * have explicitly agreed, not withdrawn, confirmed they are an adult, uploaded the photo themselves, and been
 * warned (the heartbeats). Do not skip or weaken them.
 */
import { config } from "./config.ts";
import type { ReceiptParticipant } from "./receipts.ts";

export function buildCaption(igUsername: string): string {
  return `These are the feet of @${igUsername}. You didn't pay me, so this is the consequence of your actions.`;
}

/** Same checks as can_publish() in the Python module, plus the ones that need our data model. */
export function canPublish(p: ReceiptParticipant, deadline: Date, now = new Date()): [ok: boolean, reason: string] {
  if (p.paid_at) return [false, "Already paid."];
  if (now <= deadline) return [false, "Not overdue yet."];
  if (!p.consent_at) return [false, "No consent on record."];
  if (p.consent_revoked_at) return [false, "Consent was withdrawn."];
  if (!p.adult) return [false, "Not confirmed as 18+."];
  if (!p.ig_username) return [false, "No Instagram username."];
  if (!p.image) return [false, "No photo uploaded by the person."];
  if (p.published_media_id) return [false, "Already posted."];
  return [true, "OK"];
}

/** Decode the participant's own JPEG data URL. */
function photoBytes(dataUrl: string): Buffer {
  const m = /^data:image\/jpeg;base64,(.+)$/.exec(dataUrl);
  if (!m) throw new Error("photo is not a JPEG data URL");
  return Buffer.from(m[1], "base64");
}

/**
 * Instagram only accepts a public URL that Meta downloads. With Cloudinary configured the photo goes there
 * (unsigned preset, as in the original); otherwise the web app serves it, but only for a participant whose
 * penalty is in progress (see apps/web/src/app/api/penalty).
 */
async function hostPhoto(code: string, p: ReceiptParticipant): Promise<string> {
  const cl = config.penalty.cloudinary;
  if (!cl) return `${config.publicBaseUrl}/api/penalty/${encodeURIComponent(code)}/${encodeURIComponent(p.id)}`;

  const form = new FormData();
  form.set("upload_preset", cl.preset);
  form.set("file", new Blob([new Uint8Array(photoBytes(p.image!))], { type: "image/jpeg" }), "photo.jpg");
  const r = await fetch(`https://api.cloudinary.com/v1_1/${cl.cloud}/image/upload`, {
    method: "POST",
    body: form,
    signal: AbortSignal.timeout(60_000),
  });
  const data = (await r.json().catch(() => ({}))) as { secure_url?: string };
  if (!r.ok || !data.secure_url) throw new Error(`photo upload failed: ${JSON.stringify(data).slice(0, 200)}`);
  return data.secure_url;
}

async function graphPost(path: string, payload: Record<string, string>): Promise<Record<string, string>> {
  if (!config.penalty.igToken) throw new Error("IG_TOKEN is not set");
  const r = await fetch(`${config.penalty.graphBase}/${path}`, {
    method: "POST",
    headers: { Authorization: `Bearer ${config.penalty.igToken}`, "Content-Type": "application/json" },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(60_000),
  });
  const data = (await r.json().catch(() => ({}))) as Record<string, string>;
  if (!r.ok) throw new Error(`Meta error: ${JSON.stringify(data).slice(0, 300)}`);
  return data;
}

/** Meta processes the image asynchronously; publishing before it's FINISHED fails. Waits up to ~20s. */
async function waitUntilReady(containerId: string) {
  for (let i = 0; i < 10; i++) {
    const r = await fetch(`${config.penalty.graphBase}/${containerId}?fields=status_code`, {
      headers: { Authorization: `Bearer ${config.penalty.igToken}` },
      signal: AbortSignal.timeout(15_000),
    });
    const { status_code } = (await r.json().catch(() => ({}))) as { status_code?: string };
    if (status_code === "FINISHED") return;
    if (status_code === "ERROR" || status_code === "EXPIRED") throw new Error(`Instagram could not process the photo (${status_code})`);
    await new Promise((res) => setTimeout(res, 2000));
  }
  throw new Error("Instagram took too long to process the photo");
}

async function permalink(mediaId: string): Promise<string | undefined> {
  try {
    const r = await fetch(`${config.penalty.graphBase}/${mediaId}?fields=permalink`, {
      headers: { Authorization: `Bearer ${config.penalty.igToken}` },
      signal: AbortSignal.timeout(15_000),
    });
    return ((await r.json()) as { permalink?: string }).permalink;
  } catch {
    return undefined;
  }
}

/** Post the penalty. Throws if a gate fails or Meta refuses. Returns the media id and, if Meta gives one, the post link. */
export async function publishPenalty(code: string, p: ReceiptParticipant, deadline: Date) {
  const [ok, reason] = canPublish(p, deadline);
  if (!ok) throw new Error(reason);

  const imageUrl = await hostPhoto(code, p);
  const container = await graphPost(`${config.penalty.igId}/media`, { image_url: imageUrl, caption: buildCaption(p.ig_username!) });
  await waitUntilReady(container.id);
  const media = await graphPost(`${config.penalty.igId}/media_publish`, { creation_id: container.id });
  return { mediaId: media.id, url: await permalink(media.id) };
}
