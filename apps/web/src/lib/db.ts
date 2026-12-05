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
export interface SmsMessageDoc {
  to_number: string;
  body: string;
  twilio_sid?: string;
  status?: string;
  created_at: Date;
}


export interface ParticipantDoc {
  id: string;
  name: string;
  phone: string;
  /** Indexes into the receipt's items. */
  items: number[];
  joined_at: Date;
}
export interface UserDoc {
  google_sub: string;
  email: string;
  name: string;
  picture?: string;
  created_at: Date;
  last_login: Date;
}
export interface SessionDoc {
  code: string;
  host_sub: string;
  host_token: string;
  receipt: import("./receipt").Receipt;
  participants: ParticipantDoc[];
  created_at: Date;
}
