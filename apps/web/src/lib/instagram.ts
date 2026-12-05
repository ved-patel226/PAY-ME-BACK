import { createHmac, timingSafeEqual } from "node:crypto";
import { getDb } from "./db";

const graphBase = (process.env.GRAPH_BASE ?? "https://graph.facebook.com/v26.0").replace(/\/+$/, "");

/**
 * Someone who has DMed our Instagram account. Instagram only lets us message people who wrote to us first
 * (24h window), so this is the lookup the payment agent uses to turn a participant's handle into a recipient id.
 */
export interface IgContactDoc {
  /** Instagram-scoped id: the only id the Messaging API accepts as a recipient. */
  igsid: string;
  /** Lowercased handle without the @, to match ParticipantDoc.ig_username. */
  username: string;
  last_inbound_at: Date;
  last_text?: string;
}

let indexed: Promise<unknown> | undefined;
export async function igContactsCol() {
  const col = (await getDb()).collection<IgContactDoc>("ig_contacts");
  indexed ??= Promise.all([
    col.createIndex({ igsid: 1 }, { unique: true }),
    col.createIndex({ username: 1 }),
  ]).catch((e) => { indexed = undefined; throw e; });
  await indexed;
  return col;
}

/** One Instagram DM, in or out. Inbound ones wait with handled=false until the agent service replies. */
export interface IgMessageDoc {
  mid: string;
  igsid: string;
  username: string;
  direction: "in" | "out";
  text: string;
  at: Date;
  handled?: boolean;
}

let inboxIndexed: Promise<unknown> | undefined;
export async function igInboxCol() {
  const col = (await getDb()).collection<IgMessageDoc>("ig_messages");
  inboxIndexed ??= Promise.all([
    col.createIndex({ mid: 1 }, { unique: true }),
    col.createIndex({ handled: 1, at: 1 }),
    col.createIndex({ igsid: 1, at: -1 }),
  ]).catch((e) => { inboxIndexed = undefined; throw e; });
  await inboxIndexed;
  return col;
}

/** Meta signs every webhook POST with the app secret (X-Hub-Signature-256: sha256=<hex>). */
export function verifySignature(rawBody: string, header: string | null): boolean {
  const secret = process.env.IG_APP_SECRET;
  if (!secret || !header?.startsWith("sha256=")) return false;
  const expected = Buffer.from(createHmac("sha256", secret).update(rawBody, "utf8").digest("hex"));
  const given = Buffer.from(header.slice("sha256=".length));
  return given.length === expected.length && timingSafeEqual(given, expected);
}

/**
 * The profile API can refuse with "(#230) User consent is required" (e.g. system-user tokens), but the
 * conversation with that person lists their username, so fall back to it.
 */
export async function getInstagramUsername(igScopedId: string): Promise<string> {
  try {
    return await profileUsername(igScopedId);
  } catch (e) {
    const fromConversation = await conversationUsername(igScopedId).catch(() => null);
    if (fromConversation) return fromConversation;
    throw e;
  }
}

async function conversationUsername(igScopedId: string): Promise<string | null> {
  const accessToken = process.env.IG_MESSAGING_TOKEN;
  const igId = process.env.IG_ID;
  if (!accessToken || !igId) return null;
  const url = `${graphBase}/${encodeURIComponent(igId)}/conversations?platform=instagram&user_id=${encodeURIComponent(igScopedId)}&fields=participants`;
  const response = await fetch(url, { headers: { Authorization: `Bearer ${accessToken}` }, signal: AbortSignal.timeout(15_000) });
  if (!response.ok) return null;
  const result = (await response.json().catch(() => null)) as
    { data?: { participants?: { data?: { id?: string; username?: string }[] } }[] } | null;
  const match = result?.data?.flatMap((c) => c.participants?.data ?? []).find((p) => p.id === igScopedId);
  return match?.username?.trim().replace(/^@/, "") || null;
}

async function profileUsername(igScopedId: string): Promise<string> {
  const accessToken = process.env.IG_MESSAGING_TOKEN;
  if (!accessToken) throw new Error("IG_MESSAGING_TOKEN is not configured.");

  const response = await fetch(`${graphBase}/${encodeURIComponent(igScopedId)}?fields=username`, {
    headers: { Authorization: `Bearer ${accessToken}` },
    signal: AbortSignal.timeout(15_000),
  });
  const result: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const detail =
      typeof result === "object" && result !== null && "error" in result &&
      typeof result.error === "object" && result.error !== null &&
      "message" in result.error && typeof result.error.message === "string"
        ? result.error.message
        : `HTTP ${response.status}`;
    throw new Error(`Instagram profile lookup failed: ${detail}`);
  }
  if (
    typeof result !== "object" || result === null || !("username" in result) ||
    typeof result.username !== "string" || !result.username.trim()
  ) {
    throw new Error("Instagram profile lookup returned no username.");
  }
  return result.username.trim().replace(/^@/, "");
}
