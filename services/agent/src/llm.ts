import { config } from "./config.ts";

export type Reasoning = "none" | "low" | "medium" | "high";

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

/** One chat completion against an OpenAI-compatible server (LM Studio, or OpenRouter when OPENROUTER_API_KEY is set). */
export async function chat(messages: Msg[], tools?: ToolDef[], timeoutMs = config.lm.timeoutMs, model = config.lm.model, opts: { maxTokens?: number; reasoning?: Reasoning } = {}) {
  const res = await fetch(`${config.lm.url}/chat/completions`, {
    method: "POST",
    signal: AbortSignal.timeout(timeoutMs),
    headers: { "Content-Type": "application/json", ...(config.lm.apiKey && { Authorization: `Bearer ${config.lm.apiKey}` }) },
    body: JSON.stringify({
      model,
      temperature: 0.7,
      ...(opts.maxTokens && { max_tokens: opts.maxTokens }),
      // LM Studio takes reasoning_effort; OpenRouter takes a reasoning object ("none" = off). Unset = model default.
      ...(opts.reasoning && (config.lm.openrouter
        ? { reasoning: opts.reasoning === "none" ? { enabled: false } : { effort: opts.reasoning } }
        : { reasoning_effort: opts.reasoning })),
      messages,
      ...(tools && {
        tools: tools.map((t) => ({ type: "function", function: t })),
        tool_choice: "auto",
      }),
    }),
  });
  if (!res.ok) throw new Error(`${config.lm.openrouter ? "OpenRouter" : "LM Studio"} ${res.status}: ${await res.text()}`);
  const m = (await res.json())?.choices?.[0]?.message;
  if (!m) throw new Error("model returned no message");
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
  /** How much the model may reason. Omit for the model default. */
  reasoning?: Reasoning;
  run: (name: string, args: Record<string, unknown>) => Promise<string>;
  maxSteps?: number;
}): Promise<string> {
  const messages: Msg[] = [
    { role: "system", content: opts.system },
    ...(opts.history ?? []),
    { role: "user", content: opts.user },
  ];
  for (let step = 0; step < (opts.maxSteps ?? 4); step++) {
    const { text, toolCalls } = await chat(messages, opts.tools, opts.timeoutMs, opts.model, { reasoning: opts.reasoning, ...(opts.reasoning === "none" && { maxTokens: 200 }) });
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
