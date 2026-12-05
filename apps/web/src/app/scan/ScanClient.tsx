"use client";

import { useCallback, useState } from "react";
import { AuthBar } from "@/components/People";
import { ImageCapture } from "@/components/ImageCapture";

export function ScanClient() {
  const [signedIn, setSignedIn] = useState(false);
  const onUser = useCallback((u: unknown) => setSignedIn(!!u), []);
  return (
    <>
      <div style={{ marginBottom: "var(--space-lg)" }}><AuthBar onUser={onUser} /></div>
      <ImageCapture signedIn={signedIn} />
    </>
  );
}
