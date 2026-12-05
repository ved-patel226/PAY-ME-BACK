import { ObjectId } from "mongodb";
import { closeDb, collections, type BillDoc } from "./db.ts";
import { splitBill } from "./split.ts";

/**
 * Demo data: a dinner for four, created 25h ago so the first reminder is due immediately.
 * Replace the numbers with real ones to test texting yourself (SEND_MODE=whatsapp).
 */
const OWNER = "Ved";
const PEOPLE = [
  { name: "Sam", phone: "+15550000001" },
  { name: "Alex", phone: "+15550000002" },
  { name: "Jo", phone: "+15550000003" },
];

const { bills, debts } = await collections();

const bill: BillDoc = {
  _id: new ObjectId(),
  ownerName: OWNER,
  merchant: "Luigi's",
  date: new Date(Date.now() - 25 * 3_600_000),
  receiptKey: null,
  items: [
    { name: "Margherita pizza", priceCents: 1800, assignedTo: ["Sam", "Alex"] },
    { name: "Carbonara", priceCents: 1650, assignedTo: ["Sam"] },
    { name: "Lasagna", priceCents: 1700, assignedTo: ["Alex"] },
    { name: "Nachos", priceCents: 1200, assignedTo: ["Sam", "Alex", "Jo", OWNER] },
    { name: "Tiramisu", priceCents: 900, assignedTo: ["Jo"] },
    { name: "Burger", priceCents: 1500, assignedTo: [OWNER] },
  ],
  taxCents: 640,
  tipCents: 1400,
  people: [OWNER, ...PEOPLE.map((p) => p.name)],
  createdAt: new Date(Date.now() - 25 * 3_600_000),
};
await bills.insertOne(bill);

for (const share of splitBill(bill)) {
  const person = PEOPLE.find((p) => p.name === share.person);
  if (!person) continue; // the owner doesn't owe themselves
  await debts.insertOne({
    _id: new ObjectId(),
    billId: bill._id,
    personName: person.name,
    phone: person.phone,
    amountCents: share.totalCents,
    status: "unpaid",
    reminderCount: 0,
    lastRemindedAt: null,
    createdAt: bill.createdAt,
  });
  console.log(`${person.name}: $${(share.totalCents / 100).toFixed(2)}`);
}
await closeDb();
