"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import { resizeImage } from "@/lib/resize";
import type { Receipt } from "@/lib/receipt";
import styles from "./ScanStatus.module.css";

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

const usd = (n: number) =>
  n.toLocaleString("en-US", { style: "currency", currency: "USD" });

export function ScanProvider({ children }: { children: React.ReactNode }) {
  const [phase, setPhase] = useState<Phase>("idle");
  const [receipt, setReceipt] = useState<Receipt | null>(null);
  const [error, setError] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  // Cancel the in-flight analysis (and so the LM Studio call) when the user leaves /scan or closes the apge
  useEffect(() => {
    const cancel = () => abortRef.current?.abort();
    window.addEventListener("pagehide", cancel);
    return () => {
      window.removeEventListener("pagehide", cancel);
      cancel();
    };
  }, []);

  // Back to a clean slate: cancel any scan, forget its result, hide the status bar.
  const reset = useCallback(() => {
    abortRef.current?.abort();
    sessionStorage.removeItem("receipt");
    sessionStorage.removeItem("session");
    setPhase("idle");
    setReceipt(null);
    setError(null);
  }, []);

  const start = useCallback((file: File) => {
    abortRef.current?.abort();
    const ctrl = (abortRef.current = new AbortController());
    sessionStorage.removeItem("receipt");
    sessionStorage.removeItem("session");
    setPhase("running");
    setError(null);
    setReceipt(null);

    (async () => {
      try {
        const blob = await resizeImage(file);
        const form = new FormData();
        form.append("image", blob, "capture.jpg");
        const req = fetch("/api/analyze", {
          method: "POST",
          body: form,
          signal: ctrl.signal,
        });
        const res = await req;
        const data = await res.json().catch(() => null);
        if (!res.ok || !data || data.error)
          throw new Error(
            data?.error ??
              `Server error (${res.status}). Check the dev server logs.`,
          );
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

  return (
    <Ctx.Provider value={{ phase, receipt, error, start, reset }}>
      {children}
    </Ctx.Provider>
  );
}

/** Inline scan progress for page content. Renders nothing while idle. */
export function ScanStatus() {
  const { phase, receipt, error } = useScan();
  return (
    <>
      {phase !== "idle" && (
        <div
          className={`${styles.bar} ${phase === "error" ? styles.err : ""}`}
          role="status"
          aria-live="polite"
        >
          {phase === "running" && <span>Reading the receipt…</span>}
          {phase === "done" && receipt && (
            <>
              <span>Receipt read:</span>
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
    </>
  );
}
