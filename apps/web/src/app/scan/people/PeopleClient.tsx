"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useScan } from "@/components/ScanProvider";
import styles from "./People.module.css";

interface Person { name: string; phone: string; items: number[] }
const blank = (): Person => ({ name: "", phone: "", items: [] });
const usd = (n: number) => n.toLocaleString("en-US", { style: "currency", currency: "USD" });

export function PeopleClient() {
  const { phase, receipt, error } = useScan();
  const router = useRouter();

  // No scan in progress (refresh, direct visit): this page isn't reachable, so go back to /scan.
  useEffect(() => { if (phase === "idle") router.replace("/scan"); }, [phase, router]);
  const [people, setPeople] = useState<Person[]>([blank()]);
  const [saved, setSaved] = useState(false);

  const update = (i: number, patch: Partial<Person>) =>
    setPeople((p) => p.map((x, j) => (j === i ? { ...x, ...patch } : x)));
  const toggle = (i: number, item: number) =>
    update(i, { items: people[i].items.includes(item) ? people[i].items.filter((n) => n !== item) : [...people[i].items, item] });

  if (phase === "idle") return null;

  const valid = people.every((p) => p.name.trim() && p.phone.replace(/\D/g, "").length >= 10);

  function submit(e: React.FormEvent) {
    e.preventDefault();
    sessionStorage.setItem("people", JSON.stringify(people));
    setSaved(true);
  }

  return (
    <form onSubmit={submit} className={styles.form}>
      {people.map((p, i) => (
        <fieldset className={styles.person} key={i}>
          <legend>Person {i + 1}</legend>
          <label>Name<input value={p.name} onChange={(e) => update(i, { name: e.target.value })} autoComplete="off" required /></label>
          <label>Phone number<input type="tel" inputMode="tel" value={p.phone} onChange={(e) => update(i, { phone: e.target.value })} placeholder="(555) 123-4567" required /></label>
          <div className={styles.ate}>
            <span>What they ate</span>
            {!receipt && phase === "running" && <em className={styles.wait}>Reading the receipt… items will show up here.</em>}
            {!receipt && phase === "error" && <em className={styles.wait}>{error}</em>}
            {receipt?.items.map((item, n) => (
              <label key={n} className={styles.item}>
                <input type="checkbox" checked={p.items.includes(n)} onChange={() => toggle(i, n)} />
                {item.name} <span>{usd(item.price)}</span>
              </label>
            ))}
          </div>
          {people.length > 1 && <button type="button" className={styles.link} onClick={() => setPeople(people.filter((_, j) => j !== i))}>Remove</button>}
        </fieldset>
      ))}

      <button type="button" className={styles.add} onClick={() => setPeople([...people, blank()])}>+ Add person</button>
      <button type="submit" className={styles.submit} disabled={!valid}>Continue</button>
      {saved && <p role="status">Saved {people.length} {people.length === 1 ? "person" : "people"}.</p>}
    </form>
  );
}
