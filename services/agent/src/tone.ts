import { config } from "./config.ts";
import type { DebtDoc } from "./db.ts";

const HOUR = 3_600_000;

/** Stage -> instruction for the writer. The ladder from IDEA.md. */
export const TONES = [
  "Friendly and casual. A light nudge, assume they just forgot.",
  "Still polite but a bit firmer. 'Still waiting on...' energy. Mention it's been a day or so.",
  "Dry and mildly embarrassing: let them know the owner has now mentioned this to everyone. Playful, never insulting or threatening.",
] as const;

/** Next reminder stage due for this debt, or null if none is due (or the ladder is finished). */
export function dueStage(debt: DebtDoc, now = new Date()): number | null {
  if (debt.status !== "unpaid") return null;
  const stage = debt.reminderCount;
  if (stage >= config.reminderHours.length) return null;
  const ageHours = (now.getTime() - debt.createdAt.getTime()) / HOUR;
  return ageHours * config.timeScale >= config.reminderHours[stage] ? stage : null;
}

export function toneFor(stage: number): string {
  return TONES[Math.min(stage, TONES.length - 1)];
}
