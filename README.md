PAY ME BACK

## Stack

- `apps/web` — Next.js + TypeScript PWA (serwist), API routes for Claude vision, Twilio SMS, MongoDB, S3/R2
- `services/browser` — local Hono + Playwright service (binds to 127.0.0.1)
- `docker-compose.yml` — local MongoDB (collections `uploads`, `sms_messages` are created on first write)

## Getting started

```sh
cp .env.example apps/web/.env.local   # fill in keys
npm install
npm run db:up && npm run db:migrate
npm run dev            # web on :3000
npm run dev:browser    # playwright service on :4001
```

Notes: add PWA icons at `apps/web/public/icons/icon-{192,512}.png`. The service worker is disabled in dev; test it with `npm run build && npm run start --workspace apps/web`. Twilio US SMS requires A2P 10DLC registration.
