import Fastify from "fastify";
import rawBody from "fastify-raw-body";
import { env } from "./config/env.js";
import { prisma, disconnectDb } from "./db/client.js";
import { registerWhatsAppWebhook } from "./webhooks/whatsapp.js";
import { registerPaystackWebhook } from "./webhooks/paystack.js";
import { registerMonnifyWebhook } from "./webhooks/monnify.js";
import { registerQuidaxWebhook } from "./webhooks/quidax.js";
import { registerLegalRoutes } from "./routes/legal.js";
import { registerCollectionQrRoutes } from "./routes/collection-qr.js";
import { registerLandingRoutes } from "./routes/landing.js";
import { startNavigationIdleChecker } from "./bot/navigation-idle.js";
import { startProactiveNudgeChecker } from "./jobs/proactive-nudges.js";

async function start() {
  const app = Fastify({ logger: true });

  await app.register(rawBody, {
    field: "rawBody",
    global: false,
    encoding: "utf8",
    runFirst: true,
    routes: ["/webhooks/paystack", "/webhooks/quidax", "/webhooks/monnify"],
  });

  app.get("/health", async () => ({
    status: "ok",
    service: "iwulo",
    timestamp: new Date().toISOString(),
  }));

  await registerWhatsAppWebhook(app);
  await registerPaystackWebhook(app);
  await registerMonnifyWebhook(app);
  await registerQuidaxWebhook(app);
  await registerLegalRoutes(app);
  await registerCollectionQrRoutes(app);
  await registerLandingRoutes(app);

  await app.listen({ port: env.PORT, host: "0.0.0.0" });
  console.log(`iwulo server running on port ${env.PORT}`);

  const stopNavigationChecker = startNavigationIdleChecker();
  const stopProactiveNudgeChecker = startProactiveNudgeChecker();

  const shutdown = async () => {
    clearInterval(stopNavigationChecker);
    clearInterval(stopProactiveNudgeChecker);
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
