import { NextResponse } from "next/server";
import { z } from "zod";
import { checkFeet, feetToken } from "@/lib/feet";

export const runtime = "nodejs";

const Body = z.object({ image: z.string().max(3_000_000).regex(/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/) });

/** Check a participant's photo for feet. Returns the boxes to draw and, if it passed, a token for the join route. */
export async function POST(req: Request) {
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "JPEG photo required" }, { status: 400 });
  try {
    const result = await checkFeet(parsed.data.image);
    return NextResponse.json({ ...result, ...(result.ok && { token: feetToken(parsed.data.image) }) });
  } catch (e) {
    console.error("[feet] check failed:", e);
    return NextResponse.json({ error: "Couldn't check the photo right now, try again." }, { status: 503 });
  }
}
