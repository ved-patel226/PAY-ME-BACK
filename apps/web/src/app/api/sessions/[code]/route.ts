import { NextResponse } from "next/server";
import { getDb, type SessionDoc } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Public: receipt + who joined. Phone numbers only go to the host (x-host-token). */
export async function GET(req: Request, { params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const s = await (await getDb()).collection<SessionDoc>("sessions").findOne({ code });
  if (!s) return NextResponse.json({ error: "This link isn't valid." }, { status: 404 });

  const isHost = req.headers.get("x-host-token") === s.host_token;
  return NextResponse.json({
    receipt: s.receipt,
    isHost,
    participants: s.participants.map((p) => ({
      id: p.id, name: p.name, items: p.items, ...(isHost ? { phone: p.phone } : {}),
    })),
  });
}
