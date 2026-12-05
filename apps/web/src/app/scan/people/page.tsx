import type { Metadata } from "next";
import Link from "next/link";
import { PeopleClient } from "./PeopleClient";

export const metadata: Metadata = { title: "Who's splitting? · Pay Me Back" };

export default function People() {
  return (
    <>
      <header className="nav">
        <div className="container">
          <Link className="mark" href="/">Pay Me Back</Link>
          <Link href="/scan">Rescan</Link>
        </div>
      </header>
      <main className="container scan">
        <h1>Who's splitting?</h1>
        <p className="lead">Add everyone at the table: their name, number, and what they ate.</p>
        <PeopleClient />
      </main>
    </>
  );
}
