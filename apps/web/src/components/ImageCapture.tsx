"use client";

import { useEffect, useState } from "react";
import { resizeImage } from "@/lib/resize";
import type { Receipt } from "@/lib/receipt";
import { PeoplePicker, type Person } from "./People";
import styles from "./ImageCapture.module.css";

const usd = (n: number) => n.toLocaleString("en-US", { style: "currency", currency: "USD" });

function ReceiptView({ receipt }: { receipt: Receipt }) {
  const itemsSum = receipt.items.reduce((s, i) => s + i.price, 0);
  const mismatch = receipt.subtotal != null && Math.abs(itemsSum - receipt.subtotal) > 0.02;

  return (
    <section className={styles.receipt} aria-label="Parsed receipt">
      {receipt.merchant && <h2 className={styles.merchant}>{receipt.merchant}</h2>}

      <div className={styles.items}>
        {receipt.items.length === 0 && <p>No items found.</p>}
        {receipt.items.map((item, i) => (
          <div className={styles.row} key={i}>
            <span>
              {item.quantity !== 1 && <span className={styles.qty}>{item.quantity}× </span>}
              {item.name}
            </span>
            <span>{usd(item.price)}</span>
          </div>
        ))}
      </div>

      {receipt.subtotal != null && (
        <div className={styles.row}><span>Subtotal</span><span>{usd(receipt.subtotal)}</span></div>
      )}
      {receipt.tax != null && <div className={styles.row}><span>Tax</span><span>{usd(receipt.tax)}</span></div>}
      {receipt.tip != null && <div className={styles.row}><span>Tip</span><span>{usd(receipt.tip)}</span></div>}
      {receipt.total != null && (
        <div className={`${styles.row} ${styles.total}`}><span>Total</span><span>{usd(receipt.total)}</span></div>
      )}

      {mismatch && (
        <p className={styles.warn} role="alert">
          Items add up to {usd(itemsSum)} but the subtotal is {usd(receipt.subtotal!)}. Something may have been misread.
        </p>
      )}
    </section>
  );
}

// "prep" and "upload" reflect real work. The model call is one opaque request, so the
// "read" sub-messages are paced by elapsed time to show the user we're still working.
const STAGES = [
  { id: "prep", label: "Preparing your photo" },
  { id: "upload", label: "Sending it securely" },
  { id: "read", label: "Reading the receipt" },
] as const;
type Stage = (typeof STAGES)[number]["id"];

const READ_SUBSTEPS: [number, string][] = [
  [0, "Finding the merchant"],
  [6, "Listing each item"],
  [14, "Matching prices to items"],
  [24, "Checking tax and tip"],
  [34, "Verifying the total"],
];

function Progress({ stage, startedAt }: { stage: Stage; startedAt: number }) {
  const [elapsed, setElapsed] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setElapsed(Math.floor((Date.now() - startedAt) / 1000)), 500);
    return () => clearInterval(t);
  }, [startedAt]);

  const current = STAGES.findIndex((s) => s.id === stage);
  let sub = 0;
  READ_SUBSTEPS.forEach(([t], i) => { if (elapsed >= t) sub = i; });
  const slow = elapsed >= 50;

  return (
    <div className={styles.progress} role="status" aria-live="polite">
      <ol className={styles.steps}>
        {STAGES.map((s, i) => (
          <li key={s.id} className={i < current ? styles.done : i === current ? styles.active : styles.pending}>
            <span className={styles.marker} aria-hidden>{i < current ? "✓" : i === current ? "●" : "○"}</span>
            {s.label}
            {s.id === "read" && stage === "read" && (
              <ul className={styles.substeps}>
                {READ_SUBSTEPS.map(([, label], j) => (
                  <li key={label} className={j < sub ? styles.done : j === sub ? styles.active : styles.pending}>
                    <span className={styles.marker} aria-hidden>{j < sub ? "✓" : j === sub ? "●" : "○"}</span>
                    {label}
                  </li>
                ))}
              </ul>
            )}
          </li>
        ))}
      </ol>
      <p className={styles.hint}>{slow ? "Still working, long receipts take a bit longer…" : "Hang tight, results will appear here."} <span className={styles.elapsed}>{elapsed}s</span></p>
    </div>
  );
}

export function ImageCapture({ signedIn = false }: { signedIn?: boolean }) {
  const [people, setPeople] = useState<Person[]>([]);
  const [stage, setStage] = useState<Stage>("prep");
  const [startedAt, setStartedAt] = useState(0);
  const [receipt, setReceipt] = useState<Receipt | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function onChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setBusy(true);
    setError(null);
    setReceipt(null);
    setStage("prep");
    setStartedAt(Date.now());
    try {
      const blob = await resizeImage(file);
      const form = new FormData();
      form.append("image", blob, "capture.jpg");
      setStage("upload");
      const req = fetch("/api/analyze", { method: "POST", body: form });
      // fetch has no upload-progress event; the photo is small after resizing, so move on shortly.
      setTimeout(() => setStage((s) => (s === "upload" ? "read" : s)), 1200);
      const res = await req;
      const data = await res.json().catch(() => null);
      if (!res.ok || !data || data.error) throw new Error(data?.error ?? `Server error (${res.status}). Check the dev server logs.`);
      setReceipt(data.receipt);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setBusy(false);
      e.target.value = ""; // allow re-selecting the same file
    }
  }

  return (
    <div>
      <label className={styles.picker} aria-disabled={busy}>
        {busy ? "Reading receipt…" : receipt ? "Scan another" : "Upload receipt"}
        <input type="file" accept="image/*" capture="environment" onChange={onChange} disabled={busy} />
      </label>

      {busy && <Progress stage={stage} startedAt={startedAt} />}
      {error && <p className={styles.error} role="alert">{error}</p>}
      {receipt && <ReceiptView receipt={receipt} />}
      {receipt && signedIn && <PeoplePicker selected={people} onChange={setPeople} />}
    </div>
  );
}
