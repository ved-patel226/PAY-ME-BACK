import { z } from "zod";

/** Same LMSTUDIO_* vars as apps/web, so one .env.local drives both. */
const Env = z.object({
  LMSTUDIO_URL: z.string().url().default("http://localhost:1234/v1"),
  LMSTUDIO_MODEL: z.string().default("qwen/qwen3.5-9b"),
  LMSTUDIO_TIMEOUT_MS: z.coerce.number().int().positive().default(120_000),

  MONGODB_URI: z.string().default("mongodb://localhost:27017"),
  MONGODB_DB: z.string().default("expedition"),

  /** "console" logs messages only (default, safe). "twilio" really sends SMS. */
  SEND_MODE: z.enum(["console", "twilio"]).default("console"),

  /** Hours after the debt is created at which reminder 1, 2, 3... go out. */
  REMINDER_HOURS: z.string().default("24,36,48"),
  /** Speeds up time for demos: 60 makes "24h" fire after 24 minutes. */
  TIME_SCALE: z.coerce.number().positive().default(1),
  /** How often the loop checks for due reminders. */
  TICK_SECONDS: z.coerce.number().int().positive().default(60),
  /** Used to build the receipt link in messages. */
  PUBLIC_BASE_URL: z.string().default("http://localhost:3000"),
});

const env = Env.parse(process.env);

const base = env.LMSTUDIO_URL.replace(/\/+$/, "");

export const config = {
  lm: { url: base.endsWith("/v1") ? base : `${base}/v1`, model: env.LMSTUDIO_MODEL, timeoutMs: env.LMSTUDIO_TIMEOUT_MS },
  mongo: { uri: env.MONGODB_URI, db: env.MONGODB_DB },
  sendMode: env.SEND_MODE,
  reminderHours: env.REMINDER_HOURS.split(",").map((h) => Number(h.trim())).filter((h) => h > 0),
  timeScale: env.TIME_SCALE,
  tickSeconds: env.TICK_SECONDS,
  publicBaseUrl: env.PUBLIC_BASE_URL.replace(/\/+$/, ""),
} as const;
