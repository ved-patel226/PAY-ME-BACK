import { verifyFootPhoto } from "@/lib/footCheck";
import { NextResponse } from "next/server";
import { z } from "zod";
import { randomUUID } from "node:crypto";
import { findReceipt, receiptsCol } from "@/lib/db";

export const runtime = "nodejs";

const Body = z.object({
  name: z.string().trim().min(1).max(60),
  phone: z.string().trim().max(30).refine((v) => v.replace(/\D/g, "").length >= 10, "phone number too short"),
  image: z.string().max(300_000).regex(/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/),
  items: z.array(z.number().int().min(0)).max(200),
  igUsername: z.string().trim().transform((v) => v.replace(/^@/, "")).pipe(z.string().regex(/^[A-Za-z0-9._]{1,30}$/)),
  /** Both must be explicitly true: the agent will not post anyone's photo without them. */
  adult: z.literal(true),
  consent: z.literal(true),
});

/** A participant onboards themselves from the shared link. Re-joining with the same phone updates their entry. */
export async function POST(req: Request, { params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json(
      { error: "name, phone, feet photo, Instagram username, 18+ confirmation and consent are all required" },
      { status: 400 },
    );
  }

  const s = await findReceipt(code);
  if (!s) return NextResponse.json({ error: "This link isn't valid." }, { status: 404 });
  if (s.status !== "active") return NextResponse.json({ error: "This split is closed." }, { status: 410 });

  const { name, phone, image, igUsername } = parsed.data;
  const verdict = await verifyFootPhoto(image);
  if (!verdict.ok) {
    return NextResponse.json({ error: verdict.error }, { status: 502 });
  }
  if (!verdict.is_barefoot) {
    return NextResponse.json({ error: verdict.error }, { status: 422 });
  }
  const items = [...new Set(parsed.data.items)].filter((n) => n < s.receipt.items.length);
  const digits = phone.replace(/\D/g, "");
  const existing = s.participants.find((p) => p.phone.replace(/\D/g, "") === digits);
  const col = await receiptsCol();
  const now = new Date();

  if (existing) {
    await col.updateOne(
      { code, "participants.id": existing.id },
      {
        $set: {
          "participants.$.name": name,
          "participants.$.phone": phone,
          "participants.$.items": items,
          "participants.$.image": image,
          "participants.$.ig_username": igUsername,
          "participants.$.adult": true,
          "participants.$.consent_at": now,
        },
        $unset: { "participants.$.consent_revoked_at": "" },
      },
    );
    return NextResponse.json({ id: existing.id });
  }
  const id = randomUUID();
  await col.updateOne(
    { code },
    { $push: { participants: { id, name, phone, image, items, joined_at: now, ig_username: igUsername, adult: true, consent_at: now } } },
  );
  return NextResponse.json({ id });
}

