/**
 * Test Monnify sandbox credentials and reserved-account API.
 * Requires MONNIFY_API_KEY, MONNIFY_SECRET_KEY, MONNIFY_CONTRACT_CODE in .env.
 *
 * Usage:
 *   npm run test:monnify
 *   npm run test:monnify -- 22222222226   # optional test BVN for sandbox
 */
import "dotenv/config";
import { isMonnifyConfigured, monnifyBaseUrl } from "../src/config/env.js";
import {
  initializeMonnifyTransaction,
  reserveMonnifyAccount,
  verifyMonnifyTransaction,
} from "../src/services/monnify.js";

const testBvn = process.argv[2] ?? "22222222226";

async function main() {
  console.log("\n=== iwulo Monnify Test ===\n");

  if (!isMonnifyConfigured()) {
    console.error("Missing Monnify credentials.");
    console.error("Set MONNIFY_API_KEY, MONNIFY_SECRET_KEY, MONNIFY_CONTRACT_CODE in .env");
    console.error("Get sandbox keys: https://developers.monnify.com → sign up → Developer settings");
    process.exit(1);
  }

  console.log("Base URL:", monnifyBaseUrl());
  console.log("Contract:", process.env.MONNIFY_CONTRACT_CODE);

  const accountRef = `test_${Date.now()}`;
  const email = `${accountRef}@iwulo.app`;

  console.log("\n1. Reserve sandbox account (BVN:", testBvn, ")...");
  try {
    const account = await reserveMonnifyAccount({
      phone: accountRef,
      email,
      customerName: "iwulo Test User",
      bvn: testBvn,
    });
    console.log("   Account:", account.accountNumber, "—", account.bankName);
    console.log("   Reference:", account.accountReference);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error("   Failed:", msg);
    console.error("\n   Tip: use Monnify sandbox test BVN from their docs, or pass one:");
    console.error("   npm run test:monnify -- 22222222226");
    process.exit(1);
  }

  const paymentRef = `MNF_TEST_${Date.now()}`;
  console.log("\n2. Initialize test transaction...");
  try {
    const init = await initializeMonnifyTransaction({
      email,
      amountKobo: 100_000,
      reference: paymentRef,
      customerName: "iwulo Test User",
      metadata: { type: "test" },
    });
    console.log("   checkoutUrl:", init.checkoutUrl.slice(0, 80) + "...");
    console.log("   paymentReference:", init.paymentReference);
  } catch (err) {
    console.error("   Failed:", err instanceof Error ? err.message : err);
    process.exit(1);
  }

  console.log("\n3. Verify transaction status (expect PENDING until paid)...");
  try {
    const status = await verifyMonnifyTransaction(paymentRef);
    console.log("   status:", status.paymentStatus, "amount:", status.amountPaid);
  } catch (err) {
    console.error("   Failed:", err instanceof Error ? err.message : err);
  }

  console.log("\n=== Next steps ===");
  console.log("• Complete sandbox payment via Monnify Payment Simulator in dashboard");
  console.log("• Register webhook:", `${process.env.PUBLIC_BASE_URL ?? "https://YOUR_DOMAIN"}/webhooks/monnify`);
  console.log("• For disbursements: email support@monnify.com to enable + whitelist server IP");
  console.log("• Set PAYMENT_PROVIDER=monnify to switch wallet funding rail\n");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
