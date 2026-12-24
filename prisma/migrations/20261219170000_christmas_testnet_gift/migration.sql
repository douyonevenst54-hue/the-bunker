ALTER TABLE "PiPayout" ADD COLUMN "campaign" TEXT, ADD COLUMN "giftRecipientHash" TEXT, ADD COLUMN "giftClaimLocked" BOOLEAN NOT NULL DEFAULT false;
CREATE UNIQUE INDEX "PiPayout_giftRecipientHash_key" ON "PiPayout"("giftRecipientHash");
