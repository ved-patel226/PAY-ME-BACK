"use client";

import { useState } from "react";
import { resizeImage } from "@/lib/resize";

export function ImageCapture() {
  const [result, setResult] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);

  async function onChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setBusy(true);
    try {
      const blob = await resizeImage(file);
      const form = new FormData();
      form.append("image", blob, "capture.jpg");
      const res = await fetch("/api/analyze", { method: "POST", body: form });
      setResult(await res.json());
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <input type="file" accept="image/*" capture="environment" onChange={onChange} disabled={busy} />
      {busy && <p>Analyzing…</p>}
      {result != null && <pre>{JSON.stringify(result, null, 2)}</pre>}
    </div>
  );
}
