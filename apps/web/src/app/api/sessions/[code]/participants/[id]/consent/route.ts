import { NextResponse } from "next/server";
import { z } from "zod";
import { findReceipt, receiptsCol } from "@/lib/db";

export const runtime = "nodejs";

const Body = z.object({ phone: z.string().trim().max(30) });

/**
 * A participant withdraws consent to having their photo posted. Allowed any time before it is posted.
 * They prove it's them with the phone number they joined with; withdrawing only ever prevents a post.
 */
export async function DELETE(req: Request, { params }: { params: Promise<{ code: string; id: string }> }) {
  const { code, id } = await params;
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "phone required" }, { status: 400 });

  const s = await findReceipt(code);
  if (!s) return NextResponse.json({ error: "This link isn't valid." }, { status: 404 });
  const p = s.participants.find((x) => x.id === id);
  const digits = parsed.data.phone.replace(/\D/g, "");
  if (!p || !digits || p.phone.replace(/\D/g, "") !== digits) return NextResponse.json({ error: "That doesn't match." }, { status: 403 });
  if (p.published_media_id) return NextResponse.json({ error: "Your photo was already posted." }, { status: 409 });

  await (await receiptsCol()).updateOne(
    { code, "participants.id": id },
    { $set: { "participants.$.consent_revoked_at": new Date() } },
  );
  return NextResponse.json({ ok: true });
}
