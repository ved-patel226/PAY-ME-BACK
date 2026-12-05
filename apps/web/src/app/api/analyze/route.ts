import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { anthropic, MODEL } from "@/lib/anthropic";
import { pool } from "@/lib/db";
import { putImage } from "@/lib/s3";

export const runtime = "nodejs";

export async function POST(req: Request) {
  const form = await req.formData();
  const image = form.get("image");
  if (!(image instanceof File)) {
    return NextResponse.json({ error: "image required" }, { status: 400 });
  }

  const bytes = new Uint8Array(await image.arrayBuffer());
  const key = `uploads/${randomUUID()}.jpg`;
  await putImage(key, bytes, "image/jpeg");

  const msg = await anthropic.messages.create({
    model: MODEL,
    max_tokens: 1024,
    messages: [
      {
        role: "user",
        content: [
          {
            type: "image",
            source: { type: "base64", media_type: "image/jpeg", data: Buffer.from(bytes).toString("base64") },
          },
          { type: "text", text: "Describe what is in this image." }, // TODO: real prompt
        ],
      },
    ],
  });

  const text = msg.content.flatMap((b) => (b.type === "text" ? [b.text] : [])).join("\n");
  await pool.query("INSERT INTO uploads (s3_key, analysis) VALUES ($1, $2)", [key, { text }]);

  return NextResponse.json({ key, text });
}
