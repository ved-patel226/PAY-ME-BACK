import { createServer } from "node:http";
import { config } from "./config.ts";
import { getDb } from "./db.ts";
import { contextStart, decideReply, findParticipant, HISTORY_LIMIT, type ChatStatus } from "./converse.ts";
import { payCollections, owedCents } from "./receipts.ts";
import { simMessages } from "./send.ts";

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

const simState = async () => (await getDb()).collection<{ phone: string; status: ChatStatus; reason?: string }>("sim_state");

/** A participant texts the agent: store it and answer with the shared reply brain (converse.ts). */
async function inbound(phone: string, text: string) {
  const col = await simMessages();
  const state = await simState();
  await col.insertOne({ phone, direction: "in", body: text, at: new Date() });
  const found = await findParticipant((p) => p.phone === phone);
  const since = { phone, at: { $gte: await contextStart() } };
  const reply = await decideReply(text, {
    found,
    label: found?.p.name ?? phone,
    status: (await state.findOne({ phone }))?.status,
    setStatus: async (status, reason) => void (await state.updateOne({ phone }, { $set: { status, ...(reason && { reason }) } }, { upsert: true })),
    history: (await col.find(since).sort({ at: -1 }).limit(HISTORY_LIMIT).toArray()).reverse().slice(0, -1),
    inboundCount: () => col.countDocuments({ ...since, direction: "in" }),
  });
  if (reply) await col.insertOne({ phone, name: found?.p.name, direction: "out", body: reply, at: new Date() });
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
