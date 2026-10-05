import { env } from "./config/env.js";
import { disconnectDb, prisma } from "./db/client.js";
import { buildApp } from "./app.js";
import { startNavigationIdleChecker } from "./bot/navigation-idle.js";
import { startProactiveNudgeChecker } from "./jobs/proactive-nudges.js";
import { startBudgetReminderChecker } from "./jobs/budget-reminders.js";
import { startHouseholdBillReminderChecker } from "./jobs/household-bill-reminders.js";

async function start() {
  const app = await buildApp();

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
