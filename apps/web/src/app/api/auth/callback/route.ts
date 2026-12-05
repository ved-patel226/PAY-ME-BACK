import { NextResponse } from "next/server";
import { slackConfig } from "@/lib/slack";
import { encodeSession, SESSION_COOKIE, sessionCookieOptions } from "@/lib/session";
import { getDb, type UserDoc } from "@/lib/db";

export const runtime = "nodejs";

export async function GET(req: Request) {
  const url = new URL(req.url);
  const home = (qs = "") => new URL(`/scan${qs}`, process.env.PUBLIC_BASE_URL ?? url.origin);
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  const cookieState = req.headers.get("cookie")?.match(/pmb_oauth_state=([^;]+)/)?.[1];
  if (!code || !state || state !== cookieState) return NextResponse.redirect(home("?login=failed"));

  try {
    const c = slackConfig();
    const tokRes = await fetch("https://slack.com/api/openid.connect.token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ code, client_id: c.clientId, client_secret: c.clientSecret, redirect_uri: c.redirectUri }),
    });
    const tok = await tokRes.json();
    if (!tok.ok) throw new Error(`token: ${tok.error}`);

    const infoRes = await fetch("https://slack.com/api/openid.connect.userInfo", {
      headers: { Authorization: `Bearer ${tok.access_token}` },
    });
    const info = await infoRes.json();
    if (!info.ok) throw new Error(`userInfo: ${info.error}`);

    const id: string = info["https://slack.com/user_id"] ?? info.sub;
    const teamId: string | undefined = info["https://slack.com/team_id"];
    if (c.team && teamId !== c.team) return NextResponse.redirect(home("?login=wrong-workspace"));

    const user = { id, name: info.name as string, picture: (info.picture as string) ?? null };

    // Remember them so other people can find them in search, even without a bot token.
    try {
      await (await getDb()).collection<UserDoc>("users").updateOne(
        { _id: id },
        { $set: { name: user.name, picture: user.picture, team_id: teamId, last_login: new Date() }, $setOnInsert: { created_at: new Date() } },
        { upsert: true },
      );
    } catch (e) {
      console.warn("[auth] storing user failed (continuing):", (e as Error).message);
    }

    const res = NextResponse.redirect(home());
    res.cookies.set(SESSION_COOKIE, encodeSession(user), sessionCookieOptions);
    res.cookies.delete("pmb_oauth_state");
    return res;
  } catch (e) {
    console.error("[auth] callback failed:", e);
    return NextResponse.redirect(home("?login=failed"));
  }
}
