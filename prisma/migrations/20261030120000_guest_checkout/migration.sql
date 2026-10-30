-- Guest checkout (ADR-036): anonymous users (Better Auth anonymous plugin) and the contact e-mail
-- a guest leaves at checkout.
ALTER TABLE "user" ADD COLUMN "is_anonymous" BOOLEAN NOT NULL DEFAULT false;

ALTER TABLE "customer_order" ADD COLUMN "contact_email" TEXT;
ALTER TABLE "customer_order" ADD CONSTRAINT "customer_order_contact_email_len"
  CHECK ("contact_email" IS NULL OR char_length("contact_email") BETWEEN 3 AND 254);
