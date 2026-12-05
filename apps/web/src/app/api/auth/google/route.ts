import { NextResponse } from "next/server";
import { randomBytes } from "node:crypto";
import { cookieOpts, redirectUri } from "@/lib/auth";

export const runtime = "nodejs";

/** Start the Google sign-in: remember a random state in a cookie, then send the user to Google. */
export async function GET(req: Request) {
  const clientId = process.env.GOOGLE_CLIENT_ID;
  if (!clientId) return NextResponse.json({ error: "GOOGLE_CLIENT_ID is not set" }, { status: 500 });

  const state = randomBytes(16).toString("base64url");
  const url = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  url.search = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri(req),
    response_type: "code",
    scope: "openid email profile",
    state,
    prompt: "select_account",
  }).toString();

  const res = NextResponse.redirect(url);
  res.cookies.set("pmb_oauth_state", state, cookieOpts(600));
  return res;
}
