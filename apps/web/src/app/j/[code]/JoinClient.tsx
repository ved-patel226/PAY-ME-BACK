"use client";

import { useEffect, useRef, useState } from "react";
import type { FeetResult } from "@/lib/feet";
import type { Receipt } from "@/lib/receipt";
import { decodable, resizeImage } from "@/lib/resize";
import { IG_HANDLE } from "@/lib/social";
import styles from "../../scan/people/People.module.css";

// The account that sends reminders. Instagram only lets it message people who DMed it first.

const usd = (n: number) =>
  n.toLocaleString("en-US", { style: "currency", currency: "USD" });

/** Highlighter colors for the other people's tags. Green is reserved for your own picks. */
const TAG_COLORS = ["#ff9ec4", "#ffe27a", "#9fd0ff", "#ffb88a", "#d3b6ff", "#8fe3da"];
const initials = (name: string) =>
  name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => Array.from(w)[0]?.toUpperCase() ?? "")
    .join("");

/** What the page needs to know about someone who already joined (no photos, no handles). */
type Joined = { id: string; name: string; items: number[] };

export function JoinClient({ code }: { code: string }) {
  const [receipt, setReceipt] = useState<Receipt | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [image, setImage] = useState<string | null>(null);
  const [thumb, setThumb] = useState<string | null>(null);
  const [fileName, setFileName] = useState<string | null>(null);
  /** The feet check on the picked photo: what the detector found, and a token proving it passed. */
  const [feet, setFeet] = useState<
    | { status: "checking" }
    | { status: "done"; result: FeetResult; token?: string }
    | { status: "error"; message: string }
    | null
  >(null);
  const pickId = useRef(0);
  const [items, setItems] = useState<number[]>([]);
  const [joined, setJoined] = useState<Joined[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [ig, setIg] = useState("");
  const [adult, setAdult] = useState(true);
  const [consent, setConsent] = useState(true);
  /** Who joined from this browser, so they can withdraw consent later. */
  const [me, setMe] = useState<{
    id: string;
    token?: string;
    /** Only in entries saved before onboarding dropped phone numbers. */
    phone?: string;
    withdrawn?: boolean;
  } | null>(null);
  const [withdrawError, setWithdrawError] = useState<string | null>(null);
  const meKey = `joined:${code}`;

  useEffect(() => {
    const saved = localStorage.getItem(meKey);
    if (saved) setMe(JSON.parse(saved));
  }, [meKey]);

  async function withdraw() {
    if (
      !me ||
      !window.confirm(
        "Take back your OK? Your feet pic won't be posted, but you still owe.",
      )
    )
      return;
    setWithdrawError(null);
    const r = await fetch(
      `/api/sessions/${code}/participants/${encodeURIComponent(me.id)}/consent`,
      {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token: me.token, phone: me.phone }),
      },
    );
    if (!r.ok) {
      setWithdrawError(
        (await r.json().catch(() => null))?.error ?? "Couldn't withdraw.",
      );
      return;
    }
    const next = { ...me, withdrawn: true };
    localStorage.setItem(meKey, JSON.stringify(next));
    setMe(next);
  }

  useEffect(() => {
    fetch(`/api/sessions/${code}?lite=1`)
      .then(async (r) => {
        const d = await r.json();
        if (!r.ok) throw new Error(d.error ?? "Couldn't load this split.");
        setReceipt(d.receipt);
        setJoined(d.participants ?? []);
      })
      .catch((e) => setLoadError(e.message));
  }, [code]);

  // Reopening the link in the browser you joined from: show your saved picks instead of an empty list.
  const prefilled = useRef(false);
  useEffect(() => {
    if (prefilled.current || !me) return;
    const mine = joined.find((p) => p.id === me.id);
    if (!mine) return;
    prefilled.current = true;
    setItems(mine.items);
  }, [me, joined]);

  // Keep everyone's picks fresh while the page is open and visible.
  useEffect(() => {
    const tick = () => {
      if (document.hidden) return;
      fetch(`/api/sessions/${code}?lite=1`)
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => d && setJoined(d.participants ?? []))
        .catch(() => {});
    };
    const t = setInterval(tick, 5000);
    return () => clearInterval(t);
  }, [code]);

  async function pickPhoto(file: File | undefined) {
    if (!file) return;
    const id = ++pickId.current;
    setError(null);
    setFeet({ status: "checking" });
    let fullUrl: string;
    try {
      const toDataUrl = (blob: Blob) =>
        new Promise<string>((res, rej) => {
          const r = new FileReader();
          r.onload = () => res(String(r.result));
          r.onerror = () => rej(r.error);
          r.readAsDataURL(blob);
        });
      // HEIC (iPhone) is converted once here, then both sizes are cut from the JPEG.
      const src = await decodable(file);
      // Full size is what gets posted (Instagram shows 1080px wide); the thumbnail is what the pages show.
      const [full, small] = await Promise.all([
        resizeImage(src, 1440, 0.92, { min: 4 / 5, max: 1.91 }),
        resizeImage(src, 256, 0.8),
      ]);
      fullUrl = await toDataUrl(full);
      if (id !== pickId.current) return;
      setImage(fullUrl);
      setThumb(await toDataUrl(small));
    } catch (e) {
      console.error("photo decode failed", e);
      if (id !== pickId.current) return;
      setImage(null);
      setFeet(null);
      setError(
        "Couldn't read that photo. Try a JPEG or PNG, or take a new one.",
      );
      return;
    }
    try {
      const res = await fetch("/api/feet", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ image: fullUrl }),
      });
      const d = await res.json().catch(() => null);
      if (id !== pickId.current) return; // they picked another photo meanwhile
      if (!res.ok)
        setFeet({
          status: "error",
          message: d?.error ?? "Couldn't check the photo, try again.",
        });
      else setFeet({ status: "done", result: d as FeetResult, token: d.token });
    } catch {
      if (id === pickId.current)
        setFeet({
          status: "error",
          message: "Couldn't check the photo, try again.",
        });
    }
  }

  const valid =
    name.trim() &&
    image &&
    feet?.status === "done" &&
    feet.token &&
    /^@?[A-Za-z0-9._]{1,30}$/.test(ig.trim()) &&
    adult &&
    consent;
  const toggle = (n: number) =>
    setItems((s) => (s.includes(n) ? s.filter((x) => x !== n) : [...s, n]));

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/sessions/${code}/join`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          items,
          image,
          thumb,
          feetToken: feet?.status === "done" ? feet.token : undefined,
          igUsername: ig,
          adult,
          consent,
        }),
      });
      const d = await res.json().catch(() => null);
      if (!res.ok) throw new Error(d?.error ?? "Something went wrong.");
      const joined = { id: d.id as string, token: d.token as string };
      localStorage.setItem(meKey, JSON.stringify(joined));
      setMe(joined);
      setDone(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setBusy(false);
    }
  }

  if (loadError)
    return me ? (
      <div className={styles.form}>
        <p role="alert">{loadError}</p>
      </div>
    ) : (
      <p role="alert">{loadError}</p>
    );
  if (!receipt) return <p className={styles.wait}>Loading…</p>;
  if (done)
    return (
      <div className={styles.form}>
        <p role="status">
          <strong>You're in, {name}.</strong> Open the link again to change your
          picks.
        </p>
      </div>
    );

  return (
    <form onSubmit={submit} className={styles.form}>
      <fieldset className={styles.person}>
        <legend>{receipt.merchant ?? "Your receipt"}</legend>
        <label>
          Name
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            autoComplete="name"
            required
          />
        </label>
        <label>
          Feet photo
          <span className={styles.file}>
            <input
              type="file"
              accept="image/*"
              capture="environment"
              required
              onChange={(e) => {
                const f = e.target.files?.[0];
                setFileName(f?.name ?? null);
                pickPhoto(f);
              }}
            />
            <span className={styles.fileBtn} aria-hidden="true">
              <svg viewBox="0 0 24 24" width="18" height="18">
                <path
                  d="M4 8.5A2.5 2.5 0 0 1 6.5 6h1.6l1.2-1.8h5.4L15.9 6h1.6A2.5 2.5 0 0 1 20 8.5v8a2.5 2.5 0 0 1-2.5 2.5h-11A2.5 2.5 0 0 1 4 16.5z"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinejoin="round"
                />
                <circle cx="12" cy="12.5" r="3.2" fill="none" stroke="currentColor" strokeWidth="1.8" />
              </svg>
              {fileName ? "Change" : "Choose photo"}
            </span>
            <span className={styles.fileName} aria-hidden="true">
              {fileName ?? "No photo yet"}
            </span>
          </span>
        </label>
        {image && <FeetPreview image={image} feet={feet} />}
        <label>
          Instagram username
          <input
            value={ig}
            onChange={(e) => setIg(e.target.value)}
            autoCapitalize="none"
            autoCorrect="off"
            placeholder="@yourname"
            required
          />
          <span className={styles.wait}>
            Reminders come by Instagram DM. Send{" "}
            <a
              href={`https://ig.me/m/${IG_HANDLE}`}
              target="_blank"
              rel="noreferrer"
            >
              @{IG_HANDLE}
            </a>{" "}
            a message first so they can reach you.
          </span>
        </label>

        <div className={styles.ate}>
          <span>What you ate</span>
          {receipt.items.map((item, n) => {
            // Colors follow join order, so a person keeps their color on every row.
            const others = joined
              .map((p, i) => ({ ...p, color: TAG_COLORS[i % TAG_COLORS.length] }))
              .filter((p) => p.id !== me?.id && p.items.includes(n));
            const eaters = others.length + (items.includes(n) ? 1 : 0);
            return (
              <div key={n} className={styles.itemWrap}>
                <label className={styles.item}>
                  <input
                    type="checkbox"
                    checked={items.includes(n)}
                    onChange={() => toggle(n)}
                  />
                  {item.name} <span>{usd(item.price)}</span>
                </label>
                <div className={styles.claims} aria-live="polite">
                  {others.map((p) => (
                    <b
                      key={p.id}
                      className={styles.tag}
                      style={{ background: p.color }}
                      title={p.name}
                      aria-label={p.name}
                    >
                      {initials(p.name)}
                    </b>
                  ))}
                  {eaters === 0 && <em className={styles.nobody}>nobody yet</em>}
                  {eaters > 1 && (
                    <em className={styles.split}>
                      shared ×{eaters} · {usd(item.price / eaters)} each
                    </em>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </fieldset>
      {error && <p role="alert">{error}</p>}
      <button type="submit" className={styles.submit} disabled={!valid || busy}>
        {busy ? "Joining…" : "Join"}
      </button>
    </form>
  );
}

/** The picked photo with the detector's boxes drawn on it, and whether it counts as a feet photo. */
function FeetPreview({
  image,
  feet,
}: {
  image: string;
  feet:
    | { status: "checking" }
    | { status: "done"; result: FeetResult; token?: string }
    | { status: "error"; message: string }
    | null;
}) {
  const result = feet?.status === "done" ? feet.result : null;
  const pct = (v: number, of: number) =>
    `${Math.max(0, Math.min(100, (v / of) * 100))}%`;
  return (
    <div style={{ display: "grid", gap: 8 }}>
      <div style={{ position: "relative", width: "100%", maxWidth: 360 }}>
        <img
          src={image}
          alt="Your feet"
          style={{ display: "block", width: "100%", borderRadius: 12 }}
        />
        {result?.boxes.map((b, i) => {
          const color = b.accept ? "#22c55e" : "#ef4444";
          return (
            <div
              key={i}
              style={{
                position: "absolute",
                left: pct(b.box.xmin, result.width),
                top: pct(b.box.ymin, result.height),
                width: pct(b.box.xmax - b.box.xmin, result.width),
                height: pct(b.box.ymax - b.box.ymin, result.height),
                border: `3px solid ${color}`,
                borderRadius: 6,
                pointerEvents: "none",
              }}
            >
              <span
                style={{
                  position: "absolute",
                  top: -2,
                  left: -2,
                  background: color,
                  color: "#000",
                  fontSize: 11,
                  fontWeight: 600,
                  padding: "1px 5px",
                  borderRadius: "4px 0 4px 0",
                  whiteSpace: "nowrap",
                }}
              >
                {b.label.replace(/^an? /, "")} {Math.round(b.score * 100)}%
              </span>
            </div>
          );
        })}
      </div>
      <p
        role="status"
        style={{
          margin: 0,
          fontWeight: 600,
          color: result ? (result.ok ? "#16a34a" : "#dc2626") : undefined,
        }}
      >
        {feet?.status === "checking" && "Checking for feet…"}
        {feet?.status === "error" && feet.message}
        {result?.ok && `The feet experts approve!`}
        {result &&
          !result.ok &&
          `❌ We couldn't find feet in this photo${result.boxes[0] ? ` (looks like ${result.boxes[0].label.replace(/^an? /, "")})` : ""}. Pick a photo of your feet.`}
      </p>
    </div>
  );
}
