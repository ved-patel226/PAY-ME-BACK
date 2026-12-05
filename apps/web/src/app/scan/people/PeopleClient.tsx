"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ScanStatus, useScan } from "@/components/ScanProvider";
import styles from "./People.module.css";

interface Joined {
  id: string;
  name: string;
  image?: string;
  ig_username?: string;
  items: number[];
  paid?: boolean;
  consent?: string;
}
interface AgentStatus {
  status: string;
  activity: string;
  instagram_mode: string;
  heartbeats: number;
  thinking: string | null;
  deadline_in_ms: number | null;
  next_heartbeat_in_ms: number | null;
  participants: {
    name: string;
    owed: number;
    paid: boolean;
    reminders: number;
    penalty: string;
    penalty_note: string | null;
    post_url: string | null;
  }[];
}
interface Host {
  code: string;
  hostToken: string;
}
interface Active extends Host {
  merchant: string | null;
  joined: number;
}

export function PeopleClient() {
  const { phase, receipt } = useScan();
  const router = useRouter();
  const [host, setHost] = useState<Host | null>(null);
  const [people, setPeople] = useState<Joined[]>([]);
  const [failure, setFailure] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [started, setStarted] = useState(false);
  const [starting, setStarting] = useState(false);
  const [conflict, setConflict] = useState<Active | null>(null);
  const [agent, setAgent] = useState<AgentStatus | null>(null);
  const creating = useRef(false);

  // resume an existing session after a refresh; otherwise it's created once the scan finishes.
  useEffect(() => {
    const saved = sessionStorage.getItem("session");
    if (saved) setHost(JSON.parse(saved));
    else if (phase === "idle") router.replace("/scan");
  }, [phase, router]);

  const create = useCallback(
    (existing?: "delete" | "keep") => {
      if (!receipt) return;
      creating.current = true;
      setConflict(null);
      setFailure(null);
      fetch("/api/sessions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ receipt, existing }),
      })
        .then(async (r) => {
          const d = await r.json();
          if (r.status === 409 && d.active) {
            setConflict(d.active);
            return;
          }
          if (!r.ok) throw new Error(d.error ?? "Could not create the link.");
          sessionStorage.setItem("session", JSON.stringify(d));
          setHost(d);
        })
        .catch((e) => {
          creating.current = false;
          setFailure(e.message);
        });
    },
    [receipt],
  );

  useEffect(() => {
    if (host || creating.current || phase !== "done" || !receipt) return;
    create();
  }, [host, phase, receipt, create]);

  const poll = useCallback(async () => {
    if (!host) return;
    const r = await fetch(`/api/sessions/${host.code}`, {
      headers: { "x-host-token": host.hostToken },
      cache: "no-store",
    });
    if (r.ok) {
      const d = await r.json();
      setPeople(d.participants);
      setStarted(d.started);
      if (d.started) {
        const a = await fetch(`/api/agents/${host.code}`, {
          cache: "no-store",
        });
        if (a.ok) setAgent(await a.json());
      }
    }
  }, [host]);

  useEffect(() => {
    if (!host) return;
    poll();
    const t = setInterval(poll, started ? 1000 : 4000);
    return () => clearInterval(t);
  }, [host, poll, started]);

  const link = host ? `${window.location.origin}/j/${host.code}` : "";

  async function share() {
    if (navigator.share) {
      try {
        await navigator.share({ url: link });
        return;
      } catch {
        /* cancelled: fall through to copy */
      }
    }
    await navigator.clipboard.writeText(link);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  async function kick(p: Joined) {
    if (!host || !window.confirm(`Remove ${p.name}?`)) return;
    setFailure(null);
    const prev = people;
    setPeople((l) => l.filter((x) => x.id !== p.id));
    const r = await fetch(
      `/api/sessions/${host.code}/participants/${encodeURIComponent(p.id)}`,
      { method: "DELETE", headers: { "x-host-token": host.hostToken } },
    );
    if (!r.ok) {
      setPeople(prev);
      setFailure(
        (await r.json().catch(() => null))?.error ?? "Could not remove them.",
      );
    }
  }

  async function markPaid(p: Joined, paid: boolean) {
    if (!host) return;
    setFailure(null);
    const r = await fetch(
      `/api/sessions/${host.code}/participants/${encodeURIComponent(p.id)}/paid`,
      {
        method: paid ? "POST" : "DELETE",
        headers: { "x-host-token": host.hostToken },
      },
    );
    if (!r.ok)
      setFailure(
        (await r.json().catch(() => null))?.error ?? "Could not update.",
      );
    else setPeople((l) => l.map((x) => (x.id === p.id ? { ...x, paid } : x)));
  }

  async function start() {
    if (!host) return;
    setStarting(true);
    setFailure(null);
    try {
      const r = await fetch(`/api/sessions/${host.code}/start`, {
        method: "POST",
        headers: { "x-host-token": host.hostToken },
      });
      if (!r.ok)
        throw new Error(
          (await r.json().catch(() => null))?.error ?? "Could not start.",
        );
      setStarted(true);
    } catch (e) {
      setFailure(e instanceof Error ? e.message : "Could not start.");
    } finally {
      setStarting(false);
    }
  }

  if (!host) {
    if (phase === "idle") return null;
    return (
      <>
        <ScanStatus />
        {failure && <p role="alert">{failure}</p>}
        {conflict && (
          <fieldset className={styles.person}>
            <legend>You already have an active receipt</legend>
            <p>
              {conflict.merchant ?? "Your current receipt"} · {conflict.joined}{" "}
              joined. What should happen to it?
            </p>
            <button
              type="button"
              className={styles.submit}
              onClick={() => create("delete")}
            >
              Delete it and use this one
            </button>
            <button
              type="button"
              className={styles.add}
              onClick={() => create("keep")}
            >
              Keep it and create a new one
            </button>
          </fieldset>
        )}
        {phase === "running" && (
          <p className={styles.wait}>
            Your link shows up here when the receipt is read.
          </p>
        )}
      </>
    );
  }

  return (
    <div className={styles.form}>
      <ScanStatus />
      <fieldset className={styles.person}>
        <legend>Your link</legend>
        <input
          readOnly
          value={link}
          onFocus={(e) => e.currentTarget.select()}
          aria-label="Share link"
        />
        <button type="button" className={styles.submit} onClick={share}>
          {copied ? "Copied" : "Share link"}
        </button>
      </fieldset>

      <fieldset className={styles.person}>
        <legend>Joined ({people.length})</legend>
        {people.length === 0 && (
          <em className={styles.wait}>
            Nobody yet. People show up here as they open the link.
          </em>
        )}
        {people.map((p) => (
          <div key={p.id} className={styles.row}>
            <div>
              <strong>{p.name}</strong>{" "}
              <span className={styles.wait}>
                {p.ig_username && `@${p.ig_username} · `}{p.items.length}{" "}
                {p.items.length === 1 ? "item" : "items"}
              </span>
            </div>
            {started && (
              <label className={styles.item}>
                <input
                  type="checkbox"
                  checked={Boolean(p.paid)}
                  onChange={(e) => markPaid(p, e.target.checked)}
                />{" "}
                Paid
              </label>
            )}
            {!started && (
              <button
                type="button"
                className={styles.kick}
                onClick={() => kick(p)}
                aria-label={`Remove ${p.name}`}
              >
                <svg
                  viewBox="0 0 24 24"
                  width="20"
                  height="20"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14M10 10v6M14 10v6" />
                </svg>
              </button>
            )}
          </div>
        ))}
      </fieldset>

      {failure && <p role="alert">{failure}</p>}
      {started ? (
        <>
          <p role="status">
            <strong>Started.</strong> The link is closed and picks are final.
            Tick people off as they pay.
          </p>
          {agent && (
            <fieldset className={styles.person} aria-live="polite">
              <legend>
                Payment agent ·{" "}
                {agent.status === "running" ? agent.activity : "finished"}
              </legend>
              {agent.status === "running" && (
                <p className={styles.wait}>
                  Next nudge in{" "}
                  {Math.ceil((agent.next_heartbeat_in_ms ?? 0) / 1000)}s ·
                  deadline in {Math.ceil((agent.deadline_in_ms ?? 0) / 1000)}s ·{" "}
                  {agent.heartbeats} sent
                  {agent.instagram_mode === "dry" && " · Instagram: dry run"}
                </p>
              )}
              {agent.thinking && (
                <p>
                  <em>{agent.thinking}</em>
                </p>
              )}
              {agent.participants.map((p) => (
                <div key={p.name} className={styles.row}>
                  <span>
                    <strong>{p.name}</strong>{" "}
                    {p.owed.toLocaleString("en-US", {
                      style: "currency",
                      currency: "USD",
                    })}
                  </span>
                  <span className={styles.wait}>
                    {p.paid ? (
                      "paid"
                    ) : p.post_url ? (
                      <a href={p.post_url} target="_blank" rel="noreferrer">
                        posted
                      </a>
                    ) : p.penalty === "waiting" ? (
                      `${p.reminders} nudges`
                    ) : (
                      p.penalty.replace("_", " ")
                    )}
                  </span>
                </div>
              ))}
              <a
                href={`/api/agents/${host.code}`}
                target="_blank"
                rel="noreferrer"
                className={styles.wait}
              >
                Public status JSON
              </a>
            </fieldset>
          )}
        </>
      ) : (
        <button
          type="button"
          className={styles.submit}
          onClick={start}
          disabled={people.length === 0 || starting}
        >
          {starting ? "Starting…" : "Start"}
        </button>
      )}
    </div>
  );
}
