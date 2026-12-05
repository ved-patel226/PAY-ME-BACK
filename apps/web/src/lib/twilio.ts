import twilio from "twilio";

const client = twilio(process.env.TWILIO_ACCOUNT_SID, process.env.TWILIO_AUTH_TOKEN);

export function sendSms(to: string, body: string) {
  return client.messages.create({ to, body, from: process.env.TWILIO_FROM_NUMBER });
}
