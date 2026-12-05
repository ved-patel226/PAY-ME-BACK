PAY ME BACK



## Stack

- `apps/web`: Next.js + TypeScript PWA (serwist), API routes for Claude vision, MongoDB
- `services/whatsapp`: Baileys listener for receipt photos (forwards them to the receipt analysis API), plus a local `POST /send` the agent uses to message people
- `services/agent`: payment reminders and the payment agent; sends over WhatsApp
- `docker-compose.yml`: local MongoDB (collections are created on first write)

## Running Locally

```sh
cp .env.example apps/web/.env.local
npm install
npm run db:up
npm run dev
npm run dev:agent
```

To use LM Studio running on another computer, set `RECEIPT_PROVIDER=lmstudio` and point `LMSTUDIO_URL` in `apps/web/.env.local` to that computer's reachable LAN address, for example `http://192.168.1.20:1234/v1`.

Alternativally, use openrouter
