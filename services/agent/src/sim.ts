import { createServer } from "node:http";
import { config } from "./config.ts";
import { getDb } from "./db.ts";
import { payCollections, owedCents, type ReceiptParticipant, type ReceiptRecord } from "./receipts.ts";
import { runAgent } from "./llm.ts";
import { postForRefusal } from "./penalty.ts";
import { prompt } from "./prompt.ts";
import { simMessages } from "./send.ts";
import { usd } from "./split.ts";
import { replyTools, toolRunner } from "./tools.ts";

/**
 * Twilio/WhatsApp simulator. Run the agent with SEND_MODE=sim, then open http://localhost:3200:
 * pick a participant, read what the agent texted them, and text it back.
 */
const PORT = Number(process.env.SIM_PORT ?? 3200);

async function people() {
  const { receipts } = await payCollections();
  const recent = await receipts.find({}).sort({ _id: -1 }).limit(20).toArray();
  const seen = new Map<string, { phone: string; name: string; place: string | null; owed: number; paid: boolean; status?: string }>();
  for (const r of recent) {
    const owed = owedCents(r);
    for (const p of r.participants) {
      if (p.phone && !seen.has(p.phone))
        seen.set(p.phone, { phone: p.phone, name: p.name, place: r.receipt.merchant, owed: owed.get(p.id) ?? 0, paid: Boolean(p.paid_at) });
    }
  }
  const statuses = new Map((await (await simState()).find({}).toArray()).map((d) => [d.phone, d.status]));
  return [...seen.values()].map((p) => ({ ...p, status: statuses.get(p.phone) }));
}

/** Sim stand-in for DebtDoc.status, so the tools have somewhere to write. */
type SimStatus = "claimed_paid" | "disputed" | "opted_out";
const simState = async () => (await getDb()).collection<{ phone: string; status: SimStatus; reason?: string }>("sim_state");

/** Same facts the real agent's get_receipt gives: their items, tax/tip share, total, link. */
async function receiptFor(phone: string): Promise<{ r: ReceiptRecord; p: ReceiptParticipant; owed: number } | undefined> {
  const { receipts } = await payCollections();
  for (const r of await receipts.find({}).sort({ _id: -1 }).limit(20).toArray()) {
    const p = r.participants.find((x) => x.phone === phone);
    if (p) return { r, p, owed: owedCents(r).get(p.id) ?? 0 };
  }
}

/** A participant texts the agent: store it, let the model answer (calling the same tools as reply.ts). */
async function inbound(phone: string, text: string) {
  const col = await simMessages();
  const state = await simState();
  await col.insertOne({ phone, direction: "in", body: text, at: new Date() });
  const me = (await people()).find((p) => p.phone === phone);
  // Same as reply.ts: nothing goes out to someone who opted out, and a plain "stop" never reaches the model.
  if (me?.status === "opted_out") return;
  const setStatus = (status: SimStatus, reason?: string) => state.updateOne({ phone }, { $set: { status, ...(reason && { reason }) } }, { upsert: true });
  if (/^\s*(stop|unsubscribe|cancel|end|quit)\s*$/i.test(text)) {
    await setStatus("opted_out");
    return console.log(`${me?.name ?? phone} opted out`);
  }

  const history = (await col.find({ phone }).sort({ at: -1 }).limit(10).toArray()).reverse().slice(0, -1);
  const facts = me ? `Facts: they owe exactly ${usd(me.owed)} for ${me.place ?? "the meal"}, and they ${me.paid ? "already paid" : "have NOT paid yet"}. ` : "";
  // A leading assistant turn breaks some chat templates (Qwen), so open with a dummy user turn.
  const turns = history.map((m) => ({ role: m.direction === "in" ? ("user" as const) : ("assistant" as const), content: m.body }));
  const reply = await runAgent({
    system: prompt("reply", { name: me?.name ?? "a friend", facts }),
    history: [...(turns[0]?.role === "assistant" ? [{ role: "user" as const, content: "(chat opened)" }] : []), ...turns],
    user: text,
    tools: replyTools,
    model: config.simModel,
    timeoutMs: 300_000,
    reasoning: config.simReasoning,
    run: toolRunner({
      receipt: async () => {
        const f = await receiptFor(phone);
        if (!f) return "no receipt found for this person";
        const cents = (d: number) => Math.round(d * 100);
        const items = f.p.items.map((n) => {
          const it = f.r.receipt.items[n];
          const sharedWith = f.r.participants.filter((x) => x.items.includes(n)).length || 1;
          return { name: it.name, cents: Math.round(cents(it.price) / sharedWith), sharedWith };
        });
        const itemsTotal = items.reduce((t, i) => t + i.cents, 0);
        return JSON.stringify({
          place: f.r.receipt.merchant,
          date: f.r.started_at?.toDateString(),
          items,
          taxAndTipShare: usd(Math.max(0, f.owed - itemsTotal)),
          total: usd(f.owed),
          link: `${config.publicBaseUrl}/j/${f.r.code}`,
        });
      },
      claimedPaid: async () => void (await setStatus("claimed_paid")),
      dispute: async (reason) => {
        await setStatus("disputed", reason);
        console.log(`DISPUTE from ${me?.name ?? phone}: ${reason}`);
      },
      optOut: async () => void (await setStatus("opted_out")),
      post: async () => {
        // Code-side guard on top of the prompt: they must have texted at least 3 times and still not paid.
        const said = await col.countDocuments({ phone, direction: "in" });
        if (said < 3) return `not yet: they have only sent ${said} message(s), keep pushing them to pay`;
        const f = await receiptFor(phone);
        if (!f) return "cannot post: no receipt found for this person";
        const result = await postForRefusal(f.r.code, f.p.id);
        console.log(`POST for ${me?.name ?? phone}: ${result}`);
        return result;
      },
    }),
  });
  if (reply) await col.insertOne({ phone, name: me?.name, direction: "out", body: reply, at: new Date() });
}

const pending = new Set<string>();

const json = (res: import("node:http").ServerResponse, data: unknown, code = 200) => {
  res.writeHead(code, { "Content-Type": "application/json" }).end(JSON.stringify(data));
};

createServer(async (req, res) => {
  try {
    const url = new URL(req.url ?? "/", "http://x");
    if (url.pathname === "/api/people") return json(res, await people());
    if (url.pathname === "/api/messages") {
      const phone = url.searchParams.get("phone") ?? "";
      return json(res, { typing: pending.has(phone), messages: await (await simMessages()).find({ phone }).sort({ at: 1 }).toArray() });
    }
    if (url.pathname === "/api/clear" && req.method === "POST") {
      await (await simMessages()).deleteMany({});
      await (await simState()).deleteMany({});
      return json(res, { ok: true });
    }
    if (url.pathname === "/api/send" && req.method === "POST") {
      let raw = "";
      for await (const c of req) raw += c;
      const { phone, text } = JSON.parse(raw);
      if (phone && text) {
        const p = String(phone);
        const col = await simMessages();
        pending.add(p);
        // Don't make the browser wait: the model can think for a couple of minutes.
        inbound(p, String(text))
          .catch((e) => col.insertOne({ phone: p, direction: "out", body: `(agent error: ${(e as Error).message.slice(0, 200)})`, at: new Date() }))
          .finally(() => pending.delete(p));
      }
      return json(res, { ok: true });
    }
    res.writeHead(200, { "Content-Type": "text/html" }).end(PAGE);
  } catch (e) {
    json(res, { error: (e as Error).message }, 500);
  }
}).listen(PORT, () => console.log(`sim: http://localhost:${PORT}  (run the agent with SEND_MODE=sim)`));

const PAGE = `<!doctype html><meta charset=utf-8><title>SMS sim</title>
<style>
body{font:15px system-ui;margin:0;display:flex;height:100vh}
#l{width:220px;border-right:1px solid #ccc;overflow:auto}#c{margin:10px;padding:6px;color:#b00}
#l div{padding:10px;cursor:pointer;border-bottom:1px solid #eee}#l div.on{background:#dfe9ff}
#l small{display:block;color:#777}
#r{flex:1;display:flex;flex-direction:column}
#m{flex:1;overflow:auto;padding:12px;display:flex;flex-direction:column;gap:6px}
.b{max-width:70%;padding:8px 12px;border-radius:14px;background:#eee}.b.me{align-self:flex-end;background:#0b84ff;color:#fff}
form{display:flex;gap:6px;padding:10px;border-top:1px solid #ccc}input{flex:1;padding:8px}
</style>
<div id=l></div>
<div id=r><div id=m></div><form id=f><input id=t placeholder="Text the agent as this person..." autocomplete=off><button>Send</button></form></div>
<script>
let cur=null,ppl=[];
const $=id=>document.getElementById(id);
async function people(){ppl=await (await fetch('/api/people')).json();if(!cur&&ppl[0])cur=ppl[0].phone;
 $('l').innerHTML='<button id=c>Clear all history</button>';$('c').onclick=async()=>{if(confirm('Delete every message for everyone?')){await fetch('/api/clear',{method:'POST'});msgs()}};ppl.forEach(p=>{const d=document.createElement('div');d.className=p.phone===cur?'on':'';
 d.innerHTML='<b></b><small></small>';d.firstChild.textContent=p.name;d.lastChild.textContent=p.phone+(p.paid?' · paid':'')+(p.status?' · '+p.status:'');
 d.onclick=()=>{cur=p.phone;people();msgs()};$('l').append(d)})}
async function msgs(){if(!cur)return;const r=await (await fetch('/api/messages?phone='+encodeURIComponent(cur))).json(),ms=r.messages;
 $('m').innerHTML='';ms.forEach(m=>{const d=document.createElement('div');d.className='b'+(m.direction==='in'?' me':'');d.textContent=m.body;$('m').append(d)});
 if(r.typing){const d=document.createElement('div');d.className='b';d.textContent='typing…';d.style.opacity='.5';$('m').append(d)}$('m').scrollTop=1e9}
$('f').onsubmit=async e=>{e.preventDefault();const text=$('t').value.trim();if(!text||!cur)return;$('t').value='';
 await fetch('/api/send',{method:'POST',body:JSON.stringify({phone:cur,text})});msgs()};
people().then(msgs);setInterval(msgs,1500);setInterval(people,10000);
</script>`;
