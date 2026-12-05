import { NextResponse } from "next/server";
import { findReceipt, receiptsCol } from "@/lib/db";

export const runtime = "nodejs";

/** Host-only: mark a participant as paid (POST) or not paid (DELETE). The payment agent stops nagging them. */
async function setPaid(req: Request, params: Promise<{ code: string; id: string }>, paid: boolean) {
  const { code, id } = await params;
  const s = await findReceipt(code);
  if (!s) return NextResponse.json({ error: "This link isn't valid." }, { status: 404 });
  if (req.headers.get("x-host-token") !== s.host_token) return NextResponse.json({ error: "Only the host can do this." }, { status: 403 });
  const p = s.participants.find((x) => x.id === id);
  if (!p) return NextResponse.json({ error: "No such person." }, { status: 404 });
  if (!paid && p.published_media_id) return NextResponse.json({ error: "Their photo was already posted." }, { status: 409 });

  await (await receiptsCol()).updateOne(
    { code, "participants.id": id },
    paid ? { $set: { "participants.$.paid_at": new Date() } } : { $unset: { "participants.$.paid_at": "" } },
  );
  return NextResponse.json({ ok: true });
}

export function POST(req: Request, { params }: { params: Promise<{ code: string; id: string }> }) {
  return setPaid(req, params, true);
}
export function DELETE(req: Request, { params }: { params: Promise<{ code: string; id: string }> }) {
  return setPaid(req, params, false);
}
