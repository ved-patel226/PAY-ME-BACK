import { z } from "zod";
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



type ChatEndpoint = { name: string; url: string; model: string; timeoutMs: number; apiKey?: string; extra?: Record<string, unknown> };

/** One vision call against any OpenAI-compatible /chat/completions endpoint (LM Studio, OpenRouter). */
async function viaChatCompletions(ep: ChatEndpoint, b64: string, mediaType: ReceiptImageType, signal?: AbortSignal): Promise<Receipt> {
  const timeout = AbortSignal.timeout(ep.timeoutMs);
  const res = await fetch(`${ep.url}/chat/completions`, {
    signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(ep.apiKey ? { Authorization: `Bearer ${ep.apiKey}` } : {}),
    },
    body: JSON.stringify({
      model: ep.model,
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
      ...ep.extra,
    }),
  });
  if (!res.ok) throw new Error(`${ep.name} ${res.status}: ${await res.text()}`);
  const data = await res.json();
  const m = data?.choices?.[0]?.message;
  // Reasoning models can emit structured output into reasoning_content and leave content empty.
  const raw: string | undefined = m?.content?.trim() || m?.reasoning_content?.trim();
  if (!raw) throw new Error(`${ep.name} returned no content: ${JSON.stringify(data).slice(0, 300)}`);
  // Some hosted models wrap JSON in a ```json fence despite response_format.
  const content = raw.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
  return Receipt.parse(JSON.parse(content));
}

export function extractReceipt(
  b64: string,
  mediaType: ReceiptImageType,
  signal?: AbortSignal,
): Promise<Receipt> {
  if (config.receipt.provider === "openrouter") {
    return viaChatCompletions(
      {
        name: "OpenRouter",
        ...config.openrouter,
        // only route to providers that honour response_format and accept images
        extra: { provider: { require_parameters: true } },
      },
      b64,
      mediaType,
      signal,
    );
  }
  return viaChatCompletions({ name: "LM Studio", ...config.lmstudio }, b64, mediaType, signal);
}
