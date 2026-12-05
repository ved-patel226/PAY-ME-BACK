CREATE TABLE IF NOT EXISTS uploads (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  s3_key      text NOT NULL,
  analysis    jsonb,
  created_at  timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS sms_messages (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  to_number   text NOT NULL,
  body        text NOT NULL,
  twilio_sid  text,
  status      text,
  created_at  timestamptz NOT NULL DEFAULT now()
);
