import { NextResponse } from "next/server";
import { SESSION_COOKIE, appOrigin } from "@/lib/auth";

export function GET(req: Request) {
  const res = NextResponse.redirect(`${appOrigin(req)}/`);
  res.cookies.delete(SESSION_COOKIE);
  return res;
}
