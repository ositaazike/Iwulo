/**
 * Mark a user as KYC-verified for testing (Collect payment, wallet, etc.).
 * Usage: npm run simulate:kyc -- 2348062840136
 *
 * Local: uses DATABASE_URL from .env
 * Production: railway run --service getpower-api npm run simulate:kyc -- PHONE
 *   (requires DATABASE_PUBLIC_URL or run via admin WhatsApp: simulate kyc)
 */
import "dotenv/config";
import { simulateKycForTesting } from "../src/services/kyc.js";

const phone = process.argv[2] ?? process.env.ADMIN_PHONE ?? "";
if (!phone) {
  console.error("Usage: npm run simulate:kyc -- PHONE");
  process.exit(1);
}

simulateKycForTesting(phone)
  .then((user) => {
    console.log("KYC simulated for", user.phone);
    console.log("  kycStatus:", user.kycStatus);
    console.log("  onboardingCompletedAt:", user.onboardingCompletedAt?.toISOString() ?? "null");
    console.log("\nTry: Collect payment or 'invoice 5000' on WhatsApp.");
  })
  .catch((err) => {
    console.error(err instanceof Error ? err.message : err);
    process.exit(1);
  });
