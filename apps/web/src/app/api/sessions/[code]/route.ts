import { NextResponse } from "next/server";
import { findReceipt } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Public: receipt + who joined. Instagram handles and consent only go to the host (x-host-token). */
export async function GET(req: Request, { params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const s = await findReceipt(code);
  if (!s) return NextResponse.json({ error: "This link isn't valid." }, { status: 404 });

  const isHost = req.headers.get("x-host-token") === s.host_token;
  // ?lite=1: no photos, for pages that only need names and picks (the onboarding page polls this)
  const lite = new URL(req.url).searchParams.get("lite") === "1";
  return NextResponse.json({
    receipt: s.receipt,
    isHost,
    status: s.status,
    started: s.started,
    participants: s.participants.map((p) => ({
      id: p.id, name: p.name, ...(!lite && { image: p.thumb ?? p.image }), items: p.items, paid: Boolean(p.paid_at),
      ...(isHost ? { ig_username: p.ig_username, consent: p.consent_revoked_at ? "revoked" : p.consent_at ? "given" : "missing" } : {}),
    })),
  });
}
