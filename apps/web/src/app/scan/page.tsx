import type { Metadata } from "next";
import Link from "next/link";
import { UserBadge } from "@/components/UserBadge";
import { ScanClient } from "./ScanClient";

export const metadata: Metadata = { title: "Scan a receipt · Pay Me Back" };

export default function Scan() {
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
          <UserBadge />
        </div>
      </header>
      <main className="container scan">
        {/* <p className="eyebrow"><span className="eyebrow__dot" /> Step 1 of 2</p> */}
        <h1>Scan a receipt</h1>
        <p className="lead">Take a photo at the table. We read every line.</p>
        <ScanClient />
      </main>
    </>
  );
}
