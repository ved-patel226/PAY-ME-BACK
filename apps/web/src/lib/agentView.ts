import type { AgentDoc } from "@/lib/db";

/** Public JSON for one payment agent: what it's doing, what it thinks, and when it acts next. */
export function agentView(a: AgentDoc, now = Date.now()) {
  const inMs = (d: Date | null | undefined) => (d ? Math.max(0, new Date(d).getTime() - now) : null);
  return {
    code: a.code,
    merchant: a.merchant,
    status: a.status,
    activity: a.activity,
    instagram_mode: a.mode,
    started_at: a.started_at,
    deadline_at: a.deadline_at,
    deadline_in_ms: a.status === "running" ? inMs(a.deadline_at) : null,
    heartbeat_every_ms: a.heartbeat_ms,
    heartbeats: a.heartbeats,
    last_heartbeat_at: a.last_heartbeat_at,
    next_heartbeat_at: a.next_heartbeat_at,
    next_heartbeat_in_ms: a.status === "running" ? inMs(a.next_heartbeat_at) : null,
    thinking: a.thinking,
    participants: a.participants.map((p) => ({
      name: p.name,
      owed: p.owed_cents / 100,
      paid: p.paid,
      reminders: p.reminders,
      consent: p.consent,
      penalty: p.penalty,
      penalty_note: p.penalty_note ?? null,
      post_url: p.post_url ?? null,
    })),
    log: [...a.log].reverse(),
    finished_at: a.finished_at ?? null,
    updated_at: a.updated_at,
  };
}

export const publicHeaders = { "Access-Control-Allow-Origin": "*", "Cache-Control": "no-store" };
