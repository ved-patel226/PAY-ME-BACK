import { config } from "./config.ts";

export type Msg =
  | { role: "system" | "user"; content: string }
  | { role: "assistant"; content: string | null; tool_calls?: ToolCall[] }
  | { role: "tool"; tool_call_id: string; content: string };

export interface ToolCall {
  id: string;
  type: "function";
  function: { name: string; arguments: string };
}

export interface ToolDef {
  name: string;
  description: string;
  parameters: Record<string, unknown>;
}

/** Remove <think> blocks that some local reasoning models leak into content. */
const clean = (s: string) => s.replace(/<think>[\s\S]*?<\/think>/g, "").trim();

/** One chat completion against LM Studio's OpenAI-compatible server. */
export async function chat(messages: Msg[], tools?: ToolDef[], timeoutMs = config.lm.timeoutMs, model = config.lm.model, opts: { maxTokens?: number; noThink?: boolean } = {}) {
  const res = await fetch(`${config.lm.url}/chat/completions`, {
    method: "POST",
    signal: AbortSignal.timeout(timeoutMs),
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      model,
      temperature: 0.7,
      ...(opts.maxTokens && { max_tokens: opts.maxTokens }),
      ...(opts.noThink && { reasoning_effort: "none" }),
      messages,
      ...(tools && {
        tools: tools.map((t) => ({ type: "function", function: t })),
        tool_choice: "auto",
      }),
    }),
  });
  if (!res.ok) throw new Error(`LM Studio ${res.status}: ${await res.text()}`);
  const m = (await res.json())?.choices?.[0]?.message;
  if (!m) throw new Error("LM Studio returned no message");
  return {
    text: clean(m.content ?? ""),
    toolCalls: (m.tool_calls ?? []) as ToolCall[],
  };
}

/**
 * Run a tool-calling loop until the model answers in plain text (or we hit maxSteps).
 * `run` executes a tool and returns a string result for the model.
 */
export async function runAgent(opts: {
  system: string;
  user: string;
  /** Earlier turns of the conversation, placed between the system prompt and `user`. */
  history?: Msg[];
  tools: ToolDef[];
  model?: string;
  timeoutMs?: number;
  noThink?: boolean;
  run: (name: string, args: Record<string, unknown>) => Promise<string>;
  maxSteps?: number;
}): Promise<string> {
  const messages: Msg[] = [
    { role: "system", content: opts.system },
    ...(opts.history ?? []),
    { role: "user", content: opts.user },
  ];
  for (let step = 0; step < (opts.maxSteps ?? 4); step++) {
    const { text, toolCalls } = await chat(messages, opts.tools, opts.timeoutMs, opts.model, { noThink: opts.noThink });
    if (toolCalls.length === 0) return text;
    messages.push({ role: "assistant", content: text || null, tool_calls: toolCalls });
    for (const call of toolCalls) {
      let result: string;
      try {
        result = await opts.run(call.function.name, JSON.parse(call.function.arguments || "{}"));
      } catch (e) {
        result = `error: ${(e as Error).message}`;
      }
      messages.push({ role: "tool", tool_call_id: call.id, content: result });
    }
  }
  return "";
}
