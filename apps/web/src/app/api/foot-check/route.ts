import { NextResponse } from "next/server";
import { z } from "zod";
import { verifyFootPhoto } from "@/lib/footCheck";

export const runtime = "nodejs";

const Body = z.object({
  image: z
    .string()
    .max(300_000)
    .regex(/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/),
});

export async function POST(req: Request) {
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Valid JPEG image required." }, { status: 400 });
  }

  const verdict = await verifyFootPhoto(parsed.data.image);
  if (!verdict.ok) {
    return NextResponse.json({ error: verdict.error }, { status: 502 });
  }
  if (!verdict.is_barefoot) {
    return NextResponse.json(
      {
        is_barefoot: false,
        label: verdict.label,
        confidence: verdict.confidence,
        error: verdict.error,
      },
      { status: 422 },
    );
  }

  return NextResponse.json({
    is_barefoot: true,
    label: verdict.label,
    confidence: verdict.confidence,
  });
}