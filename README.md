PAY ME BACK

Ever been the one paying for the group dinner? Your friends don't pay? Put their feet on instagram!


## Stack

- `apps/web`: Next.js + TypeScript PWA (serwist), API routes for Claude vision, MongoDB
- `services/agent`: payment reminders and the payment agent; sends via `SEND_MODE`: `console` (prints), `sim` (local chat simulator), or `instagram` (DMs)
- `docker-compose.yml`: local MongoDB (collections are created on first write)

## Running Locally

```sh
cp .env.example apps/web/.env.local
npm install
npm run db:up
npm run dev
npm run dev:agent
```
