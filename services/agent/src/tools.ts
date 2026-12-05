import type { ToolDef } from "./llm.ts";

/**
 * The tools the reply agent can call. Shared by reply.ts (real debts) and sim.ts (simulator) so both
 * environments expose exactly the same tools; only the ToolCtx behind them differs.
 */
export const replyTools: ToolDef[] = [
  {
    name: "get_receipt",
    description: "Get the original receipt details (place, date, their items, tax/tip share, link) to answer questions about what they owe.",
    parameters: { type: "object", properties: {}, additionalProperties: false },
  },
  {
    name: "mark_claimed_paid",
    description: "The person says they already paid (Venmo, cash, etc). Stops reminders until the owner confirms.",
    parameters: { type: "object", properties: {}, additionalProperties: false },
  },
  {
    name: "dispute",
    description: "The person disagrees with the amount or says an item isn't theirs. Stops reminders and flags it for the owner.",
    parameters: { type: "object", properties: { reason: { type: "string" } }, required: ["reason"] },
  },
  {
    name: "opt_out",
    description: "The person asks to stop receiving messages (stop, unsubscribe, leave me alone).",
    parameters: { type: "object", properties: {}, additionalProperties: false },
  },
];

/** What each tool does in a given environment. */
export interface ToolCtx {
  receipt(): string | Promise<string>;
  claimedPaid(): Promise<void>;
  dispute(reason: string): Promise<void>;
  optOut(): Promise<void>;
}

export const toolRunner = (ctx: ToolCtx) => async (name: string, args: Record<string, unknown>): Promise<string> => {
  switch (name) {
    case "get_receipt":
      return ctx.receipt();
    case "mark_claimed_paid":
      await ctx.claimedPaid();
      return "ok, reminders paused until the owner confirms";
    case "dispute":
      await ctx.dispute(String(args.reason ?? ""));
      return "ok, flagged for the owner";
    case "opt_out":
      await ctx.optOut();
      return "ok, they will not be messaged again";
    default:
      return "unknown tool";
  }
};
