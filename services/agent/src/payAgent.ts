import { pathToFileURL } from "node:url";
import { config } from "./config.ts";
import { closeDb } from "./db.ts";
import { chat } from "./llm.ts";
import { canPublish, publishPenalty } from "./penalty.ts";
import {
  ensurePayIndexes, hostName, owedCents, payCollections,
  type AgentDoc, type AgentLogEntry, type AgentParticipant, type PenaltyState, type ReceiptParticipant, type ReceiptRecord,
} from "./receipts.ts";
import { sendMessage } from "./send.ts";
import { usd } from "./split.ts";

/**
 * Payment agent. Once the host presses Start on a receipt, one agent per receipt:
 *   - texts each unpaid person right away, then HEARTBEAT_INTERVALS more times, every HEARTBEAT_SECONDS;
 *   - one HEARTBEAT_SECONDS after the last nudge ((HEARTBEAT_INTERVALS + 1) * HEARTBEAT_SECONDS after the
 *     first message), posts the photo of each unpaid participant who consented (see penalty.ts for the
 *     gates), then finishes.
 * Its state lives in `pay_agents` and is served publicly by GET /api/agents.
 */

const TERMINAL: PenaltyState[] = ["paid", "blocked", "posted", "dry_run", "failed"];
/** Receipts started longer ago than this are ignored, so old splits never wake an agent up. */
const LOOKBACK_MS = 24 * 3_600_000;
const busy = new Set<string>();

const log = (kind: AgentLogEntry["kind"], text: string): AgentLogEntry => ({ at: new Date(), kind, text });

function consentOf(p: ReceiptParticipant): AgentParticipant["consent"] {
  if (p.consent_revoked_at) return "revoked";
  return p.consent_at ? "given" : "missing";
}

/** Merge fresh receipt data (paid, consent, amounts) into the agent's own per-person state. */
function sync(r: ReceiptRecord, prev: AgentParticipant[]): AgentParticipant[] {
  const owed = owedCents(r);
  return r.participants.map((p) => {
    const was = prev.find((x) => x.id === p.id);
    const penalty: PenaltyState =
      was && TERMINAL.includes(was.penalty) && was.penalty !== "paid" ? was.penalty
      : was?.penalty === "publishing" ? "publishing"
      : p.paid_at ? "paid"
      : "waiting";
    return {
      id: p.id,
      name: p.name,
      owed_cents: owed.get(p.id) ?? 0,
      paid: Boolean(p.paid_at),
      reminders: was?.reminders ?? 0,
      consent: consentOf(p),
      penalty,
      ...(was?.penalty_note && { penalty_note: was.penalty_note }),
      ...(was?.post_url && { post_url: was.post_url }),
    };
  });
}

function template(p: AgentParticipant, host: string, merchant: string): string {
  return `${p.name}, you owe ${host} ${usd(p.owed_cents)} for ${merchant}. Pay now. Or else`;
}

/** Ask the model to reason about the group and write each nudge. Falls back to templates per person. */
async function think(agent: AgentDoc, due: AgentParticipant[], secondsLeft: number, withdrawUrl: string) {
  const merchant = agent.merchant ?? "the meal";
  const host = agent.host_name ?? "the host";
  const fallback = new Map(due.map((p) => [p.id, template(p, host, merchant)]));

  const system =
    "You are a payment-reminder agent for a group bill split. Every few seconds you get the list of people who " +
    "haven't paid yet. First think briefly about who to push and how (escalate tone with each reminder, but never " +
    "insult or threaten anything except what is stated). Then write one WhatsApp message per person, under 200 characters, " +
    "that states their exact amount and that it is owed to the host, by name. For people with consent=given, say their photo will be posted when the timer " +
    "runs out and include the withdraw link. For everyone else, do not mention any photo. " +
    'Reply with JSON only: {"thinking": "...", "messages": {"<id>": "<message>"}}';
  const user = JSON.stringify({
    place: merchant,
    host,
    seconds_left: secondsLeft,
    heartbeat: agent.heartbeats + 1,
    withdraw_link: withdrawUrl,
    unpaid: due.map((p) => ({ id: p.id, name: p.name, amount: usd(p.owed_cents), reminders_so_far: p.reminders, consent: p.consent })),
  });

  // Small texting model (sim mode): it can't be trusted with JSON, so write one plain message per person.
  if (config.sendMode === "sim") {
    await Promise.all(due.map(async (p) => {
      try {
        const photo = p.consent === "given" ? ` Say their photo will be posted when the timer runs out (${secondsLeft}s left).` : " Do not mention any photo.";
        const { text } = await chat([
          {
            role: "system",
            content:
              `You write one short WhatsApp message (under 200 characters) nudging ${p.name} to pay ${host} exactly ${usd(p.owed_cents)} for ${merchant}. ` +
              `This is reminder number ${p.reminders + 1}; get firmer each time.${photo} Sound like a gen z friend texting: casual, lowercase, light slang, at most one emoji, no hashtags. Say how much they owe and who to pay, and nothing else: no threats or made-up consequences. Output only the message.`,
          },
          { role: "user", content: "Write the message." },
        ], undefined, config.payAgent.llmTimeoutMs, config.simModel);
        const m = text.replace(/^["']|["']$/g, "").trim();
        if (!m.includes(usd(p.owed_cents)) || m.length > 320) return;
        if (p.consent !== "given" && /photo|pic|feet|instagram|post/i.test(m)) return;
        fallback.set(p.id, m);
      } catch { /* keep the template */ }
    }));
    return { thinking: `Wrote each nudge with ${config.simModel}.`, messages: fallback };
  }

  try {
    const { text } = await chat([{ role: "system", content: system }, { role: "user", content: user }], undefined, config.payAgent.llmTimeoutMs);
    const json = JSON.parse(text.slice(text.indexOf("{"), text.lastIndexOf("}") + 1)) as { thinking?: unknown; messages?: Record<string, unknown> };
    const messages = new Map(fallback);
    for (const p of due) {
      const m = json.messages?.[p.id];
      // Guardrails: right amount, short, and the photo is only mentioned to people who agreed to it.
      if (typeof m !== "string" || !m.includes(usd(p.owed_cents)) || m.length > 320) continue;
      if (p.consent !== "given" && /photo|pic|feet|instagram|post/i.test(m)) continue;
      messages.set(p.id, p.consent === "given" && !m.includes(withdrawUrl) ? `${m} ${withdrawUrl}` : m);
    }
    const thinking = typeof json.thinking === "string" && json.thinking.trim() ? json.thinking.trim().slice(0, 600) : null;
    return { thinking: thinking ?? "(model gave no reasoning)", messages };
  } catch (e) {
    return { thinking: `Model unavailable (${(e as Error).message.slice(0, 80)}); using standard reminders.`, messages: fallback };
  }
}

async function heartbeat(agent: AgentDoc, r: ReceiptRecord, now: Date) {
  const { agents } = await payCollections();
  const due = agent.participants.filter((p) => !p.paid && p.penalty === "waiting");
  const next = new Date(now.getTime() + agent.heartbeat_ms);

  // Claim this beat so a second process can't send it again.
  const claimed = await agents.findOneAndUpdate(
    { code: agent.code, heartbeats: agent.heartbeats },
    { $set: { activity: "thinking", next_heartbeat_at: next, last_heartbeat_at: now, updated_at: now }, $inc: { heartbeats: 1 } },
  );
  if (!claimed) return;

  const secondsLeft = Math.max(0, Math.ceil((agent.deadline_at.getTime() - now.getTime()) / 1000));
  const withdrawUrl = `${config.publicBaseUrl}/j/${agent.code}`;
  const { thinking, messages } = await think(agent, due, secondsLeft, withdrawUrl);
  await agents.updateOne({ code: agent.code }, { $set: { thinking, activity: "sending" } });

  const sent: string[] = [];
  for (const p of due) {
    const phone = r.participants.find((x) => x.id === p.id)?.phone;
    if (!phone) continue;
    try {
      await sendMessage(phone, p.name, messages.get(p.id)!);
      sent.push(p.id);
    } catch (e) {
      await agents.updateOne({ code: agent.code }, { $push: { log: { $each: [log("error", `WhatsApp to ${p.name} failed: ${(e as Error).message}`)], $slice: -50 } } });
    }
  }

  // The model can take seconds to answer, so time from when the messages actually went out:
  // the photo never posts sooner than the "In Ns" the message promised, and the next beat is a full interval away.
  const sentAt = new Date();
  const deadline = new Date(Math.max(agent.deadline_at.getTime(), sentAt.getTime() + secondsLeft * 1000));
  const filterName = (id: string) => `p${id.replace(/[^A-Za-z0-9]/g, "")}`;
  await agents.updateOne(
    { code: agent.code },
    {
      ...(sent.length && { $inc: Object.fromEntries(sent.map((id) => [`participants.$[${filterName(id)}].reminders`, 1])) }),
      $set: { activity: "idle", deadline_at: deadline, next_heartbeat_at: new Date(sentAt.getTime() + agent.heartbeat_ms), updated_at: sentAt },
      $push: { log: { $each: [log("think", thinking), log("heartbeat", `Beat ${agent.heartbeats + 1}: nudged ${due.map((p) => p.name).join(", ")} (${secondsLeft}s left)`)], $slice: -50 } },
    },
    sent.length ? { arrayFilters: sent.map((id) => ({ [`${filterName(id)}.id`]: id })) } : {},
  );
}

async function penalize(agent: AgentDoc, r: ReceiptRecord, now: Date) {
  const { agents, receipts } = await payCollections();
  await agents.updateOne({ code: agent.code }, { $set: { activity: "posting", next_heartbeat_at: null } });

  for (const ap of agent.participants.filter((p) => p.penalty === "waiting")) {
    const p = r.participants.find((x) => x.id === ap.id);
    if (!p) continue;
    const setState = (penalty: PenaltyState, note: string, extra: Record<string, unknown> = {}, kind: AgentLogEntry["kind"] = "penalty") => {
      console.log(`\n[instagram ${penalty} -> ${ap.name}]\n${note}\n`);
      return agents.updateOne(
        { code: agent.code, "participants.id": ap.id },
        {
          $set: { "participants.$.penalty": penalty, "participants.$.penalty_note": note, ...extra, updated_at: new Date() },
          $push: { log: { $each: [log(kind, `${ap.name}: ${note}`)], $slice: -50 } },
        },
      );
    };

    const [ok, reason] = canPublish(p, agent.deadline_at, now);
    if (!ok) { await setState(p.paid_at ? "paid" : "blocked", reason); continue; }
    if (ap.reminders < 1) { await setState("blocked", "Was never warned."); continue; }

    // Claim before touching Instagram: at most one post per person, even across processes.
    const claimed = await agents.findOneAndUpdate(
      { code: agent.code, participants: { $elemMatch: { id: ap.id, penalty: "waiting" } } },
      { $set: { "participants.$.penalty": "publishing" } },
    );
    if (!claimed) continue;

    if (config.penalty.mode === "dry") {
      await setState("dry_run", `Would post @${p.ig_username}'s photo (PENALTY_MODE=dry).`);
      continue;
    }
    try {
      const { mediaId, url } = await publishPenalty(agent.code, p, agent.deadline_at);
      await receipts.updateOne({ code: agent.code, "participants.id": p.id }, { $set: { "participants.$.published_media_id": mediaId } });
      await setState("posted", `Posted to Instagram (media ${mediaId}).`, url ? { "participants.$.post_url": url } : {});
    } catch (e) {
      await setState("failed", (e as Error).message.slice(0, 300), {}, "error");
    }
  }
}

async function runOne(r: ReceiptRecord, now: Date) {
  const { agents } = await payCollections();
  let agent: AgentDoc | null = await agents.findOne({ code: r.code });

  if (!agent) {
    // The clock starts when the agent does, so a receipt picked up late still gets its warnings.
    const start = new Date(Math.max(r.started_at!.getTime(), now.getTime() - 2_000));
    const fresh: AgentDoc = {
      code: r.code,
      merchant: r.receipt.merchant,
      host_name: await hostName(r),
      status: "running",
      mode: config.penalty.mode,
      started_at: start,
      // Counted from the first message (sent now), so it says exactly HEARTBEAT_SECONDS * (intervals + 1).
      deadline_at: new Date(now.getTime() + config.payAgent.penaltyAfterMs),
      heartbeat_ms: config.payAgent.heartbeatMs,
      heartbeats: 0,
      last_heartbeat_at: null,
      next_heartbeat_at: now,
      thinking: null,
      activity: "idle",
      participants: sync(r, []),
      log: [log("start", `Agent started for ${r.participants.length} people. Deadline in ${config.payAgent.penaltyAfterMs / 1000}s.`)],
      updated_at: now,
    };
    const res = await agents.updateOne({ code: r.code }, { $setOnInsert: fresh }, { upsert: true });
    if (!res.upsertedCount) return; // another process got there first
    agent = fresh;
  }
  if (agent.status === "finished") return;
  if (agent.host_name === undefined) {
    // Agents started before host names were stored: look it up once.
    agent.host_name = await hostName(r);
    await agents.updateOne({ code: r.code }, { $set: { host_name: agent.host_name } });
  }

  // Refresh paid/consent/amounts from the receipt and note anyone who just paid.
  const before = agent.participants;
  const participants = sync(r, before);
  const newlyPaid = participants.filter((p) => p.paid && !before.find((x) => x.id === p.id)?.paid);
  await agents.updateOne(
    { code: r.code },
    {
      $set: Object.fromEntries(participants.flatMap((p) => {
        const i = before.findIndex((x) => x.id === p.id);
        return i < 0 ? [] : [[`participants.${i}.paid`, p.paid], [`participants.${i}.consent`, p.consent], [`participants.${i}.owed_cents`, p.owed_cents], [`participants.${i}.penalty`, p.penalty]];
      })),
      ...(newlyPaid.length && { $push: { log: { $each: newlyPaid.map((p) => log("paid", `${p.name} paid ${usd(p.owed_cents)}.`)), $slice: -50 } } }),
    },
  );
  const current: AgentDoc = { ...agent, participants: before.map((p) => participants.find((x) => x.id === p.id) ?? p) };

  if (current.participants.every((p) => p.paid || TERMINAL.includes(p.penalty))) {
    await agents.updateOne(
      { code: r.code },
      { $set: { status: "finished", activity: "done", next_heartbeat_at: null, finished_at: now, updated_at: now }, $push: { log: { $each: [log("done", "Everyone is settled. Agent stopped.")], $slice: -50 } } },
    );
    return;
  }

  if (now >= current.deadline_at) await penalize(current, r, now);
  else if (current.next_heartbeat_at && now >= current.next_heartbeat_at) await heartbeat(current, r, now);
}

/** One pass over every started receipt. Safe to call every second; each receipt runs one step at a time. */
export async function runPayAgents(now = new Date()) {
  await ensurePayIndexes();
  const { receipts } = await payCollections();
  const started = await receipts
    .find({ started: true, started_at: { $gte: new Date(now.getTime() - LOOKBACK_MS) } })
    .project<ReceiptRecord>({ "participants.image": 0 })
    .toArray();

  await Promise.all(started.map(async (summary) => {
    if (busy.has(summary.code)) return;
    busy.add(summary.code);
    try {
      // Fetch the full receipt (with photos) only for this one.
      const r = await receipts.findOne({ code: summary.code });
      if (r) await runOne(r, new Date());
    } catch (e) {
      console.error(`pay agent ${summary.code}:`, (e as Error).message);
    } finally {
      busy.delete(summary.code);
    }
  }));
}

// `npm run pay --workspace services/agent` runs the payment agents on their own.
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  console.log(`pay agents up: heartbeat ${config.payAgent.heartbeatMs / 1000}s x${config.payAgent.intervals} after first, penalty after ${config.payAgent.penaltyAfterMs / 1000}s, mode=${config.penalty.mode}, whatsapp=${config.sendMode}`);
  const stop = () => closeDb().finally(() => process.exit(0));
  process.on("SIGINT", stop);
  process.on("SIGTERM", stop);
  for (;;) {
    await runPayAgents().catch((e) => console.error("pay agents:", (e as Error).message));
    await new Promise((res) => setTimeout(res, 1000));
  }
}
