import makeWASocket, {
  DisconnectReason,
  downloadMediaMessage,
  useMultiFileAuthState,
  type WAMessage,
  type WASocket,
} from "@whiskeysockets/baileys";
import qrcode from "qrcode-terminal";
import { config } from "dotenv";
import { createServer } from "node:http";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

config({ path: resolve(dirname(fileURLToPath(import.meta.url)), "../../../apps/web/.env.local") });
const authDirectory = resolve(process.env.WHATSAPP_AUTH_DIR ?? "auth");
const analyzeApiUrl = process.env.ANALYZE_API_URL ?? "http://localhost:3000/api/analyze";
const allowedSenders = new Set(
  (process.env.WHATSAPP_ALLOWED_SENDERS ?? "")
    .split(",")
    .map((number) => number.replace(/\D/g, ""))
    .filter(Boolean),
);
const processedMessages = new Set<string>();
/** Local-only endpoint other services (the payment agent) use to send messages. */
const sendPort = Number(process.env.WHATSAPP_SEND_PORT ?? 3100);
/** Prefixed to 10-digit numbers typed without a country code. */
const defaultCountryCode = (process.env.WHATSAPP_DEFAULT_COUNTRY_CODE ?? "1").replace(/\D/g, "");
/** The live connection; replaced on every reconnect. */
let current: WASocket | null = null;

const supportedImageTypes: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

interface ReceiptAnalysis {
  merchant: string | null;
  items: Array<{ name: string; quantity: number; price: number }>;
  subtotal: number | null;
  tax: number | null;
  tip: number | null;
  total: number | null;
}

function phoneNumberFromJid(jid: string | undefined) {
  return jid?.split("@", 1)[0].split(":", 1)[0].replace(/\D/g, "") ?? "";
}

function getImageMessage(message: WAMessage) {
  let content = message.message;
  while (content) {
    const wrapped =
      content.ephemeralMessage?.message ??
      content.viewOnceMessage?.message ??
      content.viewOnceMessageV2?.message;
    if (!wrapped) break;
    content = wrapped;
  }
  return content?.imageMessage;
}

function isReceiptAnalysis(value: unknown): value is ReceiptAnalysis {
  if (
    typeof value !== "object" ||
    value === null ||
    !("merchant" in value) ||
    !("items" in value) ||
    !("subtotal" in value) ||
    !("tax" in value) ||
    !("tip" in value) ||
    !("total" in value) ||
    (value.merchant !== null && typeof value.merchant !== "string") ||
    !Array.isArray(value.items)
  ) {
    return false;
  }

  const validItems = value.items.every(
    (item) =>
      typeof item === "object" &&
      item !== null &&
      "name" in item &&
      "quantity" in item &&
      "price" in item &&
      typeof item.name === "string" &&
      typeof item.quantity === "number" &&
      Number.isFinite(item.quantity) &&
      typeof item.price === "number" &&
      Number.isFinite(item.price),
  );
  const validTotals = (["subtotal", "tax", "tip", "total"] as const).every((key) => {
    const amount = value[key];
    return amount === null || (typeof amount === "number" && Number.isFinite(amount));
  });

  return validItems && validTotals;
}

function formatReceiptReply(value: unknown) {
  if (
    typeof value !== "object" ||
    value === null ||
    !("receipt" in value) ||
    !isReceiptAnalysis(value.receipt)
  ) {
    throw new Error("Analysis API returned an invalid receipt response");
  }

  const receipt = value.receipt;
  const lines = [receipt.merchant ? `Recibo de ${receipt.merchant}` : "Recibo analizado", ""];
  if (receipt.items.length === 0) lines.push("No se identificaron artículos.");
  for (const item of receipt.items) {
    lines.push(`• ${item.quantity} × ${item.name}: ${item.price.toFixed(2)}`);
  }
  if (receipt.subtotal !== null) lines.push(`Subtotal: ${receipt.subtotal.toFixed(2)}`);
  if (receipt.tax !== null) lines.push(`Impuestos: ${receipt.tax.toFixed(2)}`);
  if (receipt.tip !== null) lines.push(`Propina: ${receipt.tip.toFixed(2)}`);
  if (receipt.total !== null) lines.push(`Total: ${receipt.total.toFixed(2)}`);
  return lines.join("\n");
}

async function analyzeImage(socket: WASocket, message: WAMessage) {
  const chatId = message.key.remoteJid;
  if (!chatId || message.key.fromMe || chatId.endsWith("@g.us") || chatId === "status@broadcast") return;
  const senderNumbers = [chatId, message.key.remoteJidAlt].map(phoneNumberFromJid);
  if (!senderNumbers.some((number) => allowedSenders.has(number))) {
    console.warn("Ignoring WhatsApp message: sender is not in WHATSAPP_ALLOWED_SENDERS.");
    return;
  }

  const messageId = message.key.id;
  if (messageId && processedMessages.has(messageId)) return;
  if (messageId) {
    processedMessages.add(messageId);
    if (processedMessages.size > 1000) {
      const oldestMessageId = processedMessages.values().next().value;
      if (oldestMessageId) processedMessages.delete(oldestMessageId);
    }
  }

  const image = getImageMessage(message);
  if (!image) {
    if (message.message) {
      await socket.sendMessage(chatId, { text: "Envíame una foto del recibo para analizarla." });
    }
    return;
  }

  const mimeType = image.mimetype ?? "image/jpeg";
  const extension = supportedImageTypes[mimeType];
  if (!extension) {
    await socket.sendMessage(chatId, { text: "Por ahora puedo analizar imágenes JPG, PNG o WebP." });
    return;
  }

  try {
    const bytes = await downloadMediaMessage(message, "buffer", {});
    const form = new FormData();
    form.append("image", new Blob([new Uint8Array(bytes)], { type: mimeType }), `receipt.${extension}`);

    const response = await fetch(analyzeApiUrl, { method: "POST", body: form });
    if (!response.ok) {
      const details = await response.text();
      throw new Error(`Analysis API returned ${response.status}: ${details}`);
    }

    await socket.sendMessage(chatId, { text: formatReceiptReply(await response.json()) });
  } catch (error) {
    console.error("Could not process incoming receipt image:", error);
    await socket.sendMessage(chatId, {
      text: "No pude analizar la imagen. Inténtalo de nuevo en un momento.",
    });
  }
}

async function connectWhatsApp(): Promise<void> {
  const { state, saveCreds } = await useMultiFileAuthState(authDirectory);
  const socket = makeWASocket({ auth: state });

  socket.ev.on("creds.update", saveCreds);
  socket.ev.on("connection.update", ({ connection, lastDisconnect, qr }) => {
    if (qr) {
      console.log("Escanea este código QR desde WhatsApp > Dispositivos vinculados:");
      qrcode.generate(qr, { small: true });
    }

    if (connection === "close" && current === socket) current = null;
    if (connection === "open") {
      current = socket;
      console.log(`WhatsApp conectado; ${allowedSenders.size} remitente(s) en la lista permitida.`);
    } else if (connection === "close") {
      const statusCode = (
        lastDisconnect?.error as { output?: { statusCode?: number } } | undefined
      )?.output?.statusCode;
      if (statusCode === DisconnectReason.loggedOut) {
        console.error("Sesión cerrada. Borra la carpeta de autenticación y vuelve a escanear el QR.");
        return;
      }

      console.warn("Conexión cerrada; intentando reconectar.");
      void connectWhatsApp().catch((error: unknown) => {
        console.error("Could not reconnect to WhatsApp:", error);
        process.exitCode = 1;
      });
    }
  });

  socket.ev.on("messages.upsert", ({ messages, type }) => {
    if (type !== "notify") return;
    console.log(`Recibido(s) ${messages.length} mensaje(s) de WhatsApp.`);
    for (const message of messages) {
      void analyzeImage(socket, message).catch((error: unknown) => {
        console.error("Could not handle WhatsApp message:", error);
      });
    }
  });
}

/** Turn a typed phone number into a WhatsApp chat id, checking the number is on WhatsApp. */
async function chatIdFor(socket: WASocket, phone: string) {
  let digits = phone.replace(/\D/g, "");
  if (digits.length === 10) digits = defaultCountryCode + digits;
  const [result] = (await socket.onWhatsApp(digits)) ?? [];
  if (!result?.exists) throw Object.assign(new Error(`${digits} is not on WhatsApp`), { status: 422 });
  return result.jid;
}

// POST /send {"to": "+1 555 123 4567", "text": "..."} -> {"id": "..."}. Bound to 127.0.0.1 only.
createServer(async (req, res) => {
  const reply = (status: number, body: unknown) => {
    res.writeHead(status, { "Content-Type": "application/json" }).end(JSON.stringify(body));
  };
  if (req.method !== "POST" || req.url !== "/send") return reply(404, { error: "not found" });
  try {
    let raw = "";
    for await (const chunk of req) {
      raw += chunk;
      if (raw.length > 20_000) return reply(413, { error: "too large" });
    }
    const { to, text } = JSON.parse(raw || "{}") as { to?: unknown; text?: unknown };
    if (typeof to !== "string" || typeof text !== "string" || !text.trim()) return reply(400, { error: "to and text required" });
    const socket = current;
    if (!socket) return reply(503, { error: "WhatsApp is not connected" });
    const sent = await socket.sendMessage(await chatIdFor(socket, to), { text });
    reply(200, { id: sent?.key.id ?? null });
  } catch (error) {
    const status = (error as { status?: number }).status ?? 500;
    reply(status, { error: (error as Error).message });
  }
}).listen(sendPort, "127.0.0.1", () => console.log(`Envío local en http://127.0.0.1:${sendPort}/send`));

connectWhatsApp().catch((error: unknown) => {
  console.error("Could not start WhatsApp service:", error);
  process.exitCode = 1;
});
