"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useScan } from "@/components/ScanProvider";
import styles from "./ImageCapture.module.css";

export function ImageCapture() {
  const { start, reset } = useScan();
  const router = useRouter();

  // /scan always starts fresh, e.g. after backing out of the people page.
  useEffect(() => {
    reset();
  }, [reset]);

  function onChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    start(file); // keeps running in the layout while the next page is showing
    router.push("/scan/people");
    e.target.value = ""; // allow re-selecting the same file
  }

  return (
    <label className={styles.picker}>
      <span className={styles.art} aria-hidden="true">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/receipt.png"
          alt=""
          width={433}
          height={1083}
          draggable={false}
        />
        {/* <span className={styles.scanline} /> */}
      </span>
      <span className={styles.title}>Snap or upload the receipt</span>
      <span className={styles.sub}>A flat, well-lit photo works best.</span>
      <span className={styles.cta}>Upload receipt</span>
      <input
        type="file"
        accept="image/*"
        capture="environment"
        onChange={onChange}
      />
    </label>
  );
}
