import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getUser } from "@/lib/auth";

export const metadata: Metadata = { title: "Sign in · Pay Me Back" };

const ERRORS: Record<string, string> = {
  cancelled: "Sign-in was cancelled.",
  state: "That sign-in expired. Try again.",
  config: "Google sign-in isn't configured on the server.",
  failed: "Google sign-in failed. Try again.",
};

export default async function SignIn({ searchParams }: { searchParams: Promise<{ error?: string; detail?: string }> }) {
  if (await getUser()) redirect("/scan");
  const { error, detail } = await searchParams;
  return (
    <>
      <header className="nav nav--float">
        <div className="container">
          <Link className="mark" href="/"><img className="mark__icon" src="/logo-pfp.png" alt="" width={28} height={28} />Pay Me Back</Link>
          <Link href="/">Back to home</Link>
        </div>
      </header>
      <main className="container scan">
        <h1>Sign in to start</h1>
        <p className="lead">Hosts sign in with Google. Everyone you invite just opens your link, no account needed.</p>
        {error && <p role="alert">{ERRORS[error] ?? ERRORS.failed}</p>}
        {detail && process.env.NODE_ENV !== "production" && <p className="form-status"><code>{detail}</code></p>}
        <p><a className="btn btn--primary btn--lg" href="/api/auth/google">Continue with Google</a></p>
      </main>
    </>
  );
}
