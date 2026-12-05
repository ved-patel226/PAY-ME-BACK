import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { z } from "zod";
import { SESSION_COOKIE, SESSION_MAX_AGE, appOrigin, cookieOpts, encodeSession, redirectUri } from "@/lib/auth";
import { getDb, type UserDoc } from "@/lib/db";

export const runtime = "nodejs";

const IdToken = z.object({
  iss: z.enum(["https://accounts.google.com", "accounts.google.com"]),
  aud: z.string(),
  sub: z.string(),
  email: z.string().email(),
  email_verified: z.boolean().optional(),
  name: z.string().optional(),
  picture: z.string().optional(),
});

export async function GET(req: Request) {
  const origin = appOrigin(req);
  // In dev, pass the reason along so the sign-in page can show it (never in production).
  const fail = (why: string, detail?: string) => {
    const extra = detail && process.env.NODE_ENV !== "production" ? `&detail=${encodeURIComponent(detail.slice(0, 300))}` : "";
    return NextResponse.redirect(`${origin}/signin?error=${why}${extra}`);
  };
  const q = new URL(req.url).searchParams;

  const jar = await cookies();
  const state = jar.get("pmb_oauth_state")?.value;
  if (q.get("error")) return fail("cancelled");
  if (!state || state !== q.get("state") || !q.get("code")) return fail("state");

  const clientId = process.env.GOOGLE_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
  if (!clientId || !clientSecret) return fail("config");

  try {
    const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        code: q.get("code")!,
        client_id: clientId,
        client_secret: clientSecret,
        redirect_uri: redirectUri(req),
        grant_type: "authorization_code",
      }),
    });
    const tokens = await tokenRes.json();
    if (!tokenRes.ok || !tokens.id_token) throw new Error(tokens.error_description ?? tokens.error ?? "token exchange failed");

    // The id_token came straight from Google over TLS in exchange for our secret, so its payload is trusted; we still check iss/aud.
    const claims = IdToken.parse(JSON.parse(Buffer.from(String(tokens.id_token).split(".")[1], "base64url").toString()));
    if (claims.aud !== clientId || claims.email_verified === false) throw new Error("bad id_token");

    const name = claims.name ?? claims.email.split("@")[0];
    try {
      await (await getDb()).collection<UserDoc>("users").updateOne(
        { google_sub: claims.sub },
        { $set: { email: claims.email, name, picture: claims.picture, last_login: new Date() }, $setOnInsert: { created_at: new Date() } },
        { upsert: true },
      );
    } catch (e) {
      console.warn("[auth] storing user failed (continuing):", (e as Error).message);
    }

    const res = NextResponse.redirect(`${origin}/scan`);
    res.cookies.set(SESSION_COOKIE, encodeSession({ sub: claims.sub, email: claims.email, name }), cookieOpts(SESSION_MAX_AGE));
    res.cookies.delete("pmb_oauth_state");
    return res;
  } catch (e) {
    console.error("[auth] google callback failed:", e);
    return fail("failed", e instanceof Error ? e.message : String(e));
  }
}
