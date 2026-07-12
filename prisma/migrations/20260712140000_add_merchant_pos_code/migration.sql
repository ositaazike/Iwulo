-- Add persistent merchant POS code for printable QR cards
ALTER TABLE "User" ADD COLUMN "merchantPosCode" TEXT;

CREATE UNIQUE INDEX "User_merchantPosCode_key" ON "User"("merchantPosCode");
