import type { FastifyInstance } from "fastify";
import { TransactionStatus, TransactionType } from "@prisma/client";
import { prisma } from "../db/client.js";
import { generateCheckoutQrPng } from "../services/paystack.js";
import type { CollectionMetadata } from "../services/collection.js";

export async function registerCollectionQrRoutes(app: FastifyInstance): Promise<void> {
  app.get<{ Params: { reference: string } }>(
    "/pay/qr/:reference",
    async (request, reply) => {
      const { reference } = request.params;

      const tx = await prisma.transaction.findUnique({ where: { reference } });
      if (!tx || tx.type !== TransactionType.COLLECTION) {
        return reply.status(404).send("Not found");
      }

      const meta = tx.metadata as unknown as CollectionMetadata;

      if (meta.paymentChannel === "visa_qr" && meta.qrImageUrl) {
        return reply.redirect(meta.qrImageUrl);
      }

      if (!meta.checkoutUrl) {
        return reply.status(404).send("QR not available");
      }

      if (tx.status !== TransactionStatus.AWAITING_PAYMENT) {
        return reply.status(410).send("Invoice no longer active");
      }

      const png = await generateCheckoutQrPng(meta.checkoutUrl);
      return reply
        .header("Content-Type", "image/png")
        .header("Cache-Control", "public, max-age=300")
        .send(png);
    }
  );
}
