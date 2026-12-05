import { config } from "./config.ts";
import type { DebtDoc } from "./db.ts";

const HOUR = 3_600_000;

/** Next reminder stage due for this debt, or null if none is due (or the ladder is finished). */
export function dueStage(debt: DebtDoc, now = new Date()): number | null {
  if (debt.status !== "unpaid") return null;
  const stage = debt.reminderCount;
  if (stage >= config.reminderHours.length) return null;
  const ageHours = (now.getTime() - debt.createdAt.getTime()) / HOUR;
  return ageHours * config.timeScale >= config.reminderHours[stage] ? stage : null;
}
