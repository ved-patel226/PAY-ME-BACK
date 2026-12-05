import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/session";
import { getDb, type UserDoc } from "@/lib/db";
import { searchDirectory, type Person } from "@/lib/slack";

export const runtime = "nodejs";

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

export async function GET(req: Request) {
  if (!(await getSessionUser())) return NextResponse.json({ error: "sign in first" }, { status: 401 });
  const q = new URL(req.url).searchParams.get("q")?.trim() ?? "";
  if (q.length < 2) return NextResponse.json({ people: [] });

  const found = new Map<string, Person>();
  // Slack workspace directory first (if a bot token is configured), then people who've signed in here.
  try {
    for (const p of await searchDirectory(q)) found.set(p.id, p);
  } catch (e) {
    console.warn("[people] slack directory failed:", (e as Error).message);
  }
  try {
    const docs = await (await getDb())
      .collection<UserDoc>("users")
      .find({ name: { $regex: escapeRe(q), $options: "i" } })
      .limit(8)
      .toArray();
    for (const d of docs) if (!found.has(d._id)) found.set(d._id, { id: d._id, name: d.name, picture: d.picture });
  } catch (e) {
    console.warn("[people] user lookup failed:", (e as Error).message);
  }
  return NextResponse.json({ people: [...found.values()].slice(0, 8) });
}
