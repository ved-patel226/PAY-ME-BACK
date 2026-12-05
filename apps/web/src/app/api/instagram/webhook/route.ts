import { getInstagramUsername, igContactsCol, igInboxCol, verifySignature } from "@/lib/instagram";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Meta webhook for Instagram DMs. Subscribe the app to the `messages` field and point it at
 * <PUBLIC_BASE_URL>/api/instagram/webhook with IG_VERIFY_TOKEN as the verify token.
 *
 * Every inbound DM records sender id -> username in `ig_contacts` and opens the 24h window in which the
 * payment agent (SEND_MODE=instagram) may message that person.
 */

/** Subscription handshake: echo hub.challenge if the verify token matches. */
export async function GET(req: Request) {
  const q = new URL(req.url).searchParams;
  const token = process.env.IG_VERIFY_TOKEN;
  if (q.get("hub.mode") === "subscribe" && token && q.get("hub.verify_token") === token) {
    return new Response(q.get("hub.challenge") ?? "", { status: 200 });
  }
  return new Response("Forbidden", { status: 403 });
}

interface MessagingEvent {
  sender?: { id?: string };
  recipient?: { id?: string };
  timestamp?: number;
  message?: { mid?: string; text?: string; is_echo?: boolean; is_deleted?: boolean };
}

export async function POST(req: Request) {
  const raw = await req.text();
  if (!verifySignature(raw, req.headers.get("x-hub-signature-256"))) return new Response("Bad signature", { status: 401 });

  let body: { object?: string; entry?: { id?: string; messaging?: MessagingEvent[] }[] };
  try {
    body = JSON.parse(raw);
  } catch {
    return new Response("Bad JSON", { status: 400 });
  }
  if (body.object !== "instagram") return new Response("ok");

  const contacts = await igContactsCol();
  for (const entry of body.entry ?? []) {
    for (const ev of entry.messaging ?? []) {
      const igsid = ev.sender?.id;
      // Skip our own outgoing messages (echoes), deletions and anything without a sender.
      if (!igsid || !ev.message || ev.message.is_echo || ev.message.is_deleted || igsid === entry.id) continue;

      const at = new Date(ev.timestamp ?? Date.now());
      const known = await contacts.findOne({ igsid });
      let username = known?.username;
      if (!username) {
        try {
          username = (await getInstagramUsername(igsid)).toLowerCase();
        } catch (e) {
          console.error(`instagram webhook: ${(e as Error).message}`);
          continue;
        }
      }
      await contacts.updateOne(
        { igsid },
        { $set: { username, last_inbound_at: at, ...(ev.message.text && { last_text: ev.message.text.slice(0, 1000) }) } },
        { upsert: true },
      );
      // Queue the text for the agent service (services/agent/src/igReply.ts), which answers it.
      // Meta retries deliveries, so the unique mid keeps each DM queued once.
      if (ev.message.text) {
        await (await igInboxCol())
          .updateOne(
            { mid: ev.message.mid ?? `${igsid}:${at.getTime()}` },
            { $setOnInsert: { igsid, username, direction: "in", text: ev.message.text.slice(0, 1000), at, handled: false } },
            { upsert: true },
          )
          .catch((e) => console.error(`instagram webhook: queue failed: ${(e as Error).message}`));
      }
      console.log(`instagram DM from @${username}`);
    }
  }
  // Always 200 quickly, or Meta retries and eventually disables the subscription.
  return new Response("ok");
}
