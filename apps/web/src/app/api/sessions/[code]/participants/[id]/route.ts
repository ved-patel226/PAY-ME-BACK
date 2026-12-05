import { NextResponse } from "next/server";
import { findReceipt, receiptsCol } from "@/lib/db";

export const runtime = "nodejs";

/** Host-only: remove a participant. Not allowed once the split has started. */
export async function DELETE(req: Request, { params }: { params: Promise<{ code: string; id: string }> }) {
  const { code, id } = await params;
  const s = await findReceipt(code);
  if (!s) return NextResponse.json({ error: "This link isn't valid." }, { status: 404 });
  if (req.headers.get("x-host-token") !== s.host_token) return NextResponse.json({ error: "Only the host can remove people." }, { status: 403 });
  if (s.started) return NextResponse.json({ error: "The split has already started." }, { status: 409 });

  await (await receiptsCol()).updateOne({ code }, { $pull: { participants: { id } } });
  return NextResponse.json({ ok: true });
}
