import { NextResponse } from "next/server";
import { randomBytes } from "node:crypto";
import { Receipt } from "@/lib/receipt";
import { getUser } from "@/lib/auth";
import { receiptsCol } from "@/lib/db";

export const runtime = "nodejs";

/** Host creates a session from a scanned receipt and gets back the shareable code. */
export async function POST(req: Request) {
  const user = await getUser();
  if (!user) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  const body = await req.json().catch(() => null);
  const parsed = Receipt.safeParse(body?.receipt);
  if (!parsed.success) return NextResponse.json({ error: "valid receipt required" }, { status: 400 });
  const existing = body?.existing === "delete" || body?.existing === "keep" ? body.existing : undefined;

  // A host with a live receipt must say what happens to it before starting another.
  const col = await receiptsCol();
  const active = await col.find({ host_sub: user.sub, status: "active" }).sort({ created_at: 1 }).toArray();
  if (active.length && !existing) {
    const a = active[active.length - 1];
    return NextResponse.json(
      { error: "active_receipt", active: { code: a.code, hostToken: a.host_token, merchant: a.receipt.merchant, joined: a.participants.length } },
      { status: 409 },
    );
  }
  if (active.length && existing === "delete") {
    await col.deleteMany({ host_sub: user.sub, status: "active" });
  }

  const code = randomBytes(6).toString("base64url");
  const host_token = randomBytes(24).toString("base64url");
  try {
    const r = await col.insertOne({
      code, host_token, host_sub: user.sub, host_email: user.email, status: "active", started: false,
      receipt: parsed.data, participants: [], created_at: new Date(),
    });
    if (!r.acknowledged) throw new Error("not acknowledged");
  } catch (e) {
    console.error("[sessions] create failed:", e);
    return NextResponse.json({ error: "could not create the link" }, { status: 500 });
  }
  return NextResponse.json({ code, hostToken: host_token });
}
