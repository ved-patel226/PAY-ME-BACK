"use client";

import { useEffect, useState } from "react";
import styles from "./People.module.css";

export interface Person { id: string; name: string; picture: string | null }

export function Avatar({ p, size = 32 }: { p: Person; size?: number }) {
  // eslint-disable-next-line @next/next/no-img-element
  return p.picture
    ? <img className={styles.avatar} src={p.picture} alt="" width={size} height={size} />
    : <span className={styles.avatar} style={{ width: size, height: size }} aria-hidden>{p.name[0]}</span>;
}

/** Sign-in button, or the signed-in user's avatar + sign out. */
export function AuthBar({ onUser }: { onUser?: (u: Person | null) => void }) {
  const [user, setUser] = useState<Person | null | undefined>(undefined);
  useEffect(() => {
    fetch("/api/me").then((r) => r.json()).then((d) => { setUser(d.user); onUser?.(d.user); }).catch(() => setUser(null));
  }, [onUser]);

  if (user === undefined) return null;
  if (!user) return <a className={styles.signin} href="/api/auth/slack">Sign in with Slack</a>;
  return (
    <div className={styles.me}>
      <Avatar p={user} />
      <span>{user.name}</span>
      <button className={styles.link} onClick={async () => { await fetch("/api/auth/logout", { method: "POST" }); setUser(null); onUser?.(null); }}>
        Sign out
      </button>
    </div>
  );
}

/** Search Hack Club Slack people and add them to the receipt. */
export function PeoplePicker({ selected, onChange }: { selected: Person[]; onChange: (p: Person[]) => void }) {
  const [q, setQ] = useState("");
  const [results, setResults] = useState<Person[]>([]);

  useEffect(() => {
    if (q.trim().length < 2) { setResults([]); return; }
    const ctl = new AbortController();
    const t = setTimeout(() => {
      fetch(`/api/people?q=${encodeURIComponent(q.trim())}`, { signal: ctl.signal })
        .then((r) => r.json()).then((d) => setResults(d.people ?? [])).catch(() => {});
    }, 250);
    return () => { clearTimeout(t); ctl.abort(); };
  }, [q]);

  const chosen = new Set(selected.map((p) => p.id));
  return (
    <section className={styles.picker} aria-label="Who's splitting this?">
      <h3>Who&rsquo;s splitting this?</h3>
      <input type="search" placeholder="Search by Slack name…" value={q} onChange={(e) => setQ(e.target.value)} />
      {results.filter((p) => !chosen.has(p.id)).length > 0 && (
        <ul className={styles.results}>
          {results.filter((p) => !chosen.has(p.id)).map((p) => (
            <li key={p.id}>
              <button onClick={() => { onChange([...selected, p]); setQ(""); setResults([]); }}>
                <Avatar p={p} /> {p.name}
              </button>
            </li>
          ))}
        </ul>
      )}
      {selected.length > 0 && (
        <ul className={styles.chips}>
          {selected.map((p) => (
            <li key={p.id}>
              <Avatar p={p} size={24} /> {p.name}
              <button aria-label={`Remove ${p.name}`} onClick={() => onChange(selected.filter((x) => x.id !== p.id))}>×</button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
