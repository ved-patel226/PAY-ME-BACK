import { config } from "./config.ts";
import { collections, getDb, type DebtDoc } from "./db.ts";

export interface SimMessage { phone: string; name?: string; direction: "in" | "out"; body: string; at: Date }
export const simMessages = async () => (await getDb()).collection<SimMessage>("sim_messages");

/**
 * Send one message: WhatsApp via services/whatsapp (POST /send), SMS via Twilio, stored for the simulator, or just printed in console mode.
 * The WhatsApp service must be running and linked (npm run dev:whatsapp).
 */
export async function sendMessage(to: string, label: string, body: string) {
  if (config.sendMode === "sim") {
    await (await simMessages()).insertOne({ phone: to, name: label, direction: "out", body, at: new Date() });
    return;
  }
  if (config.sendMode === "console") {
    console.log(`\n[whatsapp -> ${label} ${to}]\n${body}\n`);
    return;
  }
  if (config.sendMode === "twilio") {
    const { sid, token, from } = config.twilio;
    if (!sid || !token || !from) throw new Error("SEND_MODE=twilio needs TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN and TWILIO_FROM");
    const res = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${sid}/Messages.json`, {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
        Authorization: `Basic ${Buffer.from(`${sid}:${token}`).toString("base64")}`,
      },
      body: new URLSearchParams({ To: `+${to.replace(/\D/g, "")}`, From: from, Body: body }),
      signal: AbortSignal.timeout(20_000),
    });
    if (!res.ok) throw new Error(`Twilio ${res.status}: ${(await res.text()).slice(0, 200)}`);
    return;
  }
  const res = await fetch(config.whatsappSendUrl, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ to, text: body }),
    signal: AbortSignal.timeout(20_000),
  });
  if (!res.ok) throw new Error(`WhatsApp ${res.status}: ${(await res.text()).slice(0, 200)}`);
}

/** Send a message about a debt and log it against the debt. */
export async function send(debt: DebtDoc, body: string, stage?: number) {
  await sendMessage(debt.phone, debt.personName, body);
  const { messages } = await collections();
  await messages.insertOne({ debtId: debt._id, direction: "out", body, stage, createdAt: new Date() });
}
