import { createServer } from "node:http";
import { payCollections, owedCents } from "./receipts.ts";
import { chat } from "./llm.ts";
import { simMessages } from "./send.ts";
import { usd } from "./split.ts";

/**
 * Twilio/WhatsApp simulator. Run the agent with SEND_MODE=sim, then open http://localhost:3200:
 * pick a participant, read what the agent texted them, and text it back.
 */
const PORT = Number(process.env.SIM_PORT ?? 3200);

async function people() {
  const { receipts } = await payCollections();
  const recent = await receipts.find({}).sort({ _id: -1 }).limit(20).toArray();
  const seen = new Map<string, { phone: string; name: string; place: string | null; owed: number; paid: boolean }>();
  for (const r of recent) {
    const owed = owedCents(r);
    for (const p of r.participants) {
      if (p.phone && !seen.has(p.phone))
        seen.set(p.phone, { phone: p.phone, name: p.name, place: r.receipt.merchant, owed: owed.get(p.id) ?? 0, paid: Boolean(p.paid_at) });
    }
  }
  return [...seen.values()];
}

/** A participant texts the agent: store it, let the model answer with their facts. */
async function inbound(phone: string, text: string) {
  const col = await simMessages();
  await col.insertOne({ phone, direction: "in", body: text, at: new Date() });
  const me = (await people()).find((p) => p.phone === phone);
  const history = (await col.find({ phone }).sort({ at: -1 }).limit(10).toArray()).reverse();
  const { text: reply } = await chat([
    {
      role: "system",
      content:
        `You are a payment-reminder agent texting ${me?.name ?? "someone"} over WhatsApp about a split bill` +
        (me ? ` at ${me.place ?? "a meal"}. They owe ${usd(me.owed)} and ${me.paid ? "have already paid" : "have not paid yet"}.` : ".") +
        " Reply in one or two short sentences. Never invent amounts.",
    },
    ...history.map((m) => ({ role: m.direction === "in" ? ("user" as const) : ("assistant" as const), content: m.body })),
  ]);
  if (reply) await col.insertOne({ phone, name: me?.name, direction: "out", body: reply, at: new Date() });
}

const json = (res: import("node:http").ServerResponse, data: unknown, code = 200) => {
  res.writeHead(code, { "Content-Type": "application/json" }).end(JSON.stringify(data));
};

createServer(async (req, res) => {
  try {
    const url = new URL(req.url ?? "/", "http://x");
    if (url.pathname === "/api/people") return json(res, await people());
    if (url.pathname === "/api/messages") {
      return json(res, await (await simMessages()).find({ phone: url.searchParams.get("phone") ?? "" }).sort({ at: 1 }).toArray());
    }
    if (url.pathname === "/api/send" && req.method === "POST") {
      let raw = "";
      for await (const c of req) raw += c;
      const { phone, text } = JSON.parse(raw);
      if (phone && text) await inbound(String(phone), String(text));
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
#l{width:220px;border-right:1px solid #ccc;overflow:auto}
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
 $('l').innerHTML='';ppl.forEach(p=>{const d=document.createElement('div');d.className=p.phone===cur?'on':'';
 d.innerHTML='<b></b><small></small>';d.firstChild.textContent=p.name;d.lastChild.textContent=p.phone+(p.paid?' · paid':'');
 d.onclick=()=>{cur=p.phone;people();msgs()};$('l').append(d)})}
async function msgs(){if(!cur)return;const ms=await (await fetch('/api/messages?phone='+encodeURIComponent(cur))).json();
 $('m').innerHTML='';ms.forEach(m=>{const d=document.createElement('div');d.className='b'+(m.direction==='in'?' me':'');d.textContent=m.body;$('m').append(d)});$('m').scrollTop=1e9}
$('f').onsubmit=async e=>{e.preventDefault();const text=$('t').value.trim();if(!text||!cur)return;$('t').value='';
 await fetch('/api/send',{method:'POST',body:JSON.stringify({phone:cur,text})});msgs()};
people().then(msgs);setInterval(msgs,1500);setInterval(people,10000);
</script>`;
