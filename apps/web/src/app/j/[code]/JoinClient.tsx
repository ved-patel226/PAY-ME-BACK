"use client";

import { useEffect, useState } from "react";
import type { Receipt } from "@/lib/receipt";
import { resizeImage } from "@/lib/resize";
import styles from "../../scan/people/People.module.css";

const usd = (n: number) => n.toLocaleString("en-US", { style: "currency", currency: "USD" });

export function JoinClient({ code }: { code: string }) {
  const [receipt, setReceipt] = useState<Receipt | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [image, setImage] = useState<string | null>(null);
  const [items, setItems] = useState<number[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [ig, setIg] = useState("");
  const [adult, setAdult] = useState(false);
  const [consent, setConsent] = useState(false);
  /** Who joined from this browser, so they can withdraw consent later. */
  const [me, setMe] = useState<{ id: string; phone: string; withdrawn?: boolean } | null>(null);
  const [withdrawError, setWithdrawError] = useState<string | null>(null);
  const meKey = `joined:${code}`;

  useEffect(() => {
    const saved = localStorage.getItem(meKey);
    if (saved) setMe(JSON.parse(saved));
  }, [meKey]);

  async function withdraw() {
    if (!me || !window.confirm("Withdraw consent? Your photo will not be posted, but you still owe the money.")) return;
    setWithdrawError(null);
    const r = await fetch(`/api/sessions/${code}/participants/${encodeURIComponent(me.id)}/consent`, {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ phone: me.phone }),
    });
    if (!r.ok) { setWithdrawError((await r.json().catch(() => null))?.error ?? "Couldn't withdraw."); return; }
    const next = { ...me, withdrawn: true };
    localStorage.setItem(meKey, JSON.stringify(next));
    setMe(next);
  }

  useEffect(() => {
    fetch(`/api/sessions/${code}`)
      .then(async (r) => {
        const d = await r.json();
        if (!r.ok) throw new Error(d.error ?? "Couldn't load this split.");
        setReceipt(d.receipt);
      })
      .catch((e) => setLoadError(e.message));
  }, [code]);

  async function pickPhoto(file: File | undefined) {
    if (!file) return;
    try {
      const blob = await resizeImage(file, 256, 0.8);
      setImage(await new Promise<string>((res, rej) => {
        const r = new FileReader();
        r.onload = () => res(String(r.result));
        r.onerror = () => rej(r.error);
        r.readAsDataURL(blob);
      }));
    } catch {
      setError("Couldn't read that photo.");
    }
  }

  const valid = name.trim() && image && phone.replace(/\D/g, "").length >= 10 && /^@?[A-Za-z0-9._]{1,30}$/.test(ig.trim()) && adult && consent;
  const toggle = (n: number) => setItems((s) => (s.includes(n) ? s.filter((x) => x !== n) : [...s, n]));

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/sessions/${code}/join`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, phone, items, image, igUsername: ig, adult, consent }),
      });
      const d = await res.json().catch(() => null);
      if (!res.ok) throw new Error(d?.error ?? "Something went wrong.");
      const joined = { id: d.id as string, phone };
      localStorage.setItem(meKey, JSON.stringify(joined));
      setMe(joined);
      setDone(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setBusy(false);
    }
  }

  const withdrawBox = me && (
    <fieldset className={styles.person}>
      <legend>Your photo</legend>
      {me.withdrawn
        ? <p role="status">Consent withdrawn. Your photo won't be posted. You still owe your share.</p>
        : <>
            <p>If you don't pay within a minute of the host starting, your photo gets posted. You can stop that here.</p>
            <button type="button" className={styles.add} onClick={withdraw}>Withdraw consent</button>
          </>}
      {withdrawError && <p role="alert">{withdrawError}</p>}
    </fieldset>
  );

  if (loadError) return me ? <div className={styles.form}><p role="alert">{loadError}</p>{withdrawBox}</div> : <p role="alert">{loadError}</p>;
  if (!receipt) return <p className={styles.wait}>Loading…</p>;
  if (done) return <div className={styles.form}><p role="status"><strong>You're in, {name}.</strong> Open the link again to change your picks.</p>{withdrawBox}</div>;

  return (
    <form onSubmit={submit} className={styles.form}>
      <fieldset className={styles.person}>
        <legend>{receipt.merchant ?? "Your receipt"}</legend>
        <label>Name<input value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" required /></label>
        <label>Feet photo
          <input type="file" accept="image/*" capture="environment" required onChange={(e) => pickPhoto(e.target.files?.[0])} />
          {image && <img src={image} alt="Your feet" width={64} height={64} style={{ borderRadius: "50%", objectFit: "cover" }} />}
        </label>
        <label>Phone number<input type="tel" inputMode="tel" autoComplete="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="(555) 123-4567" required /></label>
        <label>Instagram username<input value={ig} onChange={(e) => setIg(e.target.value)} autoCapitalize="none" autoCorrect="off" placeholder="@yourname" required /></label>
        <label className={styles.item}>
          <input type="checkbox" checked={adult} onChange={(e) => setAdult(e.target.checked)} required />
          I'm 18 or older.
        </label>
        <label className={styles.item}>
          <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} required />
          I agree: once the host starts the split, I'll get a text every 10 seconds, and if I haven't paid within 1 minute,
          the feet photo above is posted on the app's Instagram with a caption tagging my username. I can withdraw this any time before it's posted, from this page.
        </label>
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
      {withdrawBox}
    </form>
  );
}
