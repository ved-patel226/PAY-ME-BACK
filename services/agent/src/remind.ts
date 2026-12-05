import { config } from "./config.ts";
import { collections, type BillDoc, type DebtDoc } from "./db.ts";
import { chat } from "./llm.ts";
import { splitBill, usd } from "./split.ts";
import { toneFor } from "./tone.ts";

/** Plain-text fallback so a flaky local model never blocks a reminder. */
function template(debt: DebtDoc, bill: BillDoc, stage: number): string {
  const amt = usd(debt.amountCents);
  const what = bill.merchant ?? "dinner";
  return [
    `Hey ${debt.personName}, you owe ${bill.ownerName} ${amt} for ${what}.`,
    `Still waiting on that ${amt}, ${debt.personName}.`,
    `${bill.ownerName} has now mentioned this to everyone. ${amt}, ${debt.personName}.`,
  ][Math.min(stage, 2)];
}

/** Ask the local model to write one reminder; fall back to the template if the output is unusable. */
export async function writeReminder(debt: DebtDoc, bill: BillDoc, stage: number): Promise<string> {
  const share = splitBill(bill).find((s) => s.person === debt.personName);
  const lines = share?.items
    .map((i) => `${i.name} (${usd(i.cents)}${i.sharedWith > 1 ? `, split ${i.sharedWith} ways` : ""})`)
    .join("; ");
  const amt = usd(debt.amountCents);
  const receiptUrl = `${config.publicBaseUrl}/r/${bill._id}`;

  const system =
    "You write short WhatsApp payment reminders on behalf of someone who is owed money by a friend. " +
    "Keep it under 280 characters. No emojis, no hashtags, no quotation marks around the message. " +
    "Never threaten, insult, or mention anything beyond the debt. Output only the message text.";
  const user = [
    `Friend to message: ${debt.personName}`,
    `Owed to: ${bill.ownerName}`,
    `Amount: ${amt} (use exactly this figure)`,
    `Place and date: ${bill.merchant ?? "dinner"}, ${bill.date.toDateString()}`,
    lines ? `Their items: ${lines}` : "",
    `Receipt link (include it): ${receiptUrl}`,
    `Tone: ${toneFor(stage)}`,
  ]
    .filter(Boolean)
    .join("\n");

  try {
    const { text } = await chat([
      { role: "system", content: system },
      { role: "user", content: user },
    ]);
    // Guardrails: model must state the right amount, stay short, and include the link.
    if (text.includes(amt) && text.length <= 480) return text.includes(receiptUrl) ? text : `${text} ${receiptUrl}`;
    console.warn(`writer output rejected, using template: ${JSON.stringify(text.slice(0, 80))}`);
  } catch (e) {
    console.warn(`LM Studio unavailable (${(e as Error).message}), using template`);
  }
  return `${template(debt, bill, stage)} ${receiptUrl}`;
}

export async function loadBill(debt: DebtDoc) {
  const { bills } = await collections();
  return bills.findOne({ _id: debt.billId });
}
