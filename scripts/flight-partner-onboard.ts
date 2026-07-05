#!/usr/bin/env tsx
/**
 * Partner onboarding checklist for domestic flight APIs (Wakanow + Travelstart).
 * Run: npm run flight:partners
 */
import "dotenv/config";
import { DOMESTIC_CARRIERS, DOMESTIC_ROUTES } from "../src/constants/flights.js";
import {
  getConfiguredProviders,
  partnerOnboardStatus,
  resolveFlightProvider,
} from "../src/services/flight-providers/index.js";
import { env } from "../src/config/env.js";

const CHECKLIST = [
  "Confirm domestic carrier coverage: Air Peace, Ibom Air, United Nigeria, Arik",
  "Request sandbox credentials + sample LOS→ABV / LOS→PHC search",
  "Clarify ticketing authority (who issues e-ticket, void window, refunds)",
  "Confirm NGN pricing model (commission vs net rate) and settlement",
  "Ask about booking status webhooks or polling API",
];

function line(label: string, value: string) {
  console.log(`  ${label.padEnd(22)} ${value}`);
}

console.log("\n=== iwulo domestic flight — partner onboarding ===\n");

console.log("Apply here:");
console.log("  Wakanow:     https://content.wakanow.com/integrations");
console.log("               partnerships@wakanow.com");
console.log("  Travelstart: https://docs.travelstart.com/");
console.log("               https://www.travelstart.com.ng/lp/become-an-affiliate (lighter affiliate option)\n");

console.log("Domestic routes (MVP):");
for (const r of DOMESTIC_ROUTES) {
  console.log(`  • ${r.label} (${r.origin}→${r.destination}) ~${r.duration}`);
}

console.log("\nTarget carriers:");
for (const c of DOMESTIC_CARRIERS) {
  console.log(`  • ${c}`);
}

console.log("\nPartner credential status:");
const status = partnerOnboardStatus();
for (const [id, s] of Object.entries(status)) {
  console.log(`  [${s.configured ? "OK" : "—"}] ${id}: ${s.notes}`);
}

console.log("\nEnvironment:");
line("FLIGHTS_ENABLED", String(env.FLIGHTS_ENABLED));
line("FLIGHT_PROVIDER", env.FLIGHT_PROVIDER);
line("WAKANOW_API_KEY", env.WAKANOW_API_KEY ? "(set)" : "(missing)");
line("WAKANOW_API_BASE_URL", env.WAKANOW_API_BASE_URL ?? "(missing)");
line("TRAVELSTART_API_USER", env.TRAVELSTART_API_USER ? "(set)" : "(missing)");
line("TRAVELSTART_API_PASSWORD", env.TRAVELSTART_API_PASSWORD ? "(set)" : "(missing)");

console.log("\nActive provider:", resolveFlightProvider().id);
console.log("Configured providers:", getConfiguredProviders().join(", ") || "mock only");

console.log("\nOnboarding checklist (ask partners):");
CHECKLIST.forEach((item, i) => console.log(`  ${i + 1}. ${item}`));

console.log("\nNext: npm run test:flight -- LOS ABV 2026-07-15\n");
