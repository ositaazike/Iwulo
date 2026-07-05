#!/usr/bin/env tsx
/**
 * Spike: domestic flight search LOS→ABV (or custom origin dest date).
 * Run: npm run test:flight
 *      npm run test:flight -- LOS ABV 2026-07-15
 */
import "dotenv/config";
import { formatNaira } from "../src/utils/helpers.js";
import {
  getConfiguredProviders,
  resolveFlightProvider,
  searchFlights,
} from "../src/services/flight-providers/index.js";

async function main() {
  const origin = (process.argv[2] ?? "LOS").toUpperCase();
  const destination = (process.argv[3] ?? "ABV").toUpperCase();
  const departureDate = process.argv[4] ?? defaultDate();

  console.log("\n=== Flight search spike ===\n");
  console.log("Route:", `${origin} → ${destination}`);
  console.log("Date:", departureDate);
  console.log("Provider:", resolveFlightProvider().id);
  console.log("Configured:", getConfiguredProviders().join(", ") || "mock only");
  console.log("");

  const offers = await searchFlights({
    origin,
    destination,
    departureDate,
    passengers: 1,
  });

  if (offers.length === 0) {
    console.error("No offers returned.");
    process.exit(1);
  }

  console.log(`Found ${offers.length} offer(s):\n`);
  for (const o of offers) {
    console.log(`  ${o.airline} ${o.flightNumber}`);
    console.log(`    ${o.departureTime} → ${o.arrivalTime} (${o.duration}) · ${o.cabin}`);
    console.log(`    ${formatNaira(o.priceKobo)} · provider: ${o.provider} · id: ${o.id}`);
    console.log("");
  }
}

function defaultDate(): string {
  const d = new Date();
  d.setDate(d.getDate() + 14);
  return d.toISOString().slice(0, 10);
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
