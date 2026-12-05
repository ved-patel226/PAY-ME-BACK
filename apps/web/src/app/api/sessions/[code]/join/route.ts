import { NextResponse } from "next/server";
import { z } from "zod";
import { randomUUID } from "node:crypto";
import { getDb, type SessionDoc } from "@/lib/db";

export const runtime = "nodejs";

const Body = z.object({
  name: z.string().trim().min(1).max(60),
  phone: z.string().trim().max(30).refine((v) => v.replace(/\D/g, "").length >= 10, "phone number too short"),
  items: z.array(z.number().int().min(0)).max(200),
});

/** A participant onboards themselves from the shared link. Re-joining with the same phone updates their entry. */
export async function POST(req: Request, { params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "name and a valid phone number are required" }, { status: 400 });

  const col = (await getDb()).collection<SessionDoc>("sessions");
  const s = await col.findOne({ code });
  if (!s) return NextResponse.json({ error: "This link isn't valid." }, { status: 404 });

  const { name, phone } = parsed.data;
  const items = [...new Set(parsed.data.items)].filter((n) => n < s.receipt.items.length);
  const digits = phone.replace(/\D/g, "");
  const existing = s.participants.find((p) => p.phone.replace(/\D/g, "") === digits);

  if (existing) {
    await col.updateOne(
      { code, "participants.id": existing.id },
      { $set: { "participants.$.name": name, "participants.$.phone": phone, "participants.$.items": items } },
    );
    return NextResponse.json({ id: existing.id });
  }
  const id = randomUUID();
  await col.updateOne({ code }, { $push: { participants: { id, name, phone, items, joined_at: new Date() } } });
  return NextResponse.json({ id });
}
