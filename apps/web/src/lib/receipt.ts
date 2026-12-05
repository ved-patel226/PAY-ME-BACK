import { z } from "zod";
import { anthropic } from "@/lib/anthropic";
import { config } from "@/lib/config";

export const Receipt = z.object({
  merchant: z.string().nullable(),
  items: z.array(
    z.object({
      name: z.string(),
      quantity: z.number(),
      price: z.number(), // line total in dollars
    }),
  ),
  subtotal: z.number().nullable(),
  tax: z.number().nullable(),
  tip: z.number().nullable(),
  total: z.number().nullable(),
});
export type Receipt = z.infer<typeof Receipt>;
export type ReceiptImageType = "image/jpeg" | "image/png" | "image/webp";

export function isReceiptImageType(mediaType: string): mediaType is ReceiptImageType {
  return mediaType === "image/jpeg" || mediaType === "image/png" || mediaType === "image/webp";
}

const num = { type: "number" };
const numOrNull = { type: ["number", "null"] };
const schema = {
  type: "object",
  properties: {
    merchant: { type: ["string", "null"] },
    items: {
      type: "array",
      items: {
        type: "object",
        properties: {
          name: { type: "string" },
          quantity: num,
          price: { ...num, description: "Line total in dollars, not unit price" },
        },
        required: ["name", "quantity", "price"],
        additionalProperties: false,
      },
    },
    subtotal: numOrNull,
    tax: numOrNull,
    tip: numOrNull,
    total: numOrNull,
  },
  required: ["merchant", "items", "subtotal", "tax", "tip", "total"],
  additionalProperties: false,
} as const;

async function viaClaude(b64: string, mediaType: ReceiptImageType, signal?: AbortSignal): Promise<Receipt> {
  const msg = await anthropic.messages.create({
    model: config.claude.model,
    max_tokens: config.receipt.maxTokens,
    tools: [{ name: "record_receipt", description: "Record the receipt contents.", input_schema: schema as never }],
    tool_choice: { type: "tool", name: "record_receipt" },
    messages: [
      {
        role: "user",
        content: [
          { type: "image", source: { type: "base64", media_type: mediaType, data: b64 } },
          { type: "text", text: config.receipt.prompt },
        ],
      },
    ],
  }, { signal });
  const tu = msg.content.find((b) => b.type === "tool_use");
  if (!tu || tu.type !== "tool_use") throw new Error("no tool_use in response");
  return Receipt.parse(tu.input);
}

async function viaLmStudio(b64: string, mediaType: ReceiptImageType, signal?: AbortSignal): Promise<Receipt> {
  const res = await fetch(`${config.lmstudio.url}/chat/completions`, {
    signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(config.lmstudio.timeoutMs)]) : AbortSignal.timeout(config.lmstudio.timeoutMs),
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      model: config.lmstudio.model,
      temperature: 0,
      messages: [
        {
          role: "user",
          content: [
            { type: "image_url", image_url: { url: `data:${mediaType};base64,${b64}` } },
            { type: "text", text: config.receipt.prompt },
          ],
        },
      ],
      response_format: { type: "json_schema", json_schema: { name: "receipt", strict: true, schema } },
    }),
  });
  if (!res.ok) throw new Error(`LM Studio ${res.status}: ${await res.text()}`);
  const data = await res.json();
  const m = data?.choices?.[0]?.message;
  // Reasoning models in LM Studio can emit structured output into reasoning_content and leave content empty.
  const content: string | undefined = m?.content?.trim() || m?.reasoning_content?.trim();
  if (!content) throw new Error(`LM Studio returned no content: ${JSON.stringify(data).slice(0, 300)}`);
  return Receipt.parse(JSON.parse(content));
}

export function extractReceipt(
  b64: string,
  mediaType: ReceiptImageType,
  signal?: AbortSignal,
): Promise<Receipt> {
  return config.receipt.provider === "lmstudio"
    ? viaLmStudio(b64, mediaType, signal)
    : viaClaude(b64, mediaType, signal);
}
