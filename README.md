PAY ME BACK

## Stack

- `apps/web` — Next.js + TypeScript PWA (serwist), API routes for Claude vision, MongoDB
- `services/browser` — local Hono + Playwright service (binds to 127.0.0.1)
- `services/whatsapp` — Baileys listener for receipt photos (forwards them to the receipt analysis API), plus a local `POST /send` the agent uses to message people
- `services/agent` — payment reminders and the payment agent; sends over WhatsApp
- `docker-compose.yml` — local MongoDB (collections are created on first write)

## Getting started

```sh
cp .env.example apps/web/.env.local
npm install
npm run db:up && npm run db:migrate
npm run dev
npm run dev:browser
npm run dev:whatsapp
```

Notes: add PWA icons at `apps/web/public/icons/icon-{192,512}.png`. The service worker is disabled in dev; test it with `npm run build && npm run start --workspace apps/web`.

The WhatsApp service uses the unofficial Baileys library and requires Node.js 20+. On first run, scan the QR code from WhatsApp > Linked devices. Session credentials are saved under `services/whatsapp/auth/` and are git-ignored; keep them private. Set `WHATSAPP_ALLOWED_SENDERS` in `apps/web/.env.local` to a comma-separated allowlist of tester phone numbers in international format without `+`; an empty list means no chats are handled. Incoming JPG, PNG, and WebP images from allowed private chats are sent to `/api/analPAY ME BACK

## Stack

- `apps/web` — Next.js + TypeScript PWA (serwist), API routes for Claude vision, MongoDB
- `services/browser` — local Hono + Playwright service (binds to 127.0.0.1)
- `services/whatsapp` — Baileys listener for receipt photos (forwards them to the receipt analysis API), plus a local `POST /send` the agent uses to message people
- `services/agent` — payment reminders and the payment agent; sends over WhatsApp
- `docker-compose.yml` — local MongoDB (collections are created on first write)

## Getting started

```sh
cp .env.example apps/web/.env.local
npm install
npm run db:up && npm run db:migrate
npm run dev
npm run dev:browser
npm run dev:whatsapp
```

Notes: add PWA icons at `apps/web/public/icons/icon-{192,512}.png`. The service worker is disabled in dev; test it with `npm run build && npm run start --workspace apps/web`.

The WhatsApp service uses the unofficial Baileys library and requires Node.js 20+. On first run, scan the QR code from WhatsApp > Linked devices. Session credentials are saved under `services/whatsapp/auth/` and are git-ignored; keep them private. Set `WHATSAPP_ALLOWED_SENDERS` in `apps/web/.env.local` to a comma-separated allowlist of tester phone numbers in international format without `+`; an empty list means no chats are handled. Incoming JPG, PNG, and WebP images from allowed private chats are sent to `/api/analyze`, and the extracted receipt summary is replied to in the same chat. The listener ignores group chats. Baileys is not affiliated with or supported by WhatsApp/Meta, and this integration may stop working or put the linked account at risk; use a dedicated account for a hackathon demo.

To use LM Studio running on another computer, set `RECEIPT_PROVIDER=lmstudio` and point `LMSTUDIO_URL` in `apps/web/.env.local` to that computer's reachable LAN address, for example `http://192.168.1.20:1234/v1`. `localhost` refers to the computer running the web app. Keep the model server on a trusted network and do not expose it directly to the public internet.
yze`, and the extracted receipt summary is replied to in the same chat. The listener ignores group chats. Baileys is not affiliated with or supported by WhatsApp/Meta, and this integration may stop working or put the linked account at risk; use a dedicated account for a hackathon demo.

To use LM Studio running on another computer, set `RECEIPT_PROVIDER=lmstudio` and point `LMSTUDIO_URL` in `apps/web/.env.local` to that computer's reachable LAN address, for example `http://192.168.1.20:1234/v1`. `localhost` refers to the computer running the web app. Keep the model server on a trusted network and do not expose it directly to the public internet.
