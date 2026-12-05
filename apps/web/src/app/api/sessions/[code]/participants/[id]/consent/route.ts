import { NextResponse } from "next/server";
import { z } from "zod";
import { findReceipt, receiptsCol } from "@/lib/db";

export const runtime = "nodejs";

/** `token` from joining; `phone` only for people who joined before onboarding dropped phone numbers. */
const Body = z.object({ token: z.string().max(100).optional(), phone: z.string().trim().max(30).optional() });

/**
 * A participant withdraws consent to having their photo posted. Allowed any time before it is posted.
 * They prove it's them with the token their browser got when they joined; withdrawing only ever prevents a post.
 */
export async function DELETE(req: Request, { params }: { params: Promise<{ code: string; id: string }> }) {
  const { code, id } = await params;
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "token required" }, { status: 400 });

  const s = await findReceipt(code);
  if (!s) return NextResponse.json({ error: "This link isn't valid." }, { status: 404 });
  const p = s.participants.find((x) => x.id === id);
  const { token, phone } = parsed.data;
  const digits = phone?.replace(/\D/g, "");
  const matches =
    p && ((token && p.withdraw_token && token === p.withdraw_token) || (digits && p.phone?.replace(/\D/g, "") === digits));
  if (!p || !matches) return NextResponse.json({ error: "That doesn't match." }, { status: 403 });
  if (p.published_media_id) return NextResponse.json({ error: "Your photo was already posted." }, { status: 409 });

  await (await receiptsCol()).updateOne(
    { code, "participants.id": id },
    { $set: { "participants.$.consent_revoked_at": new Date() } },
  );
  return NextResponse.json({ ok: true });
}
