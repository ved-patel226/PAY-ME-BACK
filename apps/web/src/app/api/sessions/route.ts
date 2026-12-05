import { NextResponse } from "next/server";
import { randomBytes } from "node:crypto";
import { Receipt } from "@/lib/receipt";
import { getUser } from "@/lib/auth";
import { getDb, type SessionDoc } from "@/lib/db";

export const runtime = "nodejs";

/** Host creates a session from a scanned receipt and gets back the shareable code. */
export async function POST(req: Request) {
  const user = await getUser();
  if (!user) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  const parsed = Receipt.safeParse((await req.json().catch(() => null))?.receipt);
  if (!parsed.success) return NextResponse.json({ error: "valid receipt required" }, { status: 400 });

  const code = randomBytes(6).toString("base64url");
  const host_token = randomBytes(24).toString("base64url");
  try {
    await (await getDb()).collection<SessionDoc>("sessions").insertOne({
      code, host_sub: user.sub, host_token, receipt: parsed.data, participants: [], created_at: new Date(),
    });
  } catch (e) {
    console.error("[sessions] create failed:", e);
    return NextResponse.json({ error: "could not create the link" }, { status: 500 });
  }
  return NextResponse.json({ code, hostToken: host_token });
}
