"use client";

import { useState } from "react";
import { resizeImage } from "@/lib/resize";
import type { Receipt } from "@/lib/receipt";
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

export function ImageCapture() {
  const [receipt, setReceipt] = useState<Receipt | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function onChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setBusy(true);
    setError(null);
    setReceipt(null);
    try {
      const blob = await resizeImage(file);
      const form = new FormData();
      form.append("image", blob, "capture.jpg");
      const res = await fetch("/api/analyze", { method: "POST", body: form });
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

      {busy && <p className={styles.status} role="status">This can take a while with a local model.</p>}
      {error && <p className={styles.error} role="alert">{error}</p>}
      {receipt && <ReceiptView receipt={receipt} />}
    </div>
  );
}
