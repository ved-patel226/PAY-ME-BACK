import { config } from "./config.ts";
import { markAgentStart } from "./converse.ts";
import { runInstagramReplies } from "./igReply.ts";
import { runPayAgents } from "./payAgent.ts";
import { runTick } from "./tick.ts";

console.log(
  `agent up: model=${config.simModel}${config.lm.openrouter ? " (openrouter)" : ""} send=${config.sendMode} reminders@${config.reminderHours.join("/")}h x${config.timeScale}`,
);
console.log(
  `pay agents: heartbeat ${config.payAgent.heartbeatMs / 1000}s x${config.payAgent.intervals} after first, penalty after ${config.payAgent.penaltyAfterMs / 1000}s, instagram=${config.penalty.mode}`,
);

await markAgentStart();

let running = false;
async function loop() {
  if (running) return;
  running = true;
  try {
    const n = await runTick();
    if (n) console.log(`tick: sent ${n}`);
  } catch (e) {
    console.error("tick failed:", (e as Error).message);
  } finally {
    running = false;
  }
}

await loop();
setInterval(loop, config.tickSeconds * 1000);

// Payment agents step every second; each one decides itself whether a heartbeat or the deadline is due.
let paying = false;
setInterval(async () => {
  if (paying) return;
  paying = true;
  try {
    await runPayAgents();
  } catch (e) {
    console.error("pay agents failed:", (e as Error).message);
  } finally {
    paying = false;
  }
}, 1000);

// Instagram DMs: answer whatever the webhook queued.
if (config.sendMode === "instagram") {
  let replying = false;
  setInterval(async () => {
    if (replying) return;
    replying = true;
    try {
      await runInstagramReplies();
    } catch (e) {
      console.error("instagram replies failed:", (e as Error).message);
    } finally {
      replying = false;
    }
  }, 1000);
}
