import { MongoClient, type Db } from "mongodb";

// Reuse one client across dev hot-reloads so we don't leak connections.
const g = globalThis as unknown as { _mongo?: Promise<MongoClient> };

function client(): Promise<MongoClient> {
  const uri = process.env.MONGODB_URI;
  if (!uri) throw new Error("MONGODB_URI is not set");
  return (g._mongo ??= new MongoClient(uri, { serverSelectionTimeoutMS: 5000 }).connect());
}

export async function getDb(): Promise<Db> {
  return (await client()).db(process.env.MONGODB_DB ?? "expedition");
}

export interface UploadDoc {
  analysis: unknown;
  created_at: Date;
}


export interface ParticipantDoc {
  id: string;
  name: string;
  /** Legacy: WhatsApp number from before onboarding switched to Instagram. */
  phone?: string;
  /** Secret given to the participant's browser at join time; proves it's them when withdrawing consent. */
  withdraw_token?: string;
  /** JPEG data URL (client-resized, up to 1440px), required feet photo. This is what gets posted. */
  image?: string;
  /** 256px copy of `image` for the pages. Missing on older entries. */
  thumb?: string;
  /** Indexes into the receipt's items. */
  items: number[];
  joined_at: Date;
  /** Instagram handle without the @, mentioned if their photo is posted. */
  ig_username?: string;
  /** When they explicitly agreed that their photo is posted if they don't pay in time. */
  consent_at?: Date;
  /** When they withdrew that consent. The agent never posts after this. */
  consent_revoked_at?: Date;
  /** They confirmed they are 18 or older. */
  adult?: boolean;
  /** Set by the host once they've paid. */
  paid_at?: Date;
  /** Instagram media id, once their photo was posted. */
  published_media_id?: string;
}

/** Public state of one payment agent, written by services/agent (payAgent.ts). Holds no phones, photos or handles. */
export interface AgentDoc {
  code: string;
  merchant: string | null;
  status: "running" | "finished";
  mode: "dry" | "live";
  started_at: Date;
  deadline_at: Date;
  heartbeat_ms: number;
  heartbeats: number;
  last_heartbeat_at: Date | null;
  next_heartbeat_at: Date | null;
  thinking: string | null;
  activity: string;
  participants: {
    id: string; name: string; owed_cents: number; paid: boolean; reminders: number;
    consent: "given" | "revoked" | "missing";
    penalty: "waiting" | "paid" | "blocked" | "publishing" | "posted" | "dry_run" | "failed";
    penalty_note?: string; post_url?: string;
  }[];
  log: { at: Date; kind: string; text: string }[];
  finished_at?: Date;
  updated_at: Date;
}

export async function agentsCol() {
  return (await getDb()).collection<AgentDoc>("pay_agents");
}
/** One receipt being split: its own document in the `receipts` collection, with every participant embedded. */
export interface ReceiptDoc {
  /** Public share code used in /j/[code]. */
  code: string;
  host_token: string;
  /** Google account (`sub`) and email of the host who scanned it. */
  host_sub: string;
  host_email: string;
  status: "active" | "closed";
  /** Whether the host has pressed Start. */
  started: boolean;
  started_at?: Date;
  /** Everything read from the scanned receipt: merchant, items, totals. */
  receipt: import("./receipt").Receipt;
  /** Each participant: name, Instagram handle, feet photo, and the item indexes they picked. */
  participants: ParticipantDoc[];
  created_at: Date;
}
/** Parent document: the Google account,. */
export interface UserDoc {
  google_sub: string;
  email: string;
  name: string;
  picture?: string;
  created_at: Date;
  last_login: Date;
}

let usersIndexed: Promise<unknown> | undefined;
/** Users collection (Google accounts only). */
export async function usersCol() {
  const col = (await getDb()).collection<UserDoc>("users");
  usersIndexed ??= col.createIndex({ google_sub: 1 }, { unique: true }).catch((e) => { usersIndexed = undefined; throw e; });
  await usersIndexed;
  return col;
}

let indexed: Promise<unknown> | undefined;
/** Receipts collection; ensures the indexes the share-code and host lookups depend on exist. */
export async function receiptsCol() {
  const col = (await getDb()).collection<ReceiptDoc>("receipts");
  indexed ??= Promise.all([
    col.createIndex({ code: 1 }, { unique: true }),
    col.createIndex({ host_sub: 1, status: 1 }),
  ]).catch((e) => { indexed = undefined; throw e; });
  await indexed;
  return col;
}

/** Find a receipt by share code. */
export async function findReceipt(code: string): Promise<ReceiptDoc | null> {
  return (await receiptsCol()).findOne({ code });
}
