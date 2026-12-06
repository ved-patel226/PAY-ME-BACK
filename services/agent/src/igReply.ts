import { contextStart, decideReply, findParticipant, HISTORY_LIMIT, type ChatStatus } from "./converse.ts";
import { getDb } from "./db.ts";
import { sendInstagramMessage } from "./instagram.ts";

/**
 * Instagram transport for the shared reply brain (converse.ts), mirroring sim.ts. The web app's webhook
 * queues each inbound DM in `ig_messages` (handled=false); each one is answered on its own, oldest first.
 */
interface IgMessageDoc { mid: string; igsid: string; username: string; direction: "in" | "out"; text: string; at: Date; handled?: boolean }
const igMessages = async () => (await getDb()).collection<IgMessageDoc>("ig_messages");
/** Instagram's counterpart of sim_state. */
const igState = async () => (await getDb()).collection<{ igsid: string; status: ChatStatus; reason?: string }>("ig_state");

const handleOf = (u: string) => u.trim().replace(/^@/, "").toLowerCase();

/** Log an outgoing DM so the next reply sees it in the conversation history. */
export async function recordOutgoing(igsid: string, username: string, text: string) {
  const at = new Date();
  await (await igMessages()).insertOne({ mid: `out:${igsid}:${at.getTime()}:${Math.random().toString(36).slice(2, 8)}`, igsid, username: handleOf(username), direction: "out", text, at });
}

const busy = new Set<string>();

async function answerNext(igsid: string) {
  const col = await igMessages();
  // Claim the oldest unanswered DM so a second process doesn't answer it too.
  const msg = await col.findOneAndUpdate({ igsid, direction: "in", handled: false }, { $set: { handled: true } }, { sort: { at: 1 } });
  if (!msg) return false;

  const found = await findParticipant((p) => Boolean(p.ig_username) && handleOf(p.ig_username!) === msg.username);
  // The sim only ever talks to receipt participants; strangers DMing the account get no answer.
  if (!found) {
    console.log(`instagram: @${msg.username} isn't on any receipt, not replying`);
    return true;
  }
  const state = await igState();
  // Only this run's chat: nothing from before the agent was started.
  const upTo = { igsid, at: { $gte: await contextStart(), $lte: msg.at } };
  const reply = await decideReply(msg.text, {
    found,
    label: found.p.name,
    status: (await state.findOne({ igsid }))?.status,
    setStatus: async (status, reason) => void (await state.updateOne({ igsid }, { $set: { status, ...(reason && { reason }) } }, { upsert: true })),
    history: (await col.find(upTo).sort({ at: -1 }).limit(HISTORY_LIMIT).toArray())
      .reverse()
      .filter((m) => m._id.toString() !== msg._id.toString())
      .map((m) => ({ direction: m.direction, body: m.text })),
    inboundCount: () => col.countDocuments({ ...upTo, direction: "in" }),
  });
  if (!reply) return true;

  let out = reply;
  while (Buffer.byteLength(out, "utf8") > 1000) out = out.slice(0, -1);
  await sendInstagramMessage(igsid, out);
  await recordOutgoing(igsid, msg.username, out);
  console.log(`instagram reply -> @${msg.username}: ${out}`);
  return true;
}

/** One pass over queued DMs. Safe to call every second. */
export async function runInstagramReplies() {
  const igsids = await (await igMessages()).distinct("igsid", { direction: "in", handled: false });
  await Promise.all(igsids.map(async (igsid) => {
    if (busy.has(igsid)) return;
    busy.add(igsid);
    try {
      while (await answerNext(igsid));
    } catch (e) {
      console.error(`instagram reply to ${igsid} failed:`, (e as Error).message);
    } finally {
      busy.delete(igsid);
    }
  }));
}
