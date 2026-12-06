import { NextResponse } from "next/server";
import { z } from "zod";
import { randomUUID } from "node:crypto";
import { findReceipt, receiptsCol } from "@/lib/db";
import { verifyFeetToken } from "@/lib/feet";

export const runtime = "nodejs";

const Body = z.object({
  name: z.string().trim().min(1).max(60),
  /** Full-size photo, only used for the Instagram post. */
  image: z.string().max(3_000_000).regex(/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/),
  /** Small copy the pages show, so polling doesn't ship the full photo every second. */
  thumb: z.string().max(300_000).regex(/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/).optional(),
  /** From POST /api/feet: proves this exact photo passed the feet check. */
  feetToken: z.string().max(200),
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

  const { name, image, thumb, igUsername } = parsed.data;
  if (!verifyFeetToken(image, parsed.data.feetToken)) {
    return NextResponse.json({ error: "That photo didn't pass the feet check. Pick a photo of your feet." }, { status: 400 });
  }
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
          ...(thumb && { "participants.$.thumb": thumb }),
          "participants.$.ig_username": igUsername,
          "participants.$.adult": true,
          "participants.$.consent_at": now,
          "participants.$.withdraw_token": token,
        },
        $unset: { "participants.$.consent_revoked_at": "", ...(!thumb && { "participants.$.thumb": "" }) },
      },
    );
    return NextResponse.json({ id: existing.id, token });
  }
  const id = randomUUID();
  await col.updateOne(
    { code },
    { $push: { participants: { id, name, image, ...(thumb && { thumb }), items, joined_at: now, ig_username: igUsername, adult: true, consent_at: now, withdraw_token: token } } },
  );
  return NextResponse.json({ id, token });
}
