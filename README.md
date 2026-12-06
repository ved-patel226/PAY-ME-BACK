# PAY ME BACK

Ever been the one paying for the group dinner? Your friends don't pay? Put their feet on instagram! 

You snap a pic of the receipt and it figures out who owes what. Then, you send your friends a link. To join they have to hook up their insta and upload a pic of their feet. Then our bot slides into their DMs with how much they owe and a link to the receipt so they can't argue. It keeps messaging them, and every message gets a little more passive aggressive. If they pay, nothing happens. If they don't... well, everyone sees their feet.

## How the agent works

Once everyone's joined, you hit Start and the agent takes over. Each receipt gets its own agent.

It DMs everyone who hasn't paid right away, then keeps nudging them on a timer. Every message is written by an LLM. Each nudge has the exact amount they owe and a countdown to when their pic goes up. If the model is down or writes something weird (wrong amount, too long), it falls back to a plain message like "yo u owe $23 for dinner, pay up fr 😭".

Friends can also DM back, and the agent actually replies. It can:

- pull up the receipt if they ask "wait what did I even order"
- pause the reminders if they say they already paid, until you confirm it
- post their feet early if they keep dodging (3+ excuses and still no money)

When the timer runs out, it posts the feet of anyone who still hasn't paid to the app's Instagram, tags them, and sends one last "times up 📸" DM. Pay up and you're off the hook.

The timing is set in .env with HEARTBEAT_SECONDS and HEARTBEAT_INTERVALS. It defaults to a nudge every 10 seconds, 5 times, which is good for demos. For real friends, turn it up to hours.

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
