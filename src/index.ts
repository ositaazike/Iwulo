import Fastify from "fastify";
import rawBody from "fastify-raw-body";
import { env, isFincraConfigured, isMonnifyConfigured, isSupermarketEnabled } from "./config/env.js";
import { prisma, disconnectDb } from "./db/client.js";
import { registerWhatsAppWebhook } from "./webhooks/whatsapp.js";
import { registerPaystackWebhook } from "./webhooks/paystack.js";
import { registerMonnifyWebhook } from "./webhooks/monnify.js";
import { registerFincraWebhook } from "./webhooks/fincra.js";
import { registerQuidaxWebhook } from "./webhooks/quidax.js";
import { registerLegalRoutes } from "./routes/legal.js";
import { registerCollectionQrRoutes } from "./routes/collection-qr.js";
import { registerMerchantPosRoutes } from "./routes/merchant-pos.js";
import { registerBusinessCollectionRoutes } from "./routes/business-collections.js";
import { registerLoginRoutes } from "./routes/login.js";
import { registerLandingRoutes } from "./routes/landing.js";
import { registerSupermarketApiRoutes } from "./routes/supermarket-api.js";
import { registerSupermarketPickupRoutes } from "./routes/supermarket-pickup.js";
import { startNavigationIdleChecker } from "./bot/navigation-idle.js";
import { startProactiveNudgeChecker } from "./jobs/proactive-nudges.js";
import { startBudgetReminderChecker } from "./jobs/budget-reminders.js";
import { startHouseholdBillReminderChecker } from "./jobs/household-bill-reminders.js";

async function seedSupermarketCatalogIfNeeded() {
  if (!isSupermarketEnabled()) return;
  const count = await prisma.supermarketProduct.count();
  if (count > 0) return;
  const { importInventoryFromFile } = await import("./services/supermarket-inventory.js");
  const imported = await importInventoryFromFile();
  console.log(`Seeded ${imported} supermarket products.`);
}

function requestLogError(message: string, error: unknown) {
  console.error(message, error instanceof Error ? error.message : error);
}

function assertProductionSecurityConfig() {
  if (process.env.NODE_ENV !== "production") return;

  if (!env.WHATSAPP_APP_SECRET?.trim()) {
    throw new Error("Production requires WHATSAPP_APP_SECRET for webhook authenticity");
  }

  const anyPaymentsEnabled =
    env.PAYMENTS_MENU_ENABLED ||
    env.CIRCLE_PAYMENTS_ENABLED ||
    env.COLLECT_CAMPAIGN_PAYMENTS_ENABLED;

  if (anyPaymentsEnabled && !env.PII_HASH_SECRET?.trim()) {
    throw new Error("Production payment features require PII_HASH_SECRET");
  }

  if (anyPaymentsEnabled) {
    const configured = {
      paystack: !!env.PAYSTACK_SECRET_KEY?.trim(),
      monnify: isMonnifyConfigured(),
      fincra: isFincraConfigured(),
    };

    if (!Object.values(configured).some(Boolean)) {
      throw new Error("Production payment features require at least one configured payment provider");
    }

    if (
      env.PAYMENT_PROVIDER !== "auto" &&
      !configured[env.PAYMENT_PROVIDER]
    ) {
      throw new Error(
        `PAYMENT_PROVIDER=${env.PAYMENT_PROVIDER} is not fully configured`
      );
    }
  }

  if (env.SUPERMARKET_ENABLED && env.STAFF_PICKUP_PIN === "1234") {
    throw new Error("Production supermarket mode requires a non-default STAFF_PICKUP_PIN");
  }
}

async function start() {
  assertProductionSecurityConfig();
  const app = Fastify({ logger: true });

  await app.register(rawBody, {
    field: "rawBody",
    global: false,
    encoding: "utf8",
    runFirst: true,
    routes: ["/webhooks/whatsapp", "/webhooks/paystack", "/webhooks/quidax", "/webhooks/monnify", "/webhooks/fincra"],
  });

  app.get("/health", async () => ({
    status: "ok",
    service: "iwulo",
    timestamp: new Date().toISOString(),
  }));

  app.get("/ready", async (_request, reply) => {
    try {
      await prisma.$queryRaw`SELECT 1`;
      return {
        status: "ready",
        service: "iwulo",
        database: "ok",
        timestamp: new Date().toISOString(),
      };
    } catch (error) {
      requestLogError("Readiness check failed", error);
      return reply.status(503).send({
        status: "not_ready",
        service: "iwulo",
        database: "error",
        timestamp: new Date().toISOString(),
      });
    }
  });

  await registerWhatsAppWebhook(app);
  await registerPaystackWebhook(app);
  await registerMonnifyWebhook(app);
  await registerFincraWebhook(app);
  await registerQuidaxWebhook(app);
  await registerLegalRoutes(app);
  await registerCollectionQrRoutes(app);
  await registerMerchantPosRoutes(app);
  await registerBusinessCollectionRoutes(app);
  await registerLandingRoutes(app);
  await registerLoginRoutes(app);
  await registerSupermarketApiRoutes(app);
  await registerSupermarketPickupRoutes(app);

  await seedSupermarketCatalogIfNeeded();

  await app.listen({ port: env.PORT, host: "::" });
  console.log(`iwulo server running on port ${env.PORT}`);

  const stopNavigationChecker = startNavigationIdleChecker();
  const stopProactiveNudgeChecker = startProactiveNudgeChecker();
  const stopBudgetReminderChecker = startBudgetReminderChecker();
  const stopHouseholdBillReminderChecker = startHouseholdBillReminderChecker();

  const shutdown = async () => {
    clearInterval(stopNavigationChecker);
    clearInterval(stopProactiveNudgeChecker);
    clearInterval(stopBudgetReminderChecker);
    clearInterval(stopHouseholdBillReminderChecker);
    await app.close();
    await disconnectDb();
    process.exit(0);
  };

  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
}

start().catch(async (err) => {
  console.error("Failed to start server:", err);
  await prisma.$disconnect();
  process.exit(1);
});
