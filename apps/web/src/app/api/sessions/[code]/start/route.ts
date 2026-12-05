import { NextResponse } from "next/server";
import { findReceipt, receiptsCol } from "@/lib/db";

export const runtime = "nodejs";

/** Host-only: finalize the split. Closes the link so nobody else can join or change picks. */
export async function POST(req: Request, { params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const s = await findReceipt(code);
  if (!s) return NextResponse.json({ error: "This link isn't valid." }, { status: 404 });
  if (req.headers.get("x-host-token") !== s.host_token) return NextResponse.json({ error: "Only the host can start." }, { status: 403 });
  if (s.participants.length === 0) return NextResponse.json({ error: "Wait for at least one person to join." }, { status: 400 });

  await (await receiptsCol()).updateOne(
    { code },
    { $set: { status: "closed", started: true, started_at: new Date() } },
  );
  return NextResponse.json({ ok: true });
}
