import { closeDb } from "./db.ts";
import { payCollections } from "./receipts.ts";

/**
 * Let a receipt's people be posted again: clears each participant's published_media_id and deletes the
 * receipt's pay agent, so the running agent starts it over (nudge, then post at the deadline).
 *   npm run reset --workspace services/agent -- <code>
 */
const code = process.argv[2];
if (!code) throw new Error("usage: npm run reset --workspace services/agent -- <receipt code>");

const { receipts, agents } = await payCollections();
const r = await receipts.updateOne({ code }, { $unset: { "participants.$[].published_media_id": "" } });
if (!r.matchedCount) throw new Error(`no receipt with code ${code}`);
const a = await agents.deleteOne({ code });
console.log(`${code}: cleared posted markers${a.deletedCount ? ", agent deleted (it restarts on the next pass if the agent is running)" : ""}`);
await closeDb();
