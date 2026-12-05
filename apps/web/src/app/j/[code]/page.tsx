import type { Metadata } from "next";
import Link from "next/link";
import { JoinClient } from "./JoinClient";

export const metadata: Metadata = { title: "Join the split · Pay Me Back" };

export default async function Join({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  return (
    <>
      <header className="nav nav--float">
        <div className="container"><Link className="mark" href="/"><img className="mark__icon" src="/logo-pfp.png" alt="" width={28} height={28} />Pay Me Back</Link></div>
      </header>
      <main className="container scan">
        <h1>Which one's yours?</h1>
        <p className="lead">Add your name and number, then tick what you ate. You'll get your share by text.</p>
        <JoinClient code={code} />
      </main>
    </>
  );
}
