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
      Upload receipt
      <input
        type="file"
        accept="image/*"
        capture="environment"
        onChange={onChange}
      />
    </label>
  );
}
