-- CreateEnum
CREATE TYPE "SupermarketOrderStatus" AS ENUM ('PENDING_PAYMENT', 'PAID', 'PICKED_UP');

-- AlterEnum
ALTER TYPE "ConversationState" ADD VALUE 'SUPERMARKET_MENU';
ALTER TYPE "ConversationState" ADD VALUE 'SUPERMARKET_BROWSE';
ALTER TYPE "ConversationState" ADD VALUE 'SUPERMARKET_SEARCH';
ALTER TYPE "ConversationState" ADD VALUE 'SUPERMARKET_VIEW_CART';

-- AlterEnum
ALTER TYPE "TransactionType" ADD VALUE 'SUPERMARKET';

-- CreateTable
CREATE TABLE "SupermarketProduct" (
    "id" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "floor" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "unit" TEXT NOT NULL,
    "priceKobo" INTEGER NOT NULL,
    "stock" INTEGER NOT NULL DEFAULT 0,
    "image" TEXT NOT NULL DEFAULT '',
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SupermarketProduct_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SupermarketCartItem" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "productId" TEXT NOT NULL,
    "quantity" INTEGER NOT NULL DEFAULT 1,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SupermarketCartItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SupermarketOrder" (
    "id" TEXT NOT NULL,
    "pickupCode" TEXT NOT NULL,
    "status" "SupermarketOrderStatus" NOT NULL DEFAULT 'PENDING_PAYMENT',
    "transactionId" TEXT NOT NULL,
    "items" JSONB NOT NULL DEFAULT '[]',
    "pickedUpAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SupermarketOrder_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "SupermarketProduct_category_idx" ON "SupermarketProduct"("category");
CREATE INDEX "SupermarketProduct_active_idx" ON "SupermarketProduct"("active");
CREATE INDEX "SupermarketCartItem_userId_idx" ON "SupermarketCartItem"("userId");
CREATE UNIQUE INDEX "SupermarketCartItem_userId_productId_key" ON "SupermarketCartItem"("userId", "productId");
CREATE UNIQUE INDEX "SupermarketOrder_pickupCode_key" ON "SupermarketOrder"("pickupCode");
CREATE UNIQUE INDEX "SupermarketOrder_transactionId_key" ON "SupermarketOrder"("transactionId");
CREATE INDEX "SupermarketOrder_status_idx" ON "SupermarketOrder"("status");

-- AddForeignKey
ALTER TABLE "SupermarketCartItem" ADD CONSTRAINT "SupermarketCartItem_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "SupermarketCartItem" ADD CONSTRAINT "SupermarketCartItem_productId_fkey" FOREIGN KEY ("productId") REFERENCES "SupermarketProduct"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "SupermarketOrder" ADD CONSTRAINT "SupermarketOrder_transactionId_fkey" FOREIGN KEY ("transactionId") REFERENCES "Transaction"("id") ON DELETE CASCADE ON UPDATE CASCADE;
