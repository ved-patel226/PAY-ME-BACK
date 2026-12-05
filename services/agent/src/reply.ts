import { pathToFileURL } from "node:url";
import { closeDb, collections, type DebtStatus } from "./db.ts";
import { runAgent } from "./llm.ts";
import { loadBill } from "./remind.ts";
import { send } from "./send.ts";
import { splitBill, usd } from "./split.ts";
import { replyTools, toolRunner } from "./tools.ts";

/**
 * Handle an inbound message from a debtor: let the model decide what it means via tools,
 * then send its short reply. Wire this to the WhatsApp service later; for now see the CLI below.
 */
export async function handleInbound(phone: string, text: string) {
  const { debts, messages } = await collections();
  const debt = await debts.findOne({ phone, status: { $ne: "opted_out" } }, { sort: { createdAt: -1 } });
  if (!debt) return console.log(`no open debt for ${phone}`);
  const bill = await loadBill(debt);
  if (!bill) return;

  await messages.insertOne({ debtId: debt._id, direction: "in", body: text, createdAt: new Date() });

  // Opt-out must always work: don't leave it to the model.
  if (/^\s*(stop|unsubscribe|cancel|end|quit)\s*$/i.test(text)) {
    await debts.updateOne({ _id: debt._id }, { $set: { status: "opted_out" } });
    return console.log(`${debt.personName} opted out`);
  }

  const setStatus = (status: DebtStatus) => debts.updateOne({ _id: debt._id }, { $set: { status } });
  const share = splitBill(bill).find((s) => s.person === debt.personName);

  const reply = await runAgent({
    system:
      `You are texting ${debt.personName} on behalf of ${bill.ownerName}, who is owed ${usd(debt.amountCents)}. ` +
      "Read their message, call the right tool if one applies, then reply in one or two short, polite sentences. " +
      "Never invent amounts; use get_receipt for facts.",
    user: text,
    tools: replyTools,
    run: toolRunner({
      receipt: () =>
        JSON.stringify({
          place: bill.merchant,
          date: bill.date.toDateString(),
          items: share?.items,
          taxAndTipShare: usd(share?.taxTipCents ?? 0),
          total: usd(debt.amountCents),
          link: `${process.env.PUBLIC_BASE_URL ?? "http://localhost:3000"}/r/${bill._id}`,
        }),
      claimedPaid: async () => void (await setStatus("claimed_paid")),
      dispute: async (reason) => {
        await setStatus("disputed");
        console.log(`DISPUTE from ${debt.personName}: ${reason}`);
      },
      optOut: async () => void (await setStatus("opted_out")),
      post: async () => "cannot post: no photo on file for this debt",
    }),
  });

  if (reply) await send(debt, reply);
}

// npm run reply -- "+15551234567" "sent it on venmo"
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [phone, ...rest] = process.argv.slice(2);
  if (!phone || rest.length === 0) throw new Error('usage: npm run reply --workspace services/agent -- "+1555..." "message"');
  await handleInbound(phone, rest.join(" "));
  await closeDb();
}
