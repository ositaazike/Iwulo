import type { FastifyInstance } from "fastify";
import { isSupermarketEnabled } from "../config/env.js";
import { listCategories, searchProducts } from "../services/supermarket-inventory.js";
import { prisma } from "../db/client.js";
import { formatNaira } from "../utils/helpers.js";

export async function registerSupermarketApiRoutes(app: FastifyInstance): Promise<void> {
  app.get<{ Querystring: { q?: string; category?: string } }>(
    "/api/supermarket/products",
    async (request, reply) => {
      if (!isSupermarketEnabled()) {
        return reply.status(404).send({ error: "not_enabled" });
      }
      const { q, category } = request.query;
      const products = await searchProducts(q, category);
      return reply.send({
        products: products.map((p) => ({
          id: p.id,
          category: p.category,
          floor: p.floor,
          name: p.name,
          unit: p.unit,
          priceKobo: p.priceKobo,
          price: formatNaira(p.priceKobo),
          stock: p.stock,
          image: p.image,
        })),
      });
    }
  );

  app.get("/api/supermarket/categories", async (_request, reply) => {
    if (!isSupermarketEnabled()) {
      return reply.status(404).send({ error: "not_enabled" });
    }
    const categories = await listCategories();
    return reply.send({ categories });
  });

  app.get<{ Params: { code: string } }>(
    "/api/supermarket/orders/:code",
    async (request, reply) => {
      if (!isSupermarketEnabled()) {
        return reply.status(404).send({ error: "not_enabled" });
      }
      const order = await prisma.supermarketOrder.findUnique({
        where: { pickupCode: request.params.code.toUpperCase() },
        include: { transaction: true },
      });
      if (!order) {
        return reply.status(404).send({ error: "not_found" });
      }
      return reply.send({
        pickupCode: order.pickupCode,
        status: order.status,
        amountKobo: order.transaction.amountKobo,
        amount: formatNaira(order.transaction.amountKobo),
        items: order.items,
        pickedUpAt: order.pickedUpAt,
      });
    }
  );
}
