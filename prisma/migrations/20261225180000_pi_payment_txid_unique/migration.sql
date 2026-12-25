-- One blockchain transaction can pay for only one purchase. Existing rows: no duplicates (checked 2026-12-25).
CREATE UNIQUE INDEX "PiPayment_txid_key" ON "PiPayment"("txid");
