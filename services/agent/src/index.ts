import { config } from "./config.ts";
import { runTick } from "./tick.ts";

console.log(
  `agent up: model=${config.lm.model} send=${config.sendMode} reminders@${config.reminderHours.join("/")}h x${config.timeScale}`,
);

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
