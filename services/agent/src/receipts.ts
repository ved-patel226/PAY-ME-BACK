import { getDb } from "./db.ts";
import { splitCents } from "./split.ts";

/**
 * The web app's `receipts` collection (see apps/web/src/lib/db.ts), read by the payment agent.
 * Only the fields the agent uses are typed here.
 */
export interface ReceiptParticipant {
  id: string;
  name: string;
  /** Legacy: only on participants who joined before onboarding dropped phone numbers. */
  phone?: string;
  /** JPEG data URL the participant uploaded themselves. */
  image?: string;
  items: number[];
  ig_username?: string;
  /** When they ticked "post my photo if I don't pay". Required before anything is posted. */
  consent_at?: Date;
  consent_revoked_at?: Date;
  /** They confirmed they are 18 or older. */
  adult?: boolean;
  /** Set by the host once the money arrives. */
  paid_at?: Date;
  /** Instagram media id once their penalty went out, so it is never posted twice. */
  published_media_id?: string;
}

export interface ReceiptRecord {
  code: string;
  /** Google account (`sub`) of the host, a key into the web app's `users` collection. */
  host_sub?: string;
  started: boolean;
  started_at?: Date;
  receipt: {
    merchant: string | null;
    items: { name: string; quantity: number; price: number }[];
    subtotal: number | null;
    tax: number | null;
    tip: number | null;
    total: number | null;
  };
  participants: ReceiptParticipant[];
}

export type PenaltyState =
  | "waiting" // deadline not reached
  | "paid" // paid in time, nothing happens
  | "blocked" // a consent gate failed, nothing will be posted
  | "publishing" // claimed, upload/post in progress
  | "posted"
  | "dry_run" // PENALTY_MODE=dry: logged only
  | "failed";

/** Public, PII-free view of one participant, as served by /api/agents. */
export interface AgentParticipant {
  id: string;
  name: string;
  owed_cents: number;
  paid: boolean;
  reminders: number;
  consent: "given" | "revoked" | "missing";
  penalty: PenaltyState;
  penalty_note?: string;
  post_url?: string;
}

export interface AgentLogEntry {
  at: Date;
  kind: "start" | "think" | "heartbeat" | "paid" | "penalty" | "error" | "done";
  text: string;
}

/** One payment agent per started receipt, in the `pay_agents` collection. Everything in it is public. */
export interface AgentDoc {
  code: string;
  merchant: string | null;
  /** The host's name, from their Google account; used in the reminders. */
  host_name?: string | null;
  status: "running" | "finished";
  mode: "dry" | "live";
  started_at: Date;
  deadline_at: Date;
  heartbeat_ms: number;
  heartbeats: number;
  last_heartbeat_at: Date | null;
  next_heartbeat_at: Date | null;
  /** The model's latest reasoning about how to word the nudge. */
  thinking: string | null;
  /** "thinking", "sending", "posting", "idle": what it is doing right now. */
  activity: string;
  participants: AgentParticipant[];
  log: AgentLogEntry[];
  finished_at?: Date;
  updated_at: Date;
}

export async function payCollections() {
  const db = await getDb();
  const agents = db.collection<AgentDoc>("pay_agents");
  return { receipts: db.collection<ReceiptRecord>("receipts"), agents };
}

/** The host's display name from the web app's `users` collection, or null if unknown. */
export async function hostName(r: ReceiptRecord): Promise<string | null> {
  if (!r.host_sub) return null;
  const user = await (await getDb()).collection<{ google_sub: string; name?: string }>("users").findOne({ google_sub: r.host_sub });
  return user?.name?.trim() || null;
}

let indexed: Promise<unknown> | undefined;
export async function ensurePayIndexes() {
  const { agents } = await payCollections();
  indexed ??= agents.createIndex({ code: 1 }, { unique: true }).catch((e) => { indexed = undefined; throw e; });
  await indexed;
}

const cents = (dollars: number | null | undefined) => Math.round((dollars ?? 0) * 100);

/**
 * What each participant owes: each item they picked is split evenly between everyone who picked it,
 * and tax + tip are shared in proportion to the item subtotal. The host pays for anything nobody picked.
 */
export function owedCents(r: ReceiptRecord): Map<string, number> {
  const items = new Map(r.participants.map((p) => [p.id, 0]));
  r.receipt.items.forEach((item, n) => {
    const who = r.participants.filter((p) => p.items.includes(n));
    if (!who.length) return;
    splitCents(cents(item.price), who.length).forEach((c, i) => items.set(who[i].id, items.get(who[i].id)! + c));
  });

  const itemsTotal = r.receipt.items.reduce((s, i) => s + cents(i.price), 0);
  const subtotal = cents(r.receipt.subtotal) || itemsTotal;
  const extras =
    r.receipt.total != null && r.receipt.subtotal != null
      ? Math.max(0, cents(r.receipt.total) - cents(r.receipt.subtotal))
      : cents(r.receipt.tax) + cents(r.receipt.tip);

  const owed = new Map<string, number>();
  for (const [id, c] of items) owed.set(id, c + (subtotal ? Math.round((extras * c) / subtotal) : 0));
  return owed;
}
