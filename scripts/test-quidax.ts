import "dotenv/config";
import { getSellQuote } from "../src/services/ramp/quidax.js";

async function main() {
  const key = process.env.QUIDAX_RAMP_PRIVATE_KEY?.trim();
  if (!key) {
    console.error("Set QUIDAX_RAMP_PRIVATE_KEY in .env first.");
    process.exit(1);
  }

  console.log("Testing Quidax Ramp sell quote (10 USDT, TRC20 → NGN)...\n");

  try {
    const quote = await getSellQuote({
      token: "usdt",
      tokenAmount: "10",
      network: "trc20",
    });
    console.log("OK — Quidax API key works.");
    console.log(`  Estimated NGN: ${quote.to_amount}`);
    console.log(`  Fee: ${quote.fee}`);
    console.log("\nNext: register webhook https://getpower-api-production.up.railway.app/webhooks/quidax");
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error("Quidax API failed:", msg);
    process.exit(1);
  }
}

main();
