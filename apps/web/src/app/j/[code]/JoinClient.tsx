"use client";

import { useEffect, useState } from "react";
import type { Receipt } from "@/lib/receipt";
import styles from "../../scan/people/People.module.css";

const usd = (n: number) => n.toLocaleString("en-US", { style: "currency", currency: "USD" });

export function JoinClient({ code }: { code: string }) {
  const [receipt, setReceipt] = useState<Receipt | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [items, setItems] = useState<number[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  useEffect(() => {
    fetch(`/api/sessions/${code}`)
      .then(async (r) => {
        const d = await r.json();
        if (!r.ok) throw new Error(d.error ?? "Couldn't load this split.");
        setReceipt(d.receipt);
      })
      .catch((e) => setLoadError(e.message));
  }, [code]);

  const valid = name.trim() && phone.replace(/\D/g, "").length >= 10;
  const toggle = (n: number) => setItems((s) => (s.includes(n) ? s.filter((x) => x !== n) : [...s, n]));

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/sessions/${code}/join`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, phone, items }),
      });
      if (!res.ok) throw new Error((await res.json().catch(() => null))?.error ?? "Something went wrong.");
      setDone(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setBusy(false);
    }
  }

  if (loadError) return <p role="alert">{loadError}</p>;
  if (!receipt) return <p className={styles.wait}>Loading…</p>;
  if (done) return <p role="status"><strong>You're in, {name}.</strong> You can close this page. Open the link again to change your picks.</p>;

  return (
    <form onSubmit={submit} className={styles.form}>
      <fieldset className={styles.person}>
        <legend>{receipt.merchant ?? "Your receipt"}</legend>
        <label>Name<input value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" required /></label>
        <label>Phone number<input type="tel" inputMode="tel" autoComplete="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="(555) 123-4567" required /></label>
        <div className={styles.ate}>
          <span>What you ate</span>
          {receipt.items.map((item, n) => (
            <label key={n} className={styles.item}>
              <input type="checkbox" checked={items.includes(n)} onChange={() => toggle(n)} />
              {item.name} <span>{usd(item.price)}</span>
            </label>
          ))}
        </div>
      </fieldset>
      {error && <p role="alert">{error}</p>}
      <button type="submit" className={styles.submit} disabled={!valid || busy}>{busy ? "Joining…" : "Join"}</button>
    </form>
  );
}
