import type { Metadata } from "next";
import Link from "next/link";
import { UserBadge } from "@/components/UserBadge";
import { PeopleClient } from "./PeopleClient";

export const metadata: Metadata = { title: "Send the link · Pay Me Back" };

export default function People() {
  return (
    <>
      <header className="nav nav--float">
        <div className="container">
          <Link className="mark" href="/">
            <span className="mark__icon" aria-hidden="true">
              $
            </span>
            Pay Me Back
          </Link>
          <UserBadge>
            <Link href="/scan">Rescan</Link>
          </UserBadge>
        </div>
      </header>
      <main className="container scan">
        {/* <p className="eyebrow"><span className="eyebrow__dot" /> Step 2 of 2</p> */}
        <h1>Send the link</h1>
        <p className="lead">
          Send this link to everyone at the table. They add their own name,
          number, and what they ate.
        </p>
        <PeopleClient />
      </main>
    </>
  );
}
