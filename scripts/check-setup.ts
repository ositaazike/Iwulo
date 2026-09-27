import "dotenv/config";

interface Check {
  name: string;
  ok: boolean;
  detail: string;
  action?: string;
}

const checks: Check[] = [];

function isSet(key: string, minLen = 3): boolean {
  const v = process.env[key]?.trim();
  return !!v && v.length >= minLen && !v.includes("placeholder");
}

function add(name: string, ok: boolean, detail: string, action?: string) {
  checks.push({ name, ok, detail, action });
}

async function checkDatabase(): Promise<void> {
  if (!process.env.DATABASE_URL) {
    add("Database", false, "DATABASE_URL not set", "Set DATABASE_URL in .env");
    return;
  }

  try {
    const { PrismaClient } = await import("@prisma/client");
    const prisma = new PrismaClient();
    await prisma.$queryRaw`SELECT 1`;
    await prisma.$disconnect();
    add("Database", true, "PostgreSQL connection OK");
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    add(
      "Database",
      false,
      `Cannot connect: ${msg.slice(0, 120)}`,
      "Run: docker compose up -d && npm run db:push"
    );
  }
}

async function checkPaystack(): Promise<void> {
  const key = process.env.PAYSTACK_SECRET_KEY?.trim();
  const fixed = process.env.PAYMENT_PROVIDER?.trim() === "paystack";
  if (!key || key.includes("placeholder")) {
    add(
      fixed ? "Paystack" : "Paystack (optional)",
      !fixed,
      fixed ? "PAYMENT_PROVIDER=paystack but PAYSTACK_SECRET_KEY is missing" : "Not configured",
      fixed ? "Add a Paystack secret key" : undefined
    );
    return;
  }

  try {
    const res = await fetch("https://api.paystack.co/balance", {
      headers: { Authorization: `Bearer ${key}` },
    });
    add(
      "Paystack",
      res.ok,
      res.ok ? `API key valid (${key.startsWith("sk_live_") ? "LIVE" : "test"})` : `API returned ${res.status}`,
      !res.ok ? "Check the configured Paystack secret key" : undefined
    );
  } catch {
    add("Paystack", false, "Network error reaching Paystack", "Check internet connection");
  }
}

function paymentProviderModes(): Array<{ id: string; mode: "live" | "test"; configured: boolean }> {
  const paystack = process.env.PAYSTACK_SECRET_KEY?.trim() ?? "";
  const monnifyConfigured = !!(
    process.env.MONNIFY_API_KEY?.trim() &&
    process.env.MONNIFY_SECRET_KEY?.trim() &&
    process.env.MONNIFY_CONTRACT_CODE?.trim()
  );
  const fincraConfigured = !!(
    process.env.FINCRA_PUBLIC_KEY?.trim() &&
    process.env.FINCRA_SECRET_KEY?.trim() &&
    process.env.FINCRA_WEBHOOK_SECRET?.trim() &&
    process.env.FINCRA_BUSINESS_ID?.trim()
  );
  return [
    {
      id: "paystack",
      configured: !!paystack,
      mode: paystack.startsWith("sk_live_") ? "live" : "test",
    },
    {
      id: "monnify",
      configured: monnifyConfigured,
      mode: process.env.MONNIFY_SANDBOX === "false" ? "live" : "test",
    },
    {
      id: "fincra",
      configured: fincraConfigured,
      mode: process.env.FINCRA_SANDBOX === "false" ? "live" : "test",
    },
  ];
}

function checkPiiHashSecret(): void {
  const secret = process.env.PII_HASH_SECRET?.trim() ?? "";
  add(
    "PII hash secret",
    secret.length >= 32,
    secret.length >= 32
      ? "Dedicated HMAC secret configured"
      : "PII_HASH_SECRET must be at least 32 characters and must not reuse a payment-provider key",
    secret.length >= 32 ? undefined : "Generate a random deployment secret and store it only in the server secret store"
  );
}

function checkPaymentRouter(): void {
  const configured = paymentProviderModes().filter((p) => p.configured);
  const fixed = process.env.PAYMENT_PROVIDER?.trim() ?? "auto";
  const order = (process.env.PAYMENT_PROVIDER_ORDER ?? "monnify,fincra,paystack")
    .split(",")
    .map((v) => v.trim())
    .filter(Boolean);

  if (configured.length === 0) {
    add(
      "Payment router",
      false,
      "No payment provider is configured",
      "Configure at least one of Monnify, Fincra or Paystack in sandbox/test mode"
    );
    return;
  }

  if (fixed !== "auto" && !configured.some((p) => p.id === fixed)) {
    add(
      "Payment router",
      false,
      `PAYMENT_PROVIDER=${fixed} but that provider is not fully configured`
    );
    return;
  }

  add(
    "Payment router",
    true,
    fixed === "auto"
      ? `Secure routing active · order: ${order.join(" → ")} · configured: ${configured.map((p) => `${p.id}(${p.mode})`).join(", ")}`
      : `Secure routing locked to ${fixed}`
  );
}

function checkFincra(): void {
  const values = [
    "FINCRA_PUBLIC_KEY",
    "FINCRA_SECRET_KEY",
    "FINCRA_WEBHOOK_SECRET",
    "FINCRA_BUSINESS_ID",
  ];
  const set = values.filter((key) => isSet(key));
  const fixed = process.env.PAYMENT_PROVIDER?.trim() === "fincra";

  if (set.length === 0) {
    add(
      fixed ? "Fincra" : "Fincra (optional)",
      !fixed,
      fixed ? "PAYMENT_PROVIDER=fincra but Fincra credentials are missing" : "Not configured"
    );
    return;
  }

  const complete = set.length === values.length;
  add(
    "Fincra",
    complete,
    complete
      ? `Credentials + webhook secret configured (${process.env.FINCRA_SANDBOX === "false" ? "LIVE" : "sandbox"})`
      : `Partial configuration: ${set.length}/${values.length} required values set`,
    !complete ? "Set public key, secret key, webhook secret and business ID together" : undefined
  );
}


async function checkVtpass(): Promise<void> {
  const apiKey = process.env.VTPASS_API_KEY?.trim();
  const publicKey = process.env.VTPASS_PUBLIC_KEY?.trim();
  if (!apiKey || apiKey.includes("placeholder") || !publicKey || publicKey.includes("placeholder")) {
    add("VTpass", false, "VTPASS_API_KEY or VTPASS_PUBLIC_KEY not configured", "Get keys from vtpass.com → API");
    return;
  }

  const sandbox = process.env.VTPASS_SANDBOX !== "false";
  const base = sandbox ? "https://sandbox.vtpass.com" : "https://vtpass.com";

  try {
    const res = await fetch(`${base}/api/service-variations?serviceID=ikeja-electric`, {
      headers: {
        "api-key": apiKey,
        "public-key": publicKey,
      },
    });
    if (res.ok) {
      add("VTpass", true, `API key valid (${sandbox ? "sandbox" : "live"})`);
    } else {
      add("VTpass", false, `API returned ${res.status}`, "Verify keys at vtpass.com; use sandbox for testing");
    }
  } catch (err) {
    add("VTpass", false, "Network error reaching VTpass", "Check internet connection");
  }
}

async function checkWhatsApp(): Promise<void> {
  const token = process.env.WHATSAPP_TOKEN?.trim();
  const phoneId = process.env.WHATSAPP_PHONE_NUMBER_ID?.trim();
  const verifyToken = process.env.WHATSAPP_VERIFY_TOKEN?.trim();

  if (!token || token.includes("placeholder")) {
    add("WhatsApp token", false, "WHATSAPP_TOKEN not configured", "Meta Developer → WhatsApp → API Setup → Generate token");
  } else {
    add("WhatsApp token", true, "Set");
  }

  if (!phoneId || phoneId.includes("placeholder")) {
    add("WhatsApp phone ID", false, "WHATSAPP_PHONE_NUMBER_ID not configured", "Meta Developer → WhatsApp → API Setup → Phone number ID");
  } else {
    add("WhatsApp phone ID", true, "Set");
  }

  if (!verifyToken) {
    add("WhatsApp verify token", false, "WHATSAPP_VERIFY_TOKEN not set", "Choose any secret string; same value goes in Meta webhook config");
  } else {
    add("WhatsApp verify token", true, "Set");
  }

  if (token && !token.includes("placeholder") && phoneId && !phoneId.includes("placeholder")) {
    try {
      const res = await fetch(`https://graph.facebook.com/v25.0/${phoneId}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        add("WhatsApp API", true, "Token + phone number ID verified with Meta");
      } else {
        const body = await res.text();
        add("WhatsApp API", false, `Meta API error ${res.status}`, body.slice(0, 100) || "Regenerate token in Meta dashboard");
      }
    } catch {
      add("WhatsApp API", false, "Could not reach Meta Graph API", "Check internet connection");
    }
  }
}

function checkPaymentsMode(): void {
  const enabled = process.env.PAYMENTS_MENU_ENABLED === "true";
  const vtpassSandbox = process.env.VTPASS_SANDBOX !== "false";
  const providers = paymentProviderModes().filter((p) => p.configured);
  const liveProviders = providers.filter((p) => p.mode === "live");

  if (!enabled) {
    add("Bills / wallet menu", true, "Disabled — expense-first mode");
    return;
  }

  add(
    "Bills / wallet menu",
    true,
    `Enabled — VTpass ${vtpassSandbox ? "sandbox" : "LIVE"}; payment rails: ${providers.map((p) => `${p.id}(${p.mode})`).join(", ") || "none"}`
  );

  if (!vtpassSandbox || liveProviders.length > 0) {
    add(
      "Live-money safety",
      false,
      `Live rail detected: ${[!vtpassSandbox ? "VTpass" : "", ...liveProviders.map((p) => p.id)].filter(Boolean).join(", ")}`,
      "Keep every payment/bill provider in sandbox/test until end-to-end reconciliation tests pass"
    );
  } else {
    add("Live-money safety", true, "All configured money rails are sandbox/test");
  }
}

function checkCirclePaymentsMode(): void {
  const enabled = process.env.CIRCLE_PAYMENTS_ENABLED === "true";
  const live = paymentProviderModes().filter((p) => p.configured && p.mode === "live");

  if (!enabled) {
    add("Circle payments", true, "Disabled — Circles run as invitation + contribution ledger only");
    return;
  }

  add(
    "Circle payments",
    live.length === 0,
    live.length === 0
      ? "Enabled with sandbox/test payment rails"
      : `Enabled while live providers are configured: ${live.map((p) => p.id).join(", ")}`,
    live.length ? "Disable Circle payments until custody/settlement and live-money controls are approved" : undefined
  );
}

function checkCollectCampaignMode(): void {
  const enabled = process.env.COLLECT_CAMPAIGN_PAYMENTS_ENABLED === "true";
  const feeBps = Number(process.env.COLLECT_PLATFORM_FEE_BPS ?? 0);
  const flatKobo = Number(process.env.COLLECT_PLATFORM_FEE_FLAT_KOBO ?? 0);
  const live = paymentProviderModes().filter((p) => p.configured && p.mode === "live");

  if (!enabled) {
    add(
      "Iwulo Collect campaigns",
      true,
      `Checkout disabled — campaign setup/links/ledger available. Configured fee: ${feeBps} bps + ₦${(flatKobo / 100).toFixed(2)}`
    );
    return;
  }

  add(
    "Iwulo Collect campaigns",
    live.length === 0,
    live.length === 0
      ? `Sandbox/test checkout enabled; configured fee: ${feeBps} bps + ₦${(flatKobo / 100).toFixed(2)}`
      : `LIVE checkout enabled through: ${live.map((p) => p.id).join(", ")}`,
    live.length ? "Complete sandbox checkout + webhook + ledger reconciliation before live collections" : undefined
  );
}


function checkAi(): void {
  const gemini = process.env.GEMINI_API_KEY?.trim();
  const openai = process.env.OPENAI_API_KEY?.trim();
  const enabled = process.env.AI_ENABLED !== "false";

  if (!enabled) {
    add("AI (optional)", true, "Disabled — rule-based parser active");
    return;
  }

  if (gemini && !gemini.includes("placeholder")) {
    const looksValid = gemini.startsWith("AIzaSy") || gemini.length > 20;
    add(
      "AI Gemini (optional)",
      looksValid,
      looksValid ? "Key configured" : "Key format may be wrong (expect AIzaSy... from aistudio.google.com)",
      !looksValid ? "Get key from aistudio.google.com/apikey" : undefined
    );
  } else if (openai) {
    add("AI OpenAI (optional)", true, "Key configured");
  } else {
    add("AI (optional)", true, "No LLM key — rule-based parser will handle messages");
  }
}

async function checkQuidax(): Promise<void> {
  const enabled = process.env.CRYPTO_OFFRAMP_ENABLED === "true";
  const key = process.env.QUIDAX_RAMP_PRIVATE_KEY?.trim();

  if (!enabled) {
    add("Quidax crypto (optional)", true, "CRYPTO_OFFRAMP_ENABLED=false — Sell crypto menu hidden");
    return;
  }

  if (!key) {
    add(
      "Quidax crypto",
      false,
      "CRYPTO_OFFRAMP_ENABLED=true but QUIDAX_RAMP_PRIVATE_KEY is empty",
      "Add your Ramp x-private-key to .env, then run: npm run test:quidax"
    );
    return;
  }

  try {
    const { getSellQuote } = await import("../src/services/ramp/quidax.js");
    const quote = await getSellQuote({ token: "usdt", tokenAmount: "10", network: "trc20" });
    add("Quidax crypto", true, `API OK — 10 USDT ≈ ₦${quote.to_amount} (trc20)`);
    add(
      "Quidax webhook",
      false,
      "Register in Quidax dashboard: https://iwulo-api-production.up.railway.app/webhooks/quidax",
      "Use same secret as private key for x-ramp-signature if no separate webhook secret"
    );
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    add("Quidax crypto", false, `API error: ${msg.slice(0, 120)}`, "Run: npm run test:quidax");
  }
}

async function checkMonnify(): Promise<void> {
  const provider = process.env.PAYMENT_PROVIDER?.trim() ?? "auto";
  const apiKey = process.env.MONNIFY_API_KEY?.trim();
  const secret = process.env.MONNIFY_SECRET_KEY?.trim();
  const contract = process.env.MONNIFY_CONTRACT_CODE?.trim();

  if (!apiKey || !secret || !contract) {
    add(
      "Monnify",
      provider !== "monnify",
      provider === "monnify"
        ? "PAYMENT_PROVIDER=monnify but MONNIFY_* credentials missing"
        : "Not configured (optional)",
      provider === "monnify"
        ? "Add keys from Monnify dashboard → Developer, then run: npm run test:monnify"
        : undefined
    );
    return;
  }

  try {
    const { monnifyBaseUrl } = await import("../src/config/env.js");
    const credentials = Buffer.from(`${apiKey}:${secret}`).toString("base64");
    const res = await fetch(`${monnifyBaseUrl()}/api/v1/auth/login`, {
      method: "POST",
      headers: { Authorization: `Basic ${credentials}` },
    });
    const data = (await res.json()) as { requestSuccessful?: boolean; responseMessage?: string };
    add(
      "Monnify",
      data.requestSuccessful === true,
      data.requestSuccessful ? "API credentials OK" : `Auth failed: ${data.responseMessage ?? res.status}`,
      !data.requestSuccessful ? "Run: npm run test:monnify" : undefined
    );
    add(
      "Monnify webhook",
      false,
      `Register Transaction Completion: ${process.env.PUBLIC_BASE_URL ?? "https://YOUR_DOMAIN"}/webhooks/monnify`,
      "See docs/MONNIFY.md for disbursement IP whitelist"
    );
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    add("Monnify", false, `Network error: ${msg.slice(0, 100)}`);
  }
}

function checkServer(): void {
  const port = process.env.PORT ?? "3000";
  add("Server port", true, `Will listen on port ${port}`);
  add(
    "Webhooks needed",
    false,
    `WhatsApp: https://YOUR_DOMAIN/webhooks/whatsapp | Paystack: /webhooks/paystack | Monnify: /webhooks/monnify | Fincra: /webhooks/fincra`,
    "Use ngrok http 3000 for local testing, or deploy to Railway/Render for production"
  );
}

async function main() {
  console.log("\niwulo Go-Live Setup Check\n" + "=".repeat(40));

  add("Database URL", isSet("DATABASE_URL"), isSet("DATABASE_URL") ? "Set" : "Missing");
  await checkDatabase();
  await checkWhatsApp();
  await checkVtpass();
  checkPiiHashSecret();
  checkPaymentRouter();
  checkFincra();
  checkPaymentsMode();
  checkCirclePaymentsMode();
  checkCollectCampaignMode();
  await checkPaystack();
  await checkQuidax();
  await checkMonnify();
  checkAi();
  checkServer();

  let pass = 0;
  let fail = 0;

  for (const c of checks) {
    const icon = c.ok ? "✓" : "✗";
    console.log(`\n${icon} ${c.name}`);
    console.log(`  ${c.detail}`);
    if (c.action) console.log(`  → ${c.action}`);
    if (c.ok) pass++;
    else fail++;
  }

  const requiredFails = checks.filter(
    (c) =>
      !c.ok &&
      !c.name.includes("optional") &&
      !c.name.includes("Webhooks") &&
      c.name !== "Quidax webhook" &&
      c.name !== "Monnify webhook"
  ).length;

  console.log("\n" + "=".repeat(40));
  console.log(`Results: ${pass} passed, ${fail} issues`);
  if (requiredFails === 0) {
    console.log("\nCore services look ready. Configure webhooks and run: npm run dev");
  } else {
    console.log(`\n${requiredFails} required item(s) need attention before go-live.`);
    console.log("See GO-LIVE.md for step-by-step instructions.\n");
  }

  process.exit(requiredFails > 0 ? 1 : 0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
