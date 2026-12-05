import { NextResponse } from "next/server";
import { z } from "zod";
import { sendSms } from "@/lib/twilio";

export const runtime = "nodejs";

const Body = z.object({ to: z.string().min(5), body: z.string().min(1).max(1600) });

export async function POST(req: Request) {
  const parsed = Body.safeParse(await req.json());
  if (!parsed.success) return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
  const msg = await sendSms(parsed.data.to, parsed.data.body);
  return NextResponse.json({ sid: msg.sid, status: msg.status });
}
