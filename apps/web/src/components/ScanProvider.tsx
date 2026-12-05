"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { resizeImage } from "@/lib/resize";
import type { Receipt } from "@/lib/receipt";
import styles from "./ScanStatus.module.css";

type Stage = "prep" | "upload" | "read";
type Phase = "idle" | "running" | "done" | "error";

interface Scan {
  phase: Phase;
  receipt: Receipt | null;
  error: string | null;
  start: (file: File) => void;
  reset: () => void;
}

const Ctx = createContext<Scan | null>(null);
export const useScan = () => {
  const v = useContext(Ctx);
  if (!v) throw new Error("useScan must be used inside <ScanProvider>");
  return v;
};

// "prep" and "upload" reflect real work. The model call is one opaque request, so the
// "read" sub-messages are paced by elapsed time to show the user we're still working.
const STAGE_DETAIL: Record<Exclude<Stage, "read">, [string, string]> = {
  prep: ["Preparing your photo", "Resizing and compressing it"],
  upload: ["Sending it securely", "Uploading the image"],
};
const READ_SUBSTEPS: [number, string][] = [
  [0, "Finding the merchant"],
  [6, "Listing each item"],
  [14, "Matching prices to items"],
  [24, "Checking tax and tip"],
  [34, "Verifying the total"],
];

const usd = (n: number) => n.toLocaleString("en-US", { style: "currency", currency: "USD" });

export function ScanProvider({ children }: { children: React.ReactNode }) {
  const [phase, setPhase] = useState<Phase>("idle");
  const [stage, setStage] = useState<Stage>("prep");
  const [startedAt, setStartedAt] = useState(0);
  const [receipt, setReceipt] = useState<Receipt | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [elapsed, setElapsed] = useState(0);
  const abortRef = useRef<AbortController | null>(null);

  // Cancel the in-flight analysis (and so the LM Studio call) when the user leaves /scan or closes the page.
  useEffect(() => {
    const cancel = () => abortRef.current?.abort();
    window.addEventListener("pagehide", cancel);
    return () => { window.removeEventListener("pagehide", cancel); cancel(); };
  }, []);

  useEffect(() => {
    if (phase !== "running") return;
    const t = setInterval(() => setElapsed(Math.floor((Date.now() - startedAt) / 1000)), 500);
    return () => clearInterval(t);
  }, [phase, startedAt]);

  // Back to a clean slate: cancel any scan, forget its result, hide the status bar.
  const reset = useCallback(() => {
    abortRef.current?.abort();
    sessionStorage.removeItem("receipt");
    sessionStorage.removeItem("people");
    setPhase("idle");
    setReceipt(null);
    setError(null);
  }, []);

  const start = useCallback((file: File) => {
    abortRef.current?.abort();
    const ctrl = (abortRef.current = new AbortController());
    sessionStorage.removeItem("receipt");
    setPhase("running");
    setError(null);
    setReceipt(null);
    setStage("prep");
    setElapsed(0);
    setStartedAt(Date.now());

    (async () => {
      try {
        const blob = await resizeImage(file);
        const form = new FormData();
        form.append("image", blob, "capture.jpg");
        setStage("upload");
        const req = fetch("/api/analyze", { method: "POST", body: form, signal: ctrl.signal });
        // fetch has no upload-progress event; the photo is small after resizing, so move on shortly.
        setTimeout(() => setStage((s) => (s === "upload" ? "read" : s)), 1200);
        const res = await req;
        const data = await res.json().catch(() => null);
        if (!res.ok || !data || data.error) throw new Error(data?.error ?? `Server error (${res.status}). Check the dev server logs.`);
        sessionStorage.setItem("receipt", JSON.stringify(data.receipt));
        setReceipt(data.receipt);
        setPhase("done");
      } catch (err) {
        if (ctrl.signal.aborted) return;
        setError(err instanceof Error ? err.message : "Something went wrong.");
        setPhase("error");
      }
    })();
  }, []);

  let sub = 0;
  READ_SUBSTEPS.forEach(([t], i) => { if (elapsed >= t) sub = i; });
  const [title, detail] =
    stage === "read" ? ["Reading the receipt", READ_SUBSTEPS[sub][1]] : STAGE_DETAIL[stage];
  const step = stage === "prep" ? 1 : stage === "upload" ? 2 : 3;

  return (
    <Ctx.Provider value={{ phase, receipt, error, start, reset }}>
      {phase !== "idle" && (
        <div className={`${styles.bar} ${phase === "error" ? styles.err : ""}`} role="status" aria-live="polite">
          {phase === "running" && (
            <>
              <span className={styles.marker} aria-hidden>●</span>
              <strong>{title}</strong>
              <span>{detail}…</span>
              <span className={styles.meta}>Step {step} of 3 · {elapsed}s</span>
              {elapsed >= 50 && <span className={styles.meta}>Long receipts take a bit longer</span>}
            </>
          )}
          {phase === "done" && receipt && (
            <>
              <span aria-hidden>✓</span>
              <strong>Receipt read</strong>
              <span>
                {[receipt.merchant, receipt.total != null && usd(receipt.total)]
                  .filter(Boolean)
                  .join(" · ")}
              </span>
            </>
          )}
          {phase === "error" && (
            <>
              <span aria-hidden>!</span>
              <strong>Couldn't read the receipt</strong>
              <span>{error}</span>
              <a href="/scan">Try again</a>
            </>
          )}
        </div>
      )}
      {children}
    </Ctx.Provider>
  );
}
