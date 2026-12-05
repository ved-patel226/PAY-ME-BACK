import { pathToFileURL } from "node:url";
import { closeDb, collections } from "./db.ts";
import { loadBill, writeReminder } from "./remind.ts";
import { send } from "./send.ts";
import { dueStage } from "./tone.ts";

/** One pass: find unpaid debts whose next reminder is due and send it. Returns how many went out. */
export async function runTick(now = new Date()): Promise<number> {
  const { debts } = await collections();
  let sent = 0;

  for (const debt of await debts.find({ status: "unpaid" }).toArray()) {
    const stage = dueStage(debt, now);
    if (stage === null) continue;

    // Claim the stage first so overlapping ticks can't double-send (at-most-once).
    const claimed = await debts.findOneAndUpdate(
      { _id: debt._id, status: "unpaid", reminderCount: stage },
      { $set: { lastRemindedAt: now }, $inc: { reminderCount: 1 } },
    );
    if (!claimed) continue;

    const bill = await loadBill(debt);
    if (!bill) continue;
    await send(debt, await writeReminder(debt, bill, stage), stage);
    sent++;
  }
  return sent;
}

// `npm run tick` runs a single pass.
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const n = await runTick();
  console.log(`sent ${n} reminder(s)`);
  await closeDb();
}
