import "dotenv/config";

const base =
  process.env.QUIDAX_RAMP_BASE_URL?.trim() ||
  "https://ramp-be.quidax.io/api/v1/merchants";
const key = process.env.QUIDAX_RAMP_PRIVATE_KEY?.trim();

function mask(s: string): string {
  if (s.length <= 8) return "***";
  return `${s.slice(0, 4)}…${s.slice(-4)} (len=${s.length})`;
}

async function probe(label: string, url: string, headers: Record<string, string>) {
  console.log(`\n--- ${label} ---`);
  console.log(`URL: ${url}`);
  try {
    const res = await fetch(url, { method: "GET", headers });
    const text = await res.text();
    console.log(`HTTP ${res.status}`);
    console.log(`Body: ${text.slice(0, 500)}`);
  } catch (err) {
    console.log(`Network error: ${err instanceof Error ? err.message : String(err)}`);
  }
}

async function main() {
  if (!key) {
    console.error("QUIDAX_RAMP_PRIVATE_KEY is empty in .env");
    process.exit(1);
  }

  console.log("Quidax Ramp diagnostic (no secrets printed)");
  console.log(`Base URL: ${base}`);
  console.log(`Key: ${mask(key)}`);
  console.log(`Has whitespace/newline: ${key !== process.env.QUIDAX_RAMP_PRIVATE_KEY}`);

  const normalizedBase = base.endsWith("/") ? base : `${base}/`;

  await probe(
    "Ramp: payment methods (simple auth check)",
    `${normalizedBase}payment_methods?side=off_ramp`,
    { "x-private-key": key, Accept: "application/json" }
  );

  await probe(
    "Ramp: sell quote",
    `${normalizedBase}purchase_quotes/sell?token=usdt&currency=ngn&token_amount=10&token_network=trc20`,
    { "x-private-key": key, Accept: "application/json" }
  );

  // Wrong API family — if this works, user has exchange key not Ramp key
  await probe(
    "Main Quidax API (Bearer) — should fail if you only have Ramp key",
    "https://www.quidax.com/api/v1/users/me",
    { Authorization: `Bearer ${key}`, Accept: "application/json" }
  );

  console.log("\nIf Ramp probes say 'Invalid private key' but Bearer probe works,");
  console.log("you have a Quidax Exchange key — get Ramp x-private-key from Ramp merchant dashboard.");
  console.log("\nIf all fail, regenerate key in the correct dashboard (Ramp vs Exchange).");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
