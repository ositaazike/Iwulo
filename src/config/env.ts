import { z } from "zod";
import "dotenv/config";

const envSchema = z.object({
  DATABASE_URL: z.string().min(1),
  WHATSAPP_TOKEN: z.string().min(1),
  WHATSAPP_PHONE_NUMBER_ID: z.string().min(1),
  WHATSAPP_VERIFY_TOKEN: z.string().min(1),
  WHATSAPP_APP_SECRET: z.string().optional(),
  PAYSTACK_SECRET_KEY: z.string().optional(),
  PAYSTACK_WEBHOOK_SECRET: z.string().optional(),
  PAYMENTS_MENU_ENABLED: z
    .string()
    .optional()
    .transform((v) => v === "true"),
  CIRCLE_PAYMENTS_ENABLED: z
    .string()
    .optional()
    .transform((v) => v === "true"),
  COLLECT_CAMPAIGN_PAYMENTS_ENABLED: z
    .string()
    .optional()
    .transform((v) => v === "true"),
  COLLECT_PLATFORM_FEE_BPS: z
    .string()
    .optional()
    .transform((v) => {
      const n = v ? parseInt(v, 10) : 0;
      return Number.isFinite(n) && n >= 0 && n <= 2000 ? n : 0;
    }),
  COLLECT_PLATFORM_FEE_FLAT_KOBO: z
    .string()
    .optional()
    .transform((v) => {
      const n = v ? parseInt(v, 10) : 0;
      return Number.isFinite(n) && n >= 0 ? n : 0;
    }),
  VTPASS_API_KEY: z.string().min(1),
  VTPASS_PUBLIC_KEY: z.string().min(1),
  VTPASS_SANDBOX: z
    .string()
    .optional()
    .transform((v) => v !== "false"),
  PORT: z
    .string()
    .optional()
    .transform((v) => (v ? parseInt(v, 10) : 3000)),
  ADMIN_PHONE: z.string().optional(),
  LANDING_WHATSAPP_NUMBER: z.string().optional(),
  PUBLIC_BASE_URL: z.string().url().optional(),
  AIRTIME_BUY_ENABLED: z
    .string()
    .optional()
    .transform((v) => v === "true"),
  AIRTIME_BUY_MTN_PHONE: z.string().optional(),
  /** Pay seller this fraction of face value (8200 = 82%). */
  AIRTIME_BUY_MTN_RATE_BPS: z
    .string()
    .optional()
    .transform((v) => {
      const n = v ? parseInt(v, 10) : 8200;
      return Number.isFinite(n) && n > 0 && n <= 10000 ? n : 8200;
    }),
  AIRTIME_BUY_MIN_KOBO: z
    .string()
    .optional()
    .transform((v) => {
      const n = v ? parseInt(v, 10) : 10_000;
      return Number.isFinite(n) && n > 0 ? n : 10_000;
    }),
  AIRTIME_BUY_MAX_KOBO: z
    .string()
    .optional()
    .transform((v) => {
      const n = v ? parseInt(v, 10) : 500_000;
      return Number.isFinite(n) && n > 0 ? n : 500_000;
    }),
  AIRTIME_BUY_DAILY_MAX_KOBO: z
    .string()
    .optional()
    .transform((v) => {
      const n = v ? parseInt(v, 10) : 2_000_000;
      return Number.isFinite(n) && n > 0 ? n : 2_000_000;
    }),
  OPENAI_API_KEY: z.string().optional(),
  OPENAI_MODEL: z
    .string()
    .optional()
    .transform((v) => v ?? "gpt-4o-mini"),
  GEMINI_API_KEY: z.string().optional(),
  GEMINI_MODEL: z
    .string()
    .optional()
    .transform((v) => v ?? "gemini-2.0-flash"),
  AI_PROVIDER: z
    .string()
    .optional()
    .transform((v) => {
      if (v === "openai" || v === "gemini" || v === "auto") return v;
      return "auto" as const;
    }),
  AI_ENABLED: z
    .string()
    .optional()
    .transform((v) => v !== "false"),
  SUPERMARKET_ENABLED: z
    .string()
    .optional()
    .transform((v) => v === "true"),
  SUPERMARKET_DEMO_MODE: z
    .string()
    .optional()
    .transform((v) => v === "true"),
  PICKUP_BASE_URL: z.string().optional(),
  STAFF_PICKUP_PIN: z
    .string()
    .optional()
    .transform((v) => v ?? "1234"),
  /** Merchant bank for crypto → iwulo spend balance (Quidax settlement). */
  QUIDAX_SETTLEMENT_BANK_CODE: z.string().optional(),
  QUIDAX_SETTLEMENT_ACCOUNT_NUMBER: z.string().optional(),
  QUIDAX_RAMP_PRIVATE_KEY: z.string().optional(),
  QUIDAX_WEBHOOK_SECRET: z.string().optional(),
  QUIDAX_RAMP_BASE_URL: z
    .string()
    .optional()
    .transform((v) => v ?? "https://ramp-be.quidax.io/api/v1/merchants"),
  CRYPTO_OFFRAMP_ENABLED: z
    .string()
    .optional()
    .transform((v) => v === "true"),
  VOICE_NOTES_ENABLED: z
    .string()
    .optional()
    .transform((v) => v === "true"),
  VOICE_STT_PROVIDER: z
    .string()
    .optional()
    .transform((v) => {
      if (v === "gemini" || v === "openai" || v === "auto") return v;
      return "auto" as const;
    }),
  VOICE_MAX_DURATION_SEC: z
    .string()
    .optional()
    .transform((v) => {
      const n = v ? parseInt(v, 10) : 120;
      return Number.isFinite(n) && n > 0 ? n : 120;
    }),
  VOICE_CONFIRM_LOW_CONFIDENCE: z
    .string()
    .optional()
    .transform((v) => v !== "false"),
  GIFT_CARDS_ENABLED: z
    .string()
    .optional()
    .transform((v) => v === "true"),
  LOGISTICS_ENABLED: z
    .string()
    .optional()
    .transform((v) => v === "true"),
  RIDER_PROXIMITY_ENABLED: z
    .string()
    .optional()
    .transform((v) => v !== "false"),
  RIDER_LOCATION_TTL_MINUTES: z
    .string()
    .optional()
    .transform((v) => {
      const n = v ? parseInt(v, 10) : 15;
      return Number.isFinite(n) && n > 0 ? n : 15;
    }),
  RIDER_DISPATCH_RADII_KM: z
    .string()
    .optional()
    .transform((v) => {
      const raw = (v ?? "5,8,12").split(",");
      const parsed = raw
        .map((part) => parseFloat(part.trim()))
        .filter((n) => Number.isFinite(n) && n > 0)
        .sort((a, b) => a - b);
      return parsed.length > 0 ? parsed : [5, 8, 12];
    }),
  FLIGHTS_ENABLED: z
    .string()
    .optional()
    .transform((v) => v === "true"),
  ELECTRICITY_FLOW_ENABLED: z
    .string()
    .optional()
    .transform((v) => v === "true"),
  WHATSAPP_ELECTRICITY_FLOW_ID: z.string().optional(),
  WHATSAPP_APP_ID: z.string().optional(),
  FLIGHT_PROVIDER: z
    .string()
    .optional()
    .transform((v) => {
      if (v === "mock" || v === "wakanow" || v === "travelstart" || v === "auto") return v;
      return "auto" as const;
    }),
  WAKANOW_API_KEY: z.string().optional(),
  WAKANOW_API_BASE_URL: z.string().url().optional(),
  TRAVELSTART_API_USER: z.string().optional(),
  TRAVELSTART_API_PASSWORD: z.string().optional(),
  TRAVELSTART_API_BASE_URL: z
    .string()
    .optional()
    .transform((v) => v ?? "https://betaapi.travelstart.com/ts-ext-services/flight-service"),
  PAYMENT_PROVIDER: z
    .string()
    .optional()
    .transform((v) => {
      if (v === "paystack" || v === "monnify" || v === "fincra" || v === "auto") return v;
      return "auto" as const;
    }),
  PAYMENT_ROUTER_ENABLED: z
    .string()
    .optional()
    .transform((v) => v !== "false"),
  PAYMENT_PROVIDER_ORDER: z
    .string()
    .optional()
    .transform((v) => v ?? "monnify,fincra,paystack"),
  PAYMENT_PROVIDER_FAILURE_THRESHOLD: z
    .string()
    .optional()
    .transform((v) => {
      const n = v ? parseInt(v, 10) : 3;
      return Number.isFinite(n) && n >= 1 && n <= 20 ? n : 3;
    }),
  PAYMENT_PROVIDER_COOLDOWN_SECONDS: z
    .string()
    .optional()
    .transform((v) => {
      const n = v ? parseInt(v, 10) : 300;
      return Number.isFinite(n) && n >= 30 && n <= 3600 ? n : 300;
    }),
  FINCRA_PUBLIC_KEY: z.string().optional(),
  FINCRA_SECRET_KEY: z.string().optional(),
  FINCRA_WEBHOOK_SECRET: z.string().optional(),
  FINCRA_BUSINESS_ID: z.string().optional(),
  FINCRA_SANDBOX: z
    .string()
    .optional()
    .transform((v) => v !== "false"),
  MONNIFY_API_KEY: z.string().optional(),
  MONNIFY_SECRET_KEY: z.string().optional(),
  MONNIFY_CONTRACT_CODE: z.string().optional(),
  MONNIFY_SANDBOX: z
    .string()
    .optional()
    .transform((v) => v !== "false"),
});

export type Env = z.infer<typeof envSchema>;

export type FlightProviderSetting = Env["FLIGHT_PROVIDER"];

/** Accept legacy Railway typo `QUIDAX_RAMP_PRIVATE-KEY` (hyphen). */
function normalizeEnvInput(input: NodeJS.ProcessEnv): NodeJS.ProcessEnv {
  const normalized = { ...input };
  if (!normalized.QUIDAX_RAMP_PRIVATE_KEY?.trim()) {
    const legacy = normalized["QUIDAX_RAMP_PRIVATE-KEY"]?.trim();
    if (legacy) normalized.QUIDAX_RAMP_PRIVATE_KEY = legacy;
  }
  return normalized;
}

export function getQuidaxRampPrivateKey(): string | undefined {
  return env.QUIDAX_RAMP_PRIVATE_KEY?.trim();
}

function loadEnv(): Env {
  const result = envSchema.safeParse(normalizeEnvInput(process.env));
  if (!result.success) {
    const missing = result.error.issues.map((i) => i.path.join(".")).join(", ");
    throw new Error(`Missing or invalid environment variables: ${missing}`);
  }
  return result.data;
}

export const env = loadEnv();

export const vtpassBaseUrl = env.VTPASS_SANDBOX
  ? "https://sandbox.vtpass.com"
  : "https://vtpass.com";

export const paystackBaseUrl = "https://api.paystack.co";

export function fincraBaseUrl(): string {
  return env.FINCRA_SANDBOX !== false
    ? "https://sandboxapi.fincra.com"
    : "https://api.fincra.com";
}

export function isFincraConfigured(): boolean {
  return !!(
    env.FINCRA_PUBLIC_KEY?.trim() &&
    env.FINCRA_SECRET_KEY?.trim() &&
    env.FINCRA_WEBHOOK_SECRET?.trim() &&
    env.FINCRA_BUSINESS_ID?.trim()
  );
}

export function monnifyBaseUrl(): string {
  return env.MONNIFY_SANDBOX !== false
    ? "https://sandbox.monnify.com"
    : "https://api.monnify.com";
}

export function isMonnifyConfigured(): boolean {
  return !!(
    env.MONNIFY_API_KEY?.trim() &&
    env.MONNIFY_SECRET_KEY?.trim() &&
    env.MONNIFY_CONTRACT_CODE?.trim()
  );
}

export const whatsappGraphApiVersion = "v25.0";
export const whatsappGraphUrl = `https://graph.facebook.com/${whatsappGraphApiVersion}/${env.WHATSAPP_PHONE_NUMBER_ID}/messages`;

export function isPaymentsMenuEnabled(): boolean {
  return env.PAYMENTS_MENU_ENABLED === true;
}

export function isCirclePaymentsEnabled(): boolean {
  return env.CIRCLE_PAYMENTS_ENABLED === true;
}

export function isCollectCampaignPaymentsEnabled(): boolean {
  return env.COLLECT_CAMPAIGN_PAYMENTS_ENABLED === true;
}

export function getCollectPlatformFeeConfig(): { bps: number; flatKobo: number } {
  return {
    bps: env.COLLECT_PLATFORM_FEE_BPS,
    flatKobo: env.COLLECT_PLATFORM_FEE_FLAT_KOBO,
  };
}

export function isSupermarketEnabled(): boolean {
  return env.SUPERMARKET_ENABLED;
}

export function isSupermarketDemoMode(): boolean {
  return env.SUPERMARKET_DEMO_MODE;
}

export function getPickupBaseUrl(): string {
  if (env.PICKUP_BASE_URL?.trim()) {
    return env.PICKUP_BASE_URL.replace(/\/$/, "");
  }
  if (env.PUBLIC_BASE_URL?.trim()) {
    return env.PUBLIC_BASE_URL.replace(/\/$/, "");
  }
  return `http://127.0.0.1:${env.PORT}`;
}

export function getStaffPickupPin(): string {
  return env.STAFF_PICKUP_PIN;
}

export function isCryptoOfframpEnabled(): boolean {
  return env.CRYPTO_OFFRAMP_ENABLED === true && !!getQuidaxRampPrivateKey();
}

/** Crypto → iwulo spend balance uses merchant settlement bank on Quidax. */
export function isCryptoSpendBalanceEnabled(): boolean {
  return (
    isCryptoOfframpEnabled() &&
    !!env.QUIDAX_SETTLEMENT_BANK_CODE?.trim() &&
    !!env.QUIDAX_SETTLEMENT_ACCOUNT_NUMBER?.trim()
  );
}

export function getQuidaxSettlementBank(): {
  bankCode: string;
  accountNumber: string;
} | null {
  const bankCode = env.QUIDAX_SETTLEMENT_BANK_CODE?.trim();
  const accountNumber = env.QUIDAX_SETTLEMENT_ACCOUNT_NUMBER?.trim();
  if (!bankCode || !accountNumber) return null;
  return { bankCode, accountNumber };
}

export function isVoiceNotesEnabled(): boolean {
  if (env.VOICE_NOTES_ENABLED !== true) return false;
  if (env.VOICE_STT_PROVIDER === "gemini") return !!env.GEMINI_API_KEY;
  if (env.VOICE_STT_PROVIDER === "openai") return !!env.OPENAI_API_KEY;
  return !!(env.GEMINI_API_KEY || env.OPENAI_API_KEY);
}

export function isGiftCardsEnabled(): boolean {
  return env.GIFT_CARDS_ENABLED === true;
}

export function isLogisticsEnabled(): boolean {
  return env.LOGISTICS_ENABLED === true;
}

export function isRiderProximityEnabled(): boolean {
  return env.RIDER_PROXIMITY_ENABLED === true;
}

export function getRiderLocationTtlMinutes(): number {
  return env.RIDER_LOCATION_TTL_MINUTES;
}

export function getRiderDispatchRadiiKm(): number[] {
  return env.RIDER_DISPATCH_RADII_KM;
}

export function isFlightsEnabled(): boolean {
  return env.FLIGHTS_ENABLED === true;
}

export function isElectricityFlowEnabled(): boolean {
  return (
    env.ELECTRICITY_FLOW_ENABLED === true && !!env.WHATSAPP_ELECTRICITY_FLOW_ID?.trim()
  );
}
