import twilio from "twilio";
import { config } from "./config.ts";
import { collections, type DebtDoc } from "./db.ts";

let tw: ReturnType<typeof twilio> | undefined;

/** Send one SMS (or just print it in console mode). */
export async function sendSms(to: string, label: string, body: string) {
  if (config.sendMode === "twilio") {
    tw ??= twilio(process.env.TWILIO_ACCOUNT_SID, process.env.TWILIO_AUTH_TOKEN);
    await tw.messages.create({ to, from: process.env.TWILIO_FROM_NUMBER, body });
  } else {
    console.log(`\n[sms -> ${label} ${to}]\n${body}\n`);
  }
}

/** Send an SMS (or just print it in console mode) and log it against the debt. */
export async function send(debt: DebtDoc, body: string, stage?: number) {
  if (config.sendMode === "twilio") {
    tw ??= twilio(process.env.TWILIO_ACCOUNT_SID, process.env.TWILIO_AUTH_TOKEN);
    await tw.messages.create({ to: debt.phone, from: process.env.TWILIO_FROM_NUMBER, body });
  } else {
    console.log(`\n[sms -> ${debt.personName} ${debt.phone}]\n${body}\n`);
  }
  const { messages } = await collections();
  await messages.insertOne({ debtId: debt._id, direction: "out", body, stage, createdAt: new Date() });
}
