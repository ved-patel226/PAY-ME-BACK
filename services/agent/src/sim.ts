import { createServer } from "node:http";
import { config } from "./config.ts";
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
  const system =
    `You are texting ${me?.name ?? "a friend"} to get them to pay back a shared bill. ` +
    (me ? `Facts: they owe exactly ${usd(me.owed)} for ${me.place ?? "the meal"}, and they ${me.paid ? "already paid" : "have NOT paid yet"}. ` : "") +
    "Reply to what they JUST said, in one short casual text, like a gen z friend (lowercase, light slang, at most one emoji, no hashtags). " +
    "If they ask how much, tell them the exact amount. If they dodge or refuse, tease them and push them to pay. Never repeat yourself.\n" +
    'Example: they say "how much" -> "bro its $9.50, venmo me rn lol"\n' +
    'Example: they say "nah" -> "nah?? ur not slick, pay up fr"';
  // A leading assistant turn breaks some chat templates (Qwen), so open with a dummy user turn.
  const turns = history.map((m) => ({ role: m.direction === "in" ? ("user" as const) : ("assistant" as const), content: m.body }));
  const { text: reply } = await chat([
    { role: "system", content: system },
    ...(turns[0]?.role === "assistant" ? [{ role: "user" as const, content: "(chat opened)" }] : []),
    ...turns,
  ], undefined, 300_000, config.simModel);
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
 d.innerHTML='<b></b><small></small>';d.firstChild.textContent=p.name;d.lastChild.textContent=p.phone+(p.paid?' · paid':'');
 d.onclick=()=>{cur=p.phone;people();msgs()};$('l').append(d)})}
async function msgs(){if(!cur)return;const r=await (await fetch('/api/messages?phone='+encodeURIComponent(cur))).json(),ms=r.messages;
 $('m').innerHTML='';ms.forEach(m=>{const d=document.createElement('div');d.className='b'+(m.direction==='in'?' me':'');d.textContent=m.body;$('m').append(d)});
 if(r.typing){const d=document.createElement('div');d.className='b';d.textContent='typing…';d.style.opacity='.5';$('m').append(d)}$('m').scrollTop=1e9}
$('f').onsubmit=async e=>{e.preventDefault();const text=$('t').value.trim();if(!text||!cur)return;$('t').value='';
 await fetch('/api/send',{method:'POST',body:JSON.stringify({phone:cur,text})});msgs()};
people().then(msgs);setInterval(msgs,1500);setInterval(people,10000);
</script>`;
