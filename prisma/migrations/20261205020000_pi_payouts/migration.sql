-- App-to-user Pi payouts (Testnet Room 1 reward)
CREATE TABLE "PiPayout" (
    "id" TEXT NOT NULL,
    "playerId" TEXT NOT NULL,
    "piUid" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "amount" DOUBLE PRECISION NOT NULL,
    "paymentId" TEXT,
    "status" TEXT NOT NULL DEFAULT 'pending',
    "txid" TEXT,
    "error" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "PiPayout_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "PiPayout_paymentId_key" ON "PiPayout"("paymentId");
CREATE UNIQUE INDEX "PiPayout_piUid_kind_key" ON "PiPayout"("piUid", "kind");
