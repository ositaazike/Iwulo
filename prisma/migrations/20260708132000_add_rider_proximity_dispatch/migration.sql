-- CreateEnum
CREATE TYPE "RiderStatus" AS ENUM ('APPLIED', 'PROBATION', 'ACTIVE', 'SUSPENDED', 'REJECTED');

-- CreateEnum
CREATE TYPE "ShipmentJobStatus" AS ENUM ('PENDING_RIDER', 'ASSIGNED', 'NO_RIDER', 'COMPLETED');

-- AlterEnum
ALTER TYPE "ConversationState" ADD VALUE 'RIDER_AWAIT_LOCATION';

-- CreateTable
CREATE TABLE "RiderProfile" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "status" "RiderStatus" NOT NULL DEFAULT 'APPLIED',
    "isOnline" BOOLEAN NOT NULL DEFAULT false,
    "lastLat" DOUBLE PRECISION,
    "lastLng" DOUBLE PRECISION,
    "lastLocationAt" TIMESTAMP(3),
    "maxJobValueKobo" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "RiderProfile_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ShipmentJob" (
    "id" TEXT NOT NULL,
    "transactionRef" TEXT NOT NULL,
    "status" "ShipmentJobStatus" NOT NULL DEFAULT 'PENDING_RIDER',
    "pickupLat" DOUBLE PRECISION NOT NULL,
    "pickupLng" DOUBLE PRECISION NOT NULL,
    "dropoffLat" DOUBLE PRECISION,
    "dropoffLng" DOUBLE PRECISION,
    "assignedRiderId" TEXT,
    "assignedDistance" DOUBLE PRECISION,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ShipmentJob_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "RiderProfile_userId_key" ON "RiderProfile"("userId");
CREATE INDEX "RiderProfile_status_isOnline_idx" ON "RiderProfile"("status", "isOnline");
CREATE INDEX "RiderProfile_lastLocationAt_idx" ON "RiderProfile"("lastLocationAt");
CREATE UNIQUE INDEX "ShipmentJob_transactionRef_key" ON "ShipmentJob"("transactionRef");
CREATE INDEX "ShipmentJob_status_createdAt_idx" ON "ShipmentJob"("status", "createdAt");
CREATE INDEX "ShipmentJob_assignedRiderId_idx" ON "ShipmentJob"("assignedRiderId");

-- AddForeignKey
ALTER TABLE "RiderProfile" ADD CONSTRAINT "RiderProfile_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ShipmentJob" ADD CONSTRAINT "ShipmentJob_transactionRef_fkey" FOREIGN KEY ("transactionRef") REFERENCES "Transaction"("reference") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ShipmentJob" ADD CONSTRAINT "ShipmentJob_assignedRiderId_fkey" FOREIGN KEY ("assignedRiderId") REFERENCES "RiderProfile"("id") ON DELETE SET NULL ON UPDATE CASCADE;
