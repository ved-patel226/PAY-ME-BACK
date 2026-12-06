import { config } from "./config.ts";
import { collections, getDb, type DebtDoc } from "./db.ts";

export interface SimMessage { phone: string; name?: string; direction: "in" | "out"; body: string; at: Date }
export const simMessages = async () => (await getDb()).collection<SimMessage>("sim_messages");

/** Send one message: stored for the simulator (sim), or just printed (console). Instagram goes through payAgent's DM path instead. */
export async function sendMessage(to: string, label: string, body: string) {
  if (config.sendMode === "sim") {
    await (await simMessages()).insertOne({ phone: to, name: label, direction: "out", body, at: new Date() });
    return;
  }
  if (config.sendMode === "instagram") {
    throw new Error("SEND_MODE=instagram only reaches receipt participants (by Instagram handle), not phone numbers");
  }
  console.log(`\n[text -> ${label} ${to}]\n${body}\n`);
}

/** Send a message about a debt and log it against the debt. */
export async function send(debt: DebtDoc, body: string, stage?: number) {
  await sendMessage(debt.phone, debt.personName, body);
  const { messages } = await collections();
  await messages.insertOne({ debtId: debt._id, direction: "out", body, stage, createdAt: new Date() });
}
