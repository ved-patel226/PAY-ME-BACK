import { cookies } from "next/headers";
import { createHmac, timingSafeEqual } from "node:crypto";

export interface SessionUser { sub: string; email: string; name: string; picture?: string }

export const SESSION_COOKIE = "pmb_session";
const MAX_AGE = 60 * 60 * 24 * 30;

function secret() {
  const s = process.env.SESSION_SECRET;
  if (!s || s.length < 16) throw new Error("SESSION_SECRET must be set (16+ chars)");
  return s;
}
const sign = (payload: string) => createHmac("sha256", secret()).update(payload).digest("base64url");

export function encodeSession(user: SessionUser): string {
  const payload = Buffer.from(JSON.stringify({ ...user, exp: Date.now() + MAX_AGE * 1000 })).toString("base64url");
  return `${payload}.${sign(payload)}`;
}

function decodeSession(token: string | undefined): SessionUser | null {
  if (!token) return null;
  const [payload, sig] = token.split(".");
  if (!payload || !sig) return null;
  const expected = Buffer.from(sign(payload));
  const given = Buffer.from(sig);
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) return null;
  try {
    const d = JSON.parse(Buffer.from(payload, "base64url").toString());
    if (typeof d.exp !== "number" || d.exp < Date.now()) return null;
    return { sub: d.sub, email: d.email, name: d.name, picture: typeof d.picture === "string" ? d.picture : undefined };
  } catch {
    return null;
  }
}

/** The signed-in host, or null. Use in server components and route handlers. */
export async function getUser(): Promise<SessionUser | null> {
  return decodeSession((await cookies()).get(SESSION_COOKIE)?.value);
}

export const cookieOpts = (maxAge: number) => ({
  httpOnly: true,
  sameSite: "lax" as const,
  secure: process.env.NODE_ENV === "production",
  path: "/",
  maxAge,
});
export const SESSION_MAX_AGE = MAX_AGE;

/** Public origin of the app. Honors proxy/tunnel headers (cloudflared sets Host to localhost), or APP_URL if set. */
export function appOrigin(req: Request) {
  if (process.env.APP_URL) return process.env.APP_URL.replace(/\/+$/, "");
  const h = req.headers;
  const host = h.get("x-forwarded-host") ?? h.get("host");
  if (!host) return new URL(req.url).origin;
  const proto = h.get("x-forwarded-proto")?.split(",")[0] ?? new URL(req.url).protocol.replace(":", "");
  return `${proto}://${host.split(",")[0].trim()}`;
}

export function redirectUri(req: Request) {
  return process.env.GOOGLE_REDIRECT_URI ?? `${appOrigin(req)}/auth/callback`;
}
