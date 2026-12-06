export interface FootVerdict {
  ok: boolean;
  label: "barefoot" | "foot_covered" | "something_else";
  is_barefoot: boolean;
  confidence?: number;
  error?: string;
}

/**
 * Calls the local Python CLIP service (FOOT_CHECK_URL).
 * If FOOT_CHECK_URL is not set, skips verification so local dev still works without Python running.
 */
export async function verifyFootPhoto(image: string): Promise<FootVerdict> {
  const url = process.env.FOOT_CHECK_URL;
  if (!url) {
    return { ok: true, label: "barefoot", is_barefoot: true };
  }

  let data: { label?: string; is_barefoot?: boolean; confidence?: number };
  try {
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ image }),
      signal: AbortSignal.timeout(15_000),
    });
    if (!res.ok) throw new Error(`foot-check ${res.status}`);
    data = (await res.json()) as {
      label?: string;
      is_barefoot?: boolean;
      confidence?: number;
    };
  } catch {
    return {
      ok: false,
      label: "something_else",
      is_barefoot: false,
      error: "Foot verification service isn't responding right now.",
    };
  }

  const label =
    data.label === "barefoot" || data.label === "foot_covered"
      ? data.label
      : "something_else";
  const isBarefoot = Boolean(data.is_barefoot);

  if (isBarefoot) {
    return { ok: true, label, is_barefoot: true, confidence: data.confidence };
  }

  const error =
    label === "foot_covered"
      ? "Nice try — take the socks/shoes off. Barefoot only."
      : "That doesn't look like a barefoot photo. Upload a real one.";

  return {
    ok: true,
    label,
    is_barefoot: false,
    confidence: data.confidence,
    error,
  };
}