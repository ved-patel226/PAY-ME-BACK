"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ScanStatus, useScan } from "@/components/ScanProvider";
import styles from "./People.module.css";

interface Joined { id: string; name: string; phone?: string; items: number[] }
interface Host { code: string; hostToken: string }

export function PeopleClient() {
  const { phase, receipt } = useScan();
  const router = useRouter();
  const [host, setHost] = useState<Host | null>(null);
  const [people, setPeople] = useState<Joined[]>([]);
  const [failure, setFailure] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const creating = useRef(false);

  // Resume an existing session after a refresh; otherwise it's created once the scan finishes.
  useEffect(() => {
    const saved = sessionStorage.getItem("session");
    if (saved) setHost(JSON.parse(saved));
    else if (phase === "idle") router.replace("/scan");
  }, [phase, router]);

  useEffect(() => {
    if (host || creating.current || phase !== "done" || !receipt) return;
    creating.current = true;
    fetch("/api/sessions", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ receipt }),
    })
      .then(async (r) => {
        const d = await r.json();
        if (!r.ok) throw new Error(d.error ?? "Could not create the link.");
        sessionStorage.setItem("session", JSON.stringify(d));
        setHost(d);
      })
      .catch((e) => { creating.current = false; setFailure(e.message); });
  }, [host, phase, receipt]);

  const poll = useCallback(async () => {
    if (!host) return;
    const r = await fetch(`/api/sessions/${host.code}`, { headers: { "x-host-token": host.hostToken }, cache: "no-store" });
    if (r.ok) setPeople((await r.json()).participants);
  }, [host]);

  useEffect(() => {
    if (!host) return;
    poll();
    const t = setInterval(poll, 4000);
    return () => clearInterval(t);
  }, [host, poll]);

  const link = host ? `${window.location.origin}/j/${host.code}` : "";

  async function share() {
    if (navigator.share) {
      try { await navigator.share({ url: link }); return; } catch { /* cancelled: fall through to copy */ }
    }
    await navigator.clipboard.writeText(link);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  if (!host) {
    if (phase === "idle") return null;
    return (
      <>
        <ScanStatus />
        {failure && <p role="alert">{failure}</p>}
        {phase === "running" && <p className={styles.wait}>Your link shows up here when the receipt is read.</p>}
      </>
    );
  }

  return (
    <div className={styles.form}>
      <ScanStatus />
      <fieldset className={styles.person}>
        <legend>Your link</legend>
        <input readOnly value={link} onFocus={(e) => e.currentTarget.select()} aria-label="Share link" />
        <button type="button" className={styles.submit} onClick={share}>{copied ? "Copied" : "Share link"}</button>
      </fieldset>

      <fieldset className={styles.person}>
        <legend>Joined ({people.length})</legend>
        {people.length === 0 && <em className={styles.wait}>Nobody yet. People show up here as they open the link.</em>}
        {people.map((p) => (
          <div key={p.id}>
            <strong>{p.name}</strong> <span className={styles.wait}>{p.phone} · {p.items.length} {p.items.length === 1 ? "item" : "items"}</span>
          </div>
        ))}
      </fieldset>
    </div>
  );
}
