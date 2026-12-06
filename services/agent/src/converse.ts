import { config } from "./config.ts";
import { getDb } from "./db.ts";
import { runAgent, type Msg } from "./llm.ts";
import { postForRefusal } from "./penalty.ts";
import { prompt } from "./prompt.ts";
import { owedCents, payCollections, type ReceiptParticipant, type ReceiptRecord } from "./receipts.ts";
import { usd } from "./split.ts";
import { replyTools, toolRunner } from "./tools.ts";

/**
 * The one reply brain. The simulator (sim.ts) and Instagram (igReply.ts) both call decideReply; they only
 * differ in where messages and statuses are stored and how the reply is delivered.
 */

export type ChatStatus = "claimed_paid" | "disputed" | "opted_out";

/** Earlier messages passed to the model: the last 10 of the chat, minus the one being answered. */
export const HISTORY_LIMIT = 10;

const agentMeta = async () => (await getDb()).collection<{ _id: string; started_at: Date }>("agent_meta");

/** Called once when the agent boots (npm run dev:agent): chats from before this are never shown to the model. */
export async function markAgentStart(at = new Date()) {
  await (await agentMeta()).updateOne({ _id: "agent" }, { $set: { started_at: at } }, { upsert: true });
}

/** Messages before this aren't context: the last time the agent was started. */
export async function contextStart(): Promise<Date> {
  return (await (await agentMeta()).findOne({ _id: "agent" }))?.started_at ?? new Date(0);
}

export interface Found { r: ReceiptRecord; p: ReceiptParticipant; owed: number }

/** The most recent receipt (of the last 20) with a participant matching `match`. */
export async function findParticipant(match: (p: ReceiptParticipant) => boolean): Promise<Found | undefined> {
  const { receipts } = await payCollections();
  for (const r of await receipts.find({}).sort({ _id: -1 }).limit(20).project<ReceiptRecord>({ "participants.image": 0, "participants.thumb": 0 }).toArray()) {
    const p = r.participants.find(match);
    if (p) return { r, p, owed: owedCents(r).get(p.id) ?? 0 };
  }
}

export interface Chat {
  /** Who they are, if they're on a receipt. */
  found: Found | undefined;
  /** Their current status in this environment. */
  status: ChatStatus | undefined;
  setStatus(status: ChatStatus, reason?: string): Promise<void>;
  /** Earlier messages since the agent started (contextStart), oldest first, not including `text`. */
  history: { direction: "in" | "out"; body: string }[];
  /** How many messages they have sent since the agent started, including `text`. */
  inboundCount(): Promise<number>;
  /** For console logs. */
  label: string;
}

/** Decide what to answer `text` with. Returns null when nothing should be sent. */
export async function decideReply(text: string, chat: Chat): Promise<string | null> {
  const { found, label } = chat;
  // Nothing goes out to someone who opted out, and a plain "stop" never reaches the model.
  if (chat.status === "opted_out") return null;
  if (/^\s*(stop|unsubscribe|cancel|end|quit)\s*$/i.test(text)) {
    await chat.setStatus("opted_out");
    console.log(`${label} opted out`);
    return null;
  }

  const facts = found
    ? prompt("facts", { amount: usd(found.owed), place: found.r.receipt.merchant ?? "the meal", paid: found.p.paid_at ? "already paid" : "have NOT paid yet" })
    : "";
  const turns: Msg[] = chat.history.map((m) => ({ role: m.direction === "in" ? ("user" as const) : ("assistant" as const), content: m.body }));
  // A leading assistant turn breaks some chat templates (Qwen), so open with a dummy user turn.
  const reply = await runAgent({
    system: prompt("reply", { name: found?.p.name ?? "a friend", facts }),
    history: [...(turns[0]?.role === "assistant" ? [{ role: "user" as const, content: "(chat opened)" }] : []), ...turns],
    user: text,
    tools: replyTools,
    model: config.simModel,
    timeoutMs: 300_000,
    reasoning: config.simReasoning,
    run: toolRunner({
      receipt: async () => {
        if (!found) return "no receipt found for this person";
        const { r, p, owed } = found;
        const cents = (d: number) => Math.round(d * 100);
        const items = p.items.map((n) => {
          const it = r.receipt.items[n];
          const sharedWith = r.participants.filter((x) => x.items.includes(n)).length || 1;
          return { name: it.name, cents: Math.round(cents(it.price) / sharedWith), sharedWith };
        });
        const itemsTotal = items.reduce((t, i) => t + i.cents, 0);
        return JSON.stringify({
          place: r.receipt.merchant,
          date: r.started_at?.toDateString(),
          items,
          taxAndTipShare: usd(Math.max(0, owed - itemsTotal)),
          total: usd(owed),
          link: `${config.publicBaseUrl}/j/${r.code}`,
        });
      },
      claimedPaid: () => chat.setStatus("claimed_paid"),
      dispute: async (reason) => {
        await chat.setStatus("disputed", reason);
        console.log(`DISPUTE from ${label}: ${reason}`);
      },
      optOut: () => chat.setStatus("opted_out"),
      post: async () => {
        // Code-side guard on top of the prompt: they must have texted at least 3 times and still not paid.
        const said = await chat.inboundCount();
        if (said < 3) return `not yet: they have only sent ${said} message(s), keep pushing them to pay`;
        if (!found) return "cannot post: no receipt found for this person";
        const result = await postForRefusal(found.r.code, found.p.id);
        console.log(`POST for ${label}: ${result}`);
        return result;
      },
    }),
  });
  return reply || null;
}
