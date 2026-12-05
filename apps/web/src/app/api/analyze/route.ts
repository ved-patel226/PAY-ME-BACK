import { NextResponse } from "next/server";
import { extractReceipt, isReceiptImageType } from "@/lib/receipt";
import { getUser } from "@/lib/auth";
import { getDb, type UploadDoc } from "@/lib/db";

export const runtime = "nodejs";

export async function POST(req: Request) {
  if (!(await getUser())) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  try {
    const form = await req.formData();
    const image = form.get("image");
    if (!(image instanceof File)) {
      return NextResponse.json({ error: "image required" }, { status: 400 });
    }

    const mediaType = image.type || "image/jpeg";
    if (!isReceiptImageType(mediaType)) {
      return NextResponse.json({ error: "image must be JPEG, PNG, or WebP" }, { status: 400 });
    }

    const bytes = new Uint8Array(await image.arrayBuffer());

    let receipt;
    try {
      receipt = await extractReceipt(
        Buffer.from(bytes).toString("base64"),
        mediaType,
        req.signal,
      );
    } catch (e) {
      if (req.signal.aborted) {
        console.log("[analyze] client disconnected, extraction cancelled");
        return new NextResponse(null, { status: 499 });
      }
      console.error("[analyze] extraction failed:", e);
      return NextResponse.json({ error: `could not read receipt: ${(e as Error).message}` }, { status: 422 });
    }

    // Persistence is best-effort so scanning still works if Mongo is down.
    let stored = false;
    try {
      await (await getDb()).collection<UploadDoc>("uploads").insertOne({ analysis: receipt, created_at: new Date() });
      stored = true;
    } catch (e) {
      console.warn("[analyze] storing upload failed (continuing):", (e as Error).message);
    }

    return NextResponse.json({ stored, receipt });
  } catch (e) {
    console.error("[analyze] unexpected error:", e);
    return NextResponse.json({ error: (e as Error).message || "server error" }, { status: 500 });
  }
}
