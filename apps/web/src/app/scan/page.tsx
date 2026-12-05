import type { Metadata } from "next";
import Link from "next/link";
import { ScanClient } from "./ScanClient";

export const metadata: Metadata = { title: "Scan a receipt · Pay Me Back" };

export default function Scan() {
  return (
    <>
      <header className="nav">
        <div className="container">
          <Link className="mark" href="/">Pay Me Back</Link>
          <a href="/api/auth/logout">Sign out</a>
        </div>
      </header>
      <main className="container scan">
        <h1>Scan a receipt</h1>
        <p className="lead">Take a photo at the table. We read every line.</p>
        <ScanClient />
      </main>
    </>
  );
}
