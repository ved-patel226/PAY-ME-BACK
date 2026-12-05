import { z } from "zod";

/**
 * Central config for receipt scanning. Everything is overridable via env vars
 * (see .env.example); edit the defaults here to change them project-wide.
 */
const Env = z.object({
  /** "openrouter" uses OpenRouter's hosted models, "lmstudio" a local LM Studio server. */
  RECEIPT_PROVIDER: z.enum(["claude", "lmstudio", "openrouter"]).default("claude"),

  // Claude (reads ANTHROPIC_API_KEY itself via the SDK)
  ANTHROPIC_MODEL: z.string().default("claude-sonnet-5-5"),

  // LM Studio (OpenAI-compatible server)
  LMSTUDIO_URL: z.string().url().default("http://localhost:1234/v1"),
  /** Model ids as shown by GET /v1/models: "qwen/qwen3.5-9b" or "google/gemma-4-e4b". */
  LMSTUDIO_MODEL: z.string().default("qwen/qwen3.5-9b"),
  LMSTUDIO_TIMEOUT_MS: z.coerce.number().int().positive().default(120_000),

  // OpenRouter (OpenAI-compatible). The model must accept images.
  OPENROUTER_API_KEY: z.string().optional(),
  OPENROUTER_URL: z.string().url().default("https://openrouter.ai/api/v1"),
  OPENROUTER_MODEL: z.string().optional(),
  OPENROUTER_TIMEOUT_MS: z.coerce.number().int().positive().default(120_000),
}).superRefine((e, ctx) => {
  if (e.RECEIPT_PROVIDER !== "openrouter") return;
  if (!e.OPENROUTER_API_KEY) ctx.addIssue({ code: "custom", path: ["OPENROUTER_API_KEY"], message: "required when RECEIPT_PROVIDER=openrouter" });
  if (!e.OPENROUTER_MODEL) ctx.addIssue({ code: "custom", path: ["OPENROUTER_MODEL"], message: "required when RECEIPT_PROVIDER=openrouter (a vision model id)" });
});

const env = Env.parse(process.env);

/** Accept "http://host:1234" or ".../v1" (with or without trailing slash). */
function normalizeBase(url: string) {
  const u = url.replace(/\/+$/, "");
  return u.endsWith("/v1") ? u : `${u}/v1`;
}

export const config = {
  receipt: {
    provider: env.RECEIPT_PROVIDER,
    prompt:
      "Extract every line item and its price from this receipt. Use null for totals that aren't printed. Don't invent items.",
    maxTokens: 2048,
  },
  claude: { model: env.ANTHROPIC_MODEL },
  lmstudio: { url: normalizeBase(env.LMSTUDIO_URL), model: env.LMSTUDIO_MODEL, timeoutMs: env.LMSTUDIO_TIMEOUT_MS },
  openrouter: {
    url: env.OPENROUTER_URL.replace(/\/+$/, ""),
    model: env.OPENROUTER_MODEL ?? "",
    apiKey: env.OPENROUTER_API_KEY ?? "",
    timeoutMs: env.OPENROUTER_TIMEOUT_MS,
  },
} as const;
