import { readFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import type { FastifyInstance } from "fastify";
import { SupermarketOrderStatus, TransactionStatus } from "@prisma/client";
import { getStaffPickupPin, isSupermarketEnabled } from "../config/env.js";
import { prisma } from "../db/client.js";
import {
  finalizePaidSupermarketOrder,
  generatePickupQrPng,
  markOrderPickedUp,
  pickupPageUrl,
} from "../services/supermarket.js";
import { formatNaira } from "../utils/helpers.js";

const templateDir = join(dirname(fileURLToPath(import.meta.url)), "templates");

async function loadPickupTemplate(): Promise<string> {
  return readFile(join(templateDir, "supermarket-pickup.html"), "utf8");
}

function renderPickupPage(
  template: string,
  data: {
    code: string;
    status: string;
    total: string;
    itemsHtml: string;
    pickupUrl: string;
  }
): string {
  return template
    .replaceAll("{{CODE}}", data.code)
    .replaceAll("{{STATUS}}", data.status)
    .replaceAll("{{TOTAL}}", data.total)
    .replaceAll("{{ITEMS}}", data.itemsHtml)
    .replaceAll("{{PICKUP_URL}}", data.pickupUrl);
}

export async function registerSupermarketPickupRoutes(app: FastifyInstance): Promise<void> {
  app.get<{ Params: { code: string } }>("/pickup/:code", async (request, reply) => {
    if (!isSupermarketEnabled()) {
      return reply.status(404).send("Not found");
    }

    const code = request.params.code.toUpperCase();
    const order = await prisma.supermarketOrder.findUnique({
      where: { pickupCode: code },
      include: { transaction: true },
    });
    if (!order) {
      return reply.status(404).send("Order not found");
    }

    const items = order.items as Array<{ name: string; quantity: number; priceKobo: number }>;
    const itemsHtml = items
      .map(
        (i) =>
          `<li>${i.name} × ${i.quantity} — ${formatNaira(i.priceKobo * i.quantity)}</li>`
      )
      .join("");

    const template = await loadPickupTemplate();
    const html = renderPickupPage(template, {
      code,
      status: order.status,
      total: formatNaira(order.transaction.amountKobo),
      itemsHtml,
      pickupUrl: pickupPageUrl(code),
    });

    return reply.type("text/html; charset=utf-8").send(html);
  });

  app.get<{ Params: { code: string } }>("/pickup/:code/qr.png", async (request, reply) => {
    if (!isSupermarketEnabled()) {
      return reply.status(404).send("Not found");
    }
    const code = request.params.code.toUpperCase();
    const order = await prisma.supermarketOrder.findUnique({ where: { pickupCode: code } });
    if (!order || order.status === SupermarketOrderStatus.PENDING_PAYMENT) {
      return reply.status(404).send("QR not available");
    }
    const png = await generatePickupQrPng(code);
    return reply
      .header("Content-Type", "image/png")
      .header("Cache-Control", "public, max-age=300")
      .send(png);
  });

  app.post<{ Params: { code: string }; Body: { pin?: string } }>(
    "/pickup/:code/scan",
    async (request, reply) => {
      if (!isSupermarketEnabled()) {
        return reply.status(404).send({ error: "not_enabled" });
      }
      const pin = request.body?.pin ?? "";
      if (pin !== getStaffPickupPin()) {
        return reply.status(401).send({ error: "invalid_pin" });
      }
      const code = request.params.code.toUpperCase();
      const result = await markOrderPickedUp(code, "");
      if (!result.ok) {
        return reply.status(400).send({ error: result.error });
      }
      return reply.send({ ok: true, pickupCode: code, status: "PICKED_UP" });
    }
  );

  app.get<{ Params: { reference: string } }>(
    "/pay/demo/:reference",
    async (request, reply) => {
      const { reference } = request.params;
      const tx = await prisma.transaction.findUnique({
        where: { reference },
        include: { user: true },
      });
      if (!tx || tx.status !== TransactionStatus.AWAITING_PAYMENT) {
        return reply.status(404).type("text/html").send("<h1>Demo payment unavailable</h1>");
      }

      const html = `<!DOCTYPE html>
<html lang="en"><head><meta charset="UTF-8"/><meta name="viewport" content="width=device-width,initial-scale=1"/>
<title>Demo payment</title>
<style>body{font-family:system-ui,sans-serif;max-width:420px;margin:3rem auto;padding:1rem;text-align:center}
button{font-size:1rem;padding:.75rem 1.5rem;background:#7c3aed;color:#fff;border:none;border-radius:8px;cursor:pointer}</style>
</head><body>
<h1>Demo Paystack</h1>
<p>Order ${reference}<br/>Amount: ${formatNaira(tx.amountKobo)}</p>
<form method="post" action="/pay/demo/${reference}/complete">
<button type="submit">Simulate successful payment</button>
</form>
</body></html>`;
      return reply.type("text/html; charset=utf-8").send(html);
    }
  );

  app.post<{ Params: { reference: string } }>(
    "/pay/demo/:reference/complete",
    async (request, reply) => {
      const { reference } = request.params;
      const tx = await prisma.transaction.findUnique({
        where: { reference },
        include: { user: true },
      });
      if (!tx) {
        return reply.status(404).send("Not found");
      }
      await prisma.transaction.update({
        where: { id: tx.id },
        data: { status: TransactionStatus.PAID },
      });
      await finalizePaidSupermarketOrder(reference, tx.user.phone);
      const order = await prisma.supermarketOrder.findUnique({
        where: { transactionId: tx.id },
      });
      if (order) {
        return reply.redirect(`/pickup/${order.pickupCode}`);
      }
      return reply.redirect("/");
    }
  );
}
