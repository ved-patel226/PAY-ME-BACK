import { NextResponse } from "next/server";
import { agentsCol } from "@/lib/db";
import { agentView, publicHeaders } from "@/lib/agentView";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Public: one receipt's payment agent. 404 until the host presses Start and the agent picks it up. */
export async function GET(_req: Request, { params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const a = await (await agentsCol()).findOne({ code });
  if (!a) return NextResponse.json({ error: "No agent for this receipt yet." }, { status: 404, headers: publicHeaders });
  return NextResponse.json(agentView(a), { headers: publicHeaders });
}
