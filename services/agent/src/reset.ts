import { closeDb } from "./db.ts";
import { payCollections } from "./receipts.ts";

/**
 * Let a receipt's people be posted again: clears each participant's published_media_id and deletes the
 * receipt's pay agent, so the running agent starts it over (nudge, then post at the deadline).
 *   npm run reset --workspace services/agent -- <code>
 *   npm run reset --workspace services/agent -- --all
 */
const code = process.argv[2];
if (!code) throw new Error("usage: npm run reset --workspace services/agent -- <receipt code> | --all");

const { receipts, agents } = await payCollections();
const filter = code === "--all" ? {} : { code };
const posted = await receipts
  .find({ ...filter, "participants.published_media_id": { $exists: true } })
  .project<{ code: string; participants: { name: string; published_media_id?: string }[] }>({ code: 1, "participants.name": 1, "participants.published_media_id": 1 })
  .toArray();
for (const r of posted) console.log(`${r.code}: ${r.participants.filter((p) => p.published_media_id).map((p) => p.name).join(", ")}`);

const r = await receipts.updateMany(filter, { $unset: { "participants.$[].published_media_id": "" } });
if (!r.matchedCount) throw new Error(code === "--all" ? "no receipts" : `no receipt with code ${code}`);
const a = await agents.deleteMany(filter);
console.log(`cleared posted markers on ${r.modifiedCount} receipt(s), deleted ${a.deletedCount} agent(s); started receipts from the last 24h restart on the agent's next pass`);
await closeDb();
