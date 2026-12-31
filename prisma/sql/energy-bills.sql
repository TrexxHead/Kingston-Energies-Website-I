-- JPS bills customers choose to keep, and the de-identified figures the
-- system learns from. Adds three new tables and changes nothing that exists.
-- Safe to run more than once.
BEGIN;

CREATE TABLE IF NOT EXISTS "EnergyBill" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "periodStart" TEXT NOT NULL,
    "periodEnd" TEXT NOT NULL,
    "kwh" DOUBLE PRECISION NOT NULL,
    "readingType" TEXT NOT NULL,
    "currentCharges" DOUBLE PRECISION NOT NULL,
    "fixedCharges" DOUBLE PRECISION,
    "arrears" DOUBLE PRECISION,
    "credits" DOUBLE PRECISION,
    "fuelRatePerKwh" DOUBLE PRECISION,
    "source" TEXT NOT NULL DEFAULT 'bill',
    "filePath" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "EnergyBill_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "EnergyBill_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
ALTER TABLE "EnergyBill" ADD COLUMN IF NOT EXISTS "source" TEXT NOT NULL DEFAULT 'bill';
CREATE UNIQUE INDEX IF NOT EXISTS "EnergyBill_userId_periodStart_periodEnd_key" ON "EnergyBill"("userId", "periodStart", "periodEnd");

CREATE TABLE IF NOT EXISTS "BillObservation" (
    "id" TEXT NOT NULL,
    "fingerprint" TEXT NOT NULL,
    "household" TEXT NOT NULL,
    "month" TEXT NOT NULL,
    "kwhPerDay" DOUBLE PRECISION NOT NULL,
    "pricePerKwh" DOUBLE PRECISION NOT NULL,
    "fuelRatePerKwh" DOUBLE PRECISION,
    "readingType" TEXT NOT NULL,
    "parish" TEXT,
    "people" TEXT,
    CONSTRAINT "BillObservation_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "BillObservation_fingerprint_key" ON "BillObservation"("fingerprint");
CREATE INDEX IF NOT EXISTS "BillObservation_month_idx" ON "BillObservation"("month");

CREATE TABLE IF NOT EXISTS "BillReadStat" (
    "id" TEXT NOT NULL,
    "field" TEXT NOT NULL,
    "confidence" TEXT NOT NULL,
    "outcome" TEXT NOT NULL,
    "count" INTEGER NOT NULL DEFAULT 0,
    CONSTRAINT "BillReadStat_pkey" PRIMARY KEY ("id")
);

-- Closed to Supabase's public API; the site's own connection is unaffected.
ALTER TABLE public."EnergyBill" ENABLE ROW LEVEL SECURITY;
ALTER TABLE public."BillObservation" ENABLE ROW LEVEL SECURITY;
ALTER TABLE public."BillReadStat" ENABLE ROW LEVEL SECURITY;

COMMIT;
