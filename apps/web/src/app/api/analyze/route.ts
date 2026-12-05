import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { extractReceipt } from "@/lib/receipt";
import { getDb, type UploadDoc } from "@/lib/db";
import { putImage } from "@/lib/s3";

export const runtime = "nodejs";

export async function POST(req: Request) {
  try {
    const form = await req.formData();
    const image = form.get("image");
    if (!(image instanceof File)) {
      return NextResponse.json({ error: "image required" }, { status: 400 });
    }

    const bytes = new Uint8Array(await image.arrayBuffer());

    let receipt;
    try {
      receipt = await extractReceipt(Buffer.from(bytes).toString("base64"));
    } catch (e) {
      console.error("[analyze] extraction failed:", e);
      return NextResponse.json({ error: `could not read receipt: ${(e as Error).message}` }, { status: 422 });
    }

    // Persistence is best-effort so scanning works without S3/Postgres configured (e.g. local dev).
    const key = `uploads/${randomUUID()}.jpg`;
    let stored = false;
    try {
      await putImage(key, bytes, "image/jpeg");
      await (await getDb()).collection<UploadDoc>("uploads").insertOne({ s3_key: key, analysis: receipt, created_at: new Date() });
      stored = true;
    } catch (e) {
      console.warn("[analyze] storing upload failed (continuing):", (e as Error).message);
    }

    return NextResponse.json({ key: stored ? key : null, stored, receipt });
  } catch (e) {
    console.error("[analyze] unexpected error:", e);
    return NextResponse.json({ error: (e as Error).message || "server error" }, { status: 500 });
  }
}
