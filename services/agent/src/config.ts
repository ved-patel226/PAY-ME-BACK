import { z } from "zod";

/** Same LMSTUDIO_* vars as apps/web, so one .env.local drives both. */
const Env = z.object({
  LMSTUDIO_URL: z.string().url().default("http://localhost:1234/v1"),
  LMSTUDIO_MODEL: z.string().default("qwen/qwen3.5-9b"),
  LMSTUDIO_TIMEOUT_MS: z.coerce.number().int().positive().default(120_000),


  OPENROUTER_API_KEY: z.string().optional(),
  OPENROUTER_URL: z.string().url().default("https://openrouter.ai/api/v1"),
  OPENROUTER_MODEL: z.string().default("qwen/qwen3-14b"),

  MONGODB_URI: z.string().default("mongodb://localhost:27017"),
  MONGODB_DB: z.string().default("expedition"),

  /** "instagram" DMs receipt participants by their ig_username (they must have DMed the account in the last 24h). */
  SEND_MODE: z.enum(["console", "whatsapp", "instagram", "sim"]).default("console"),
  WHATSAPP_SEND_URL: z.string().url().default("http://127.0.0.1:3100/send"),

  SIM_MODEL: z.string().optional(),
  SIM_REASONING: z.preprocess((v) => (typeof v === "string" ? v.trim().toLowerCase() : v), z.enum(["none", "low", "medium", "high"]).default("none")),

  REMINDER_HOURS: z.string().default("24,36,48"),
  TIME_SCALE: z.coerce.number().positive().default(1),
  TICK_SECONDS: z.coerce.number().int().positive().default(60),
  PUBLIC_BASE_URL: z.string().default("http://localhost:3000"),

  HEARTBEAT_SECONDS: z.coerce.number().positive().default(10),
  HEARTBEAT_INTERVALS: z.coerce.number().int().min(0).default(5),
  PENALTY_MODE: z.enum(["dry", "live"]).default("dry"),
  HEARTBEAT_LLM_TIMEOUT_MS: z.coerce.number().int().positive().default(8_000),
  IG_ID: z.string().default("17841464931440750"),
  IG_TOKEN: z.string().optional(),
  GRAPH_BASE: z.string().default("https://graph.facebook.com/v26.0"),
  /** Instagram Messaging API (SEND_MODE=instagram). Sends from IG_ID unless a Facebook Page id is given; the token needs instagram_manage_messages. */
  IG_MESSAGING_PAGE_ID: z.string().optional(),
  IG_MESSAGING_TOKEN: z.string().optional(),
  CLOUDINARY_CLOUD_NAME: z.string().optional(),
  CLOUDINARY_UPLOAD_PRESET: z.string().optional(),
});

const env = Env.parse(process.env);

const base = env.LMSTUDIO_URL.replace(/\/+$/, "");

const openrouter = Boolean(env.OPENROUTER_API_KEY);
const lm = openrouter
  ? { url: env.OPENROUTER_URL.replace(/\/+$/, ""), model: env.OPENROUTER_MODEL, apiKey: env.OPENROUTER_API_KEY, openrouter }
  : { url: base.endsWith("/v1") ? base : `${base}/v1`, model: env.LMSTUDIO_MODEL, apiKey: undefined, openrouter };

export const config = {
  lm: { ...lm, timeoutMs: env.LMSTUDIO_TIMEOUT_MS },
  mongo: { uri: env.MONGODB_URI, db: env.MONGODB_DB },
  sendMode: env.SEND_MODE,
  simModel: env.SIM_MODEL ?? lm.model,
  simReasoning: env.SIM_REASONING,
  whatsappSendUrl: env.WHATSAPP_SEND_URL,
  instagram: { pageId: env.IG_MESSAGING_PAGE_ID || env.IG_ID, token: env.IG_MESSAGING_TOKEN, graphBase: env.GRAPH_BASE.replace(/\/+$/, "") },
  reminderHours: env.REMINDER_HOURS.split(",").map((h) => Number(h.trim())).filter((h) => h > 0),
  timeScale: env.TIME_SCALE,
  tickSeconds: env.TICK_SECONDS,
  publicBaseUrl: env.PUBLIC_BASE_URL.replace(/\/+$/, ""),
  payAgent: {
    heartbeatMs: env.HEARTBEAT_SECONDS * 1000,
    intervals: env.HEARTBEAT_INTERVALS,
    penaltyAfterMs: (env.HEARTBEAT_INTERVALS + 1) * env.HEARTBEAT_SECONDS * 1000,
    llmTimeoutMs: env.HEARTBEAT_LLM_TIMEOUT_MS,
  },
  penalty: {
    mode: env.PENALTY_MODE,
    igId: env.IG_ID,
    igToken: env.IG_TOKEN,
    graphBase: env.GRAPH_BASE.replace(/\/+$/, ""),
    cloudinary: env.CLOUDINARY_CLOUD_NAME && env.CLOUDINARY_UPLOAD_PRESET
      ? { cloud: env.CLOUDINARY_CLOUD_NAME, preset: env.CLOUDINARY_UPLOAD_PRESET }
      : null,
  },
} as const;
