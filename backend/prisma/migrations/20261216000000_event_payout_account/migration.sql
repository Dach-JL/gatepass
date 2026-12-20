-- Add manual payout account details on events for MVP bank/wallet transfers
ALTER TABLE "events"
  ADD COLUMN "payment_channel" TEXT,
  ADD COLUMN "payment_account_name" TEXT,
  ADD COLUMN "payment_account_number" TEXT;
