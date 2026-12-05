import { z } from "zod";

/** Same LMSTUDIO_* vars as apps/web, so one .env.local drives both. */
const Env = z.object({
  LMSTUDIO_URL: z.string().url().default("http://localhost:1234/v1"),
  LMSTUDIO_MODEL: z.string().default("qwen/qwen3.5-9b"),
  LMSTUDIO_TIMEOUT_MS: z.coerce.number().int().positive().default(120_000),

  /** Set a key to use OpenRouter instead of LM Studio for every model call. */
  OPENROUTER_API_KEY: z.string().optional(),
  OPENROUTER_URL: z.string().url().default("https://openrouter.ai/api/v1"),
  /** OpenRouter model slug, e.g. "anthropic/claude-haiku-5-5" or "qwen/qwen3-14b". */
  OPENROUTER_MODEL: z.string().default("qwen/qwen3-14b"),

  MONGODB_URI: z.string().default("mongodb://localhost:27017"),
  MONGODB_DB: z.string().default("expedition"),

  /** "console" logs messages only (default, safe). "sim" stores them for the simulator site (npm run sim). "whatsapp" really sends them via services/whatsapp. "twilio" sends real SMS. */
  SEND_MODE: z.enum(["console", "whatsapp", "twilio", "sim"]).default("console"),
  /** Twilio SMS (SEND_MODE=twilio). TWILIO_FROM is your Twilio number in E.164, e.g. +15551234567. */
  TWILIO_ACCOUNT_SID: z.string().optional(),
  TWILIO_AUTH_TOKEN: z.string().optional(),
  TWILIO_FROM: z.string().optional(),
  /** The WhatsApp service's local send endpoint (WHATSAPP_SEND_PORT there). */
  WHATSAPP_SEND_URL: z.string().url().default("http://127.0.0.1:3100/send"),

  /** Optional separate model for texting when SEND_MODE=sim. Defaults to the main model (LMSTUDIO_MODEL, or OPENROUTER_MODEL when a key is set). */
  SIM_MODEL: z.string().optional(),
  /** How hard the sim model reasons before replying: none | low | medium | high. "none" is ~100x cheaper but small models then pick tools unreliably (e.g. opt_out on "nah"); "low" is the middle ground. */
  SIM_REASONING: z.preprocess((v) => (typeof v === "string" ? v.trim().toLowerCase() : v), z.enum(["none", "low", "medium", "high"]).default("none")),

  /** Hours after the debt is created at which reminder 1, 2, 3... go out. */
  REMINDER_HOURS: z.string().default("24,36,48"),
  /** Speeds up time for demos: 60 makes "24h" fire after 24 minutes. */
  TIME_SCALE: z.coerce.number().positive().default(1),
  /** How often the loop checks for due reminders. */
  TICK_SECONDS: z.coerce.number().int().positive().default(60),
  /** Used to build the receipt link in messages. */
  PUBLIC_BASE_URL: z.string().default("http://localhost:3000"),

  /** Payment agent: how often it nags everyone who hasn't paid on a started receipt. */
  HEARTBEAT_SECONDS: z.coerce.number().positive().default(10),
  /**
   * Follow-up nudges after the first message. The photo is posted one heartbeat after the last one,
   * i.e. (HEARTBEAT_INTERVALS + 1) * HEARTBEAT_SECONDS after the first message. 0 = one message, then post.
   */
  HEARTBEAT_INTERVALS: z.coerce.number().int().min(0).default(5),
  /** "dry" logs what it would post (default, safe). "live" really posts to Instagram. */
  PENALTY_MODE: z.enum(["dry", "live"]).default("dry"),
  /** How long the model gets to think per heartbeat before the template is used. */
  HEARTBEAT_LLM_TIMEOUT_MS: z.coerce.number().int().positive().default(8_000),
  IG_ID: z.string().default("17841464931440750"),
  IG_TOKEN: z.string().optional(),
  GRAPH_BASE: z.string().default("https://graph.facebook.com/v26.0"),
  /** Optional: unsigned Cloudinary preset for hosting the photo. Without it the web app serves it at PUBLIC_BASE_URL. */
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
  twilio: { sid: env.TWILIO_ACCOUNT_SID, token: env.TWILIO_AUTH_TOKEN, from: env.TWILIO_FROM },
  simModel: env.SIM_MODEL ?? lm.model,
  simReasoning: env.SIM_REASONING,
  whatsappSendUrl: env.WHATSAPP_SEND_URL,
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
