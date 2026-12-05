import { config } from "./config.ts";
import { getDb } from "./db.ts";

/** Written by the web app's Instagram webhook (apps/web/src/lib/instagram.ts) whenever someone DMs us. */
interface IgContactDoc { igsid: string; username: string; last_inbound_at: Date }

/** Instagram allows standard messages only within 24h of the person's last message to us. */
const WINDOW_MS = 24 * 3_600_000;

/**
 * Find the Instagram-scoped id for a handle. Throws with a reason the agent log can show if the person
 * never DMed the account, or their 24h window has closed.
 */
export async function instagramRecipient(username: string, now = new Date()): Promise<string> {
  const handle = username.trim().replace(/^@/, "").toLowerCase();
  const contacts = (await getDb()).collection<IgContactDoc>("ig_contacts");
  let contact: IgContactDoc | null = await contacts.findOne({ username: handle }, { sort: { last_inbound_at: -1 } });
  // The webhook can miss DMs (in Development mode Meta only delivers events for people with a role on the
  // app), so if we have nothing fresh, look the person up in the account's inbox instead.
  if (!contact || now.getTime() - contact.last_inbound_at.getTime() > WINDOW_MS) {
    const fromInbox = await findInInbox(handle).catch((e) => {
      console.warn(`instagram inbox lookup failed: ${(e as Error).message}`);
      return null;
    });
    if (fromInbox) {
      await contacts.updateOne({ igsid: fromInbox.igsid }, { $set: fromInbox }, { upsert: true });
      contact = fromInbox;
    }
  }
  if (!contact) throw new Error(`@${handle} hasn't DMed our Instagram account yet, so we can't message them`);
  if (now.getTime() - contact.last_inbound_at.getTime() > WINDOW_MS) {
    throw new Error(`@${handle}'s 24h messaging window has closed (last DM ${contact.last_inbound_at.toISOString()})`);
  }
  return contact.igsid;
}

interface Conversation {
  participants?: { data?: { id: string; username?: string }[] };
  messages?: { data?: { from?: { id?: string }; created_time?: string }[] };
}

/** Scan recent inbox conversations for this handle; returns their IGSID and when they last wrote to us. */
async function findInInbox(handle: string): Promise<IgContactDoc | null> {
  const { pageId: igId, token, graphBase } = config.instagram;
  if (!igId || !token) return null;
  let url: string | undefined =
    `${graphBase}/${encodeURIComponent(igId)}/conversations?platform=instagram&limit=50` +
    `&fields=${encodeURIComponent("participants,messages.limit(10){from,created_time}")}`;
  for (let page = 0; url && page < 4; page++) {
    const r = await fetch(url, { headers: { Authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(15_000) });
    const body = (await r.json().catch(() => null)) as { data?: Conversation[]; paging?: { next?: string }; error?: { message?: string } } | null;
    if (!r.ok) throw new Error(body?.error?.message ?? `HTTP ${r.status}`);
    for (const c of body?.data ?? []) {
      const person = c.participants?.data?.find((p) => p.id !== igId && p.username?.toLowerCase() === handle);
      if (!person) continue;
      const lastInbound = c.messages?.data?.find((m) => m.from?.id === person.id)?.created_time;
      if (!lastInbound) return null; // only we have written: Instagram won't let us message them
      return { igsid: person.id, username: handle, last_inbound_at: new Date(lastInbound) };
    }
    url = body?.paging?.next;
  }
  return null;
}

export async function sendInstagramMessage(recipientId: string, text: string) {
  const { pageId, token, graphBase } = config.instagram;
  if (!pageId || !token) throw new Error("Instagram Messaging API credentials are not configured (IG_ID, IG_MESSAGING_TOKEN).");
  if (Buffer.byteLength(text, "utf8") > 1000) throw new Error("Instagram message exceeds the 1000-byte limit.");

  const response = await fetch(`${graphBase}/${encodeURIComponent(pageId)}/messages`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ recipient: { id: recipientId }, message: { text } }),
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
    throw new Error(`Instagram message failed: ${detail}`);
  }
  return result;
}
