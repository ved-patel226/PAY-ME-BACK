import { NextResponse } from "next/server";
import { z } from "zod";
import { randomUUID } from "node:crypto";
import { findReceipt, receiptsCol } from "@/lib/db";

export const runtime = "nodejs";

const Body = z.object({
  name: z.string().trim().min(1).max(60),
  image: z.string().max(300_000).regex(/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/),
  items: z.array(z.number().int().min(0)).max(200),
  igUsername: z.string().trim().transform((v) => v.replace(/^@/, "")).pipe(z.string().regex(/^[A-Za-z0-9._]{1,30}$/)),
  /** Both must be explicitly true: the agent will not post anyone's photo without them. */
  adult: z.literal(true),
  consent: z.literal(true),
});

/** A participant onboards themselves from the shared link. Re-joining with the same Instagram username updates their entry. */
export async function POST(req: Request, { params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json(
      { error: "name, feet photo, Instagram username, 18+ confirmation and consent are all required" },
      { status: 400 },
    );
  }

  const s = await findReceipt(code);
  if (!s) return NextResponse.json({ error: "This link isn't valid." }, { status: 404 });
  if (s.status !== "active") return NextResponse.json({ error: "This split is closed." }, { status: 410 });

  const { name, image, igUsername } = parsed.data;
  const items = [...new Set(parsed.data.items)].filter((n) => n < s.receipt.items.length);
  const handle = igUsername.toLowerCase();
  const existing = s.participants.find((p) => p.ig_username?.toLowerCase() === handle);
  const col = await receiptsCol();
  const now = new Date();
  const token = randomUUID();

  if (existing) {
    await col.updateOne(
      { code, "participants.id": existing.id },
      {
        $set: {
          "participants.$.name": name,
          "participants.$.items": items,
          "participants.$.image": image,
          "participants.$.ig_username": igUsername,
          "participants.$.adult": true,
          "participants.$.consent_at": now,
          "participants.$.withdraw_token": token,
        },
        $unset: { "participants.$.consent_revoked_at": "" },
      },
    );
    return NextResponse.json({ id: existing.id, token });
  }
  const id = randomUUID();
  await col.updateOne(
    { code },
    { $push: { participants: { id, name, image, items, joined_at: now, ig_username: igUsername, adult: true, consent_at: now, withdraw_token: token } } },
  );
  return NextResponse.json({ id, token });
}
