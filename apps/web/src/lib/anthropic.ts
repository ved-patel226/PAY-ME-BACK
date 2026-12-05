import Anthropic from "@anthropic-ai/sdk";

export const anthropic = new Anthropic(); // reads ANTHROPIC_API_KEY
export const MODEL = process.env.ANTHROPIC_MODEL ?? "claude-sonnet-5-5";
