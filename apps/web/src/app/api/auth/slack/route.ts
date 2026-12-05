import { NextResponse } from "next/server";
import { randomBytes } from "node:crypto";
import { slackConfig } from "@/lib/slack";

export const runtime = "nodejs";

export async function GET(req: Request) {
  const c = slackConfig();
  const state = randomBytes(16).toString("hex");
  const url = new URL("https://slack.com/openid/connect/authorize");
  url.searchParams.set("response_type", "code");
  url.searchParams.set("scope", "openid profile");
  url.searchParams.set("client_id", c.clientId);
  url.searchParams.set("redirect_uri", c.redirectUri);
  url.searchParams.set("state", state);
  if (c.team) url.searchParams.set("team", c.team);

  const res = NextResponse.redirect(url);
  res.cookies.set("pmb_oauth_state", state, { httpOnly: true, sameSite: "lax", path: "/", maxAge: 600, secure: new URL(req.url).protocol === "https:" });
  return res;
}
