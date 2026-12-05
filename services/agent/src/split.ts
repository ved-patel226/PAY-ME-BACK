import type { BillDoc } from "./db.ts";

/** Split `cents` across `n` shares so they sum exactly (remainder goes to the first shares). */
export function splitCents(cents: number, n: number): number[] {
  const base = Math.floor(cents / n);
  const extra = cents - base * n;
  return Array.from({ length: n }, (_, i) => base + (i < extra ? 1 : 0));
}

export interface Share {
  person: string;
  itemsCents: number;
  taxTipCents: number;
  totalCents: number;
  /** The person's own items, for "you had the pasta and half the nachos". */
  items: { name: string; cents: number; sharedWith: number }[];
}

/**
 * Deterministic bill split. Shared items divide evenly between whoever is tagged;
 * tax and tip divide evenly between everyone on the bill. The LLM never does money math.
 */
export function splitBill(bill: Pick<BillDoc, "items" | "people" | "taxCents" | "tipCents">): Share[] {
  const shares = new Map<string, Share>(
    bill.people.map((p) => [p, { person: p, itemsCents: 0, taxTipCents: 0, totalCents: 0, items: [] }]),
  );

  for (const item of bill.items) {
    const who = item.assignedTo.filter((p) => shares.has(p));
    if (who.length === 0) continue; // untagged items are the owner's problem, not nagged for
    splitCents(item.priceCents, who.length).forEach((c, i) => {
      const s = shares.get(who[i])!;
      s.itemsCents += c;
      s.items.push({ name: item.name, cents: c, sharedWith: who.length });
    });
  }

  const taxTip = splitCents(bill.taxCents + bill.tipCents, bill.people.length);
  bill.people.forEach((p, i) => (shares.get(p)!.taxTipCents = taxTip[i]));

  for (const s of shares.values()) s.totalCents = s.itemsCents + s.taxTipCents;
  return [...shares.values()];
}

export const usd = (cents: number) => `$${(cents / 100).toFixed(2)}`;
