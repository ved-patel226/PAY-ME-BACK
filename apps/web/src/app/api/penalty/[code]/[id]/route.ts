import { agentsCol, findReceipt } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * The photo Instagram downloads when the payment agent posts a penalty (used when Cloudinary isn't configured).
 * Served only while that person's post is in progress, and only if they still consent; 404 otherwise.
 */
export async function GET(_req: Request, { params }: { params: Promise<{ code: string; id: string }> }) {
  const { code, id } = await params;
  const agent = await (await agentsCol()).findOne({ code });
  if (agent?.participants.find((p) => p.id === id)?.penalty !== "publishing") return new Response("Not found", { status: 404 });

  const p = (await findReceipt(code))?.participants.find((x) => x.id === id);
  const m = p?.image && /^data:image\/jpeg;base64,(.+)$/.exec(p.image);
  if (!p || !m || !p.consent_at || p.consent_revoked_at || p.paid_at) return new Response("Not found", { status: 404 });

  return new Response(Buffer.from(m[1], "base64"), {
    headers: { "Content-Type": "image/jpeg", "Cache-Control": "no-store" },
  });
}
