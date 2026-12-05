import { MongoClient, ObjectId, type Db } from "mongodb";
import { config } from "./config.ts";

export type DebtStatus = "unpaid" | "claimed_paid" | "paid" | "disputed" | "opted_out";

export interface BillItem {
  name: string;
  priceCents: number;
  /** Everyone who shares this item; the price is split evenly between them. */
  assignedTo: string[];
}

/** One receipt. Keeps the original image key and scan so the agent can cite it. */
export interface BillDoc {
  _id: ObjectId;
  ownerName: string;
  merchant: string | null;
  /** Date of the meal. */
  date: Date;
  /** Optional reference to the original receipt photo. */
  receiptKey: string | null;
  items: BillItem[];
  taxCents: number;
  tipCents: number;
  /** Everyone splitting the bill; tax and tip are divided evenly among them. */
  people: string[];
  createdAt: Date;
}

/** What one person owes on one bill. */
export interface DebtDoc {
  _id: ObjectId;
  billId: ObjectId;
  personName: string;
  phone: string;
  amountCents: number;
  status: DebtStatus;
  reminderCount: number;
  lastRemindedAt: Date | null;
  createdAt: Date;
}

export interface AgentMessageDoc {
  debtId: ObjectId;
  direction: "out" | "in";
  body: string;
  /** Tone stage for outgoing reminders (0 = friendly). */
  stage?: number;
  createdAt: Date;
}

const g = globalThis as unknown as { _agentMongo?: Promise<MongoClient> };

export async function getDb(): Promise<Db> {
  g._agentMongo ??= new MongoClient(config.mongo.uri, { serverSelectionTimeoutMS: 5000 }).connect();
  return (await g._agentMongo).db(config.mongo.db);
}

export async function collections() {
  const db = await getDb();
  return {
    bills: db.collection<BillDoc>("bills"),
    debts: db.collection<DebtDoc>("debts"),
    messages: db.collection<AgentMessageDoc>("agent_messages"),
  };
}

export async function closeDb() {
  if (g._agentMongo) await (await g._agentMongo).close();
  g._agentMongo = undefined;
}
