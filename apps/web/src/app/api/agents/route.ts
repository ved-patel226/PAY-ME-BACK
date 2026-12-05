import { NextResponse } from "next/server";
import type { Filter } from "mongodb";
import { agentsCol, type AgentDoc } from "@/lib/db";
import { agentView, publicHeaders } from "@/lib/agentView";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Public: every payment agent, newest first. `?status=running` for live ones only, `?limit=` up to 100.
 * Holds names, amounts and agent state only: no phone numbers, photos or Instagram handles.
 */
export async function GET(req: Request) {
  const url = new URL(req.url);
  const status = url.searchParams.get("status");
  const limit = Math.min(100, Math.max(1, Number(url.searchParams.get("limit")) || 20));
  const filter: Filter<AgentDoc> = status === "running" || status === "finished" ? { status } : {};
  const agents = await (await agentsCol()).find(filter).sort({ started_at: -1 }).limit(limit).toArray();
  const now = Date.now();
  return NextResponse.json({ now: new Date(now), agents: agents.map((a) => agentView(a, now)) }, { headers: publicHeaders });
}
