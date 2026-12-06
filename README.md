PAY ME BACK

Ever been the one paying for the group dinner? Your friends don't pay? Put their feet on instagram!



## Design

[View the Figma design](https://www.figma.com/design/M7EAbWXTqtStiKuYnIAlfi/Pay-Me-back?m=auto&t=B1sCrhm6aLc6kvOB-1)

## The flow:

1. Take a picture of the reciept
2. Get the onboarding link to send your friends
3. Your friends complete onboarding (their instagram account, and uploading the feet picture)
4. Begin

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
