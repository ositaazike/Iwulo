import { z } from "zod";
import "dotenv/config";

const envSchema = z.object({
  DATABASE_URL: z.string().min(1),
  WHATSAPP_TOKEN: z.string().min(1),
  WHATSAPP_PHONE_NUMBER_ID: z.string().min(1),
  WHATSAPP_VERIFY_TOKEN: z.string().min(1),
  WHATSAPP_APP_SECRET: z.string().optional(),
  PAYSTACK_SECRET_KEY: z.string().min(1),
  PAYSTACK_WEBHOOK_SECRET: z.string().optional(),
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
});

export type Env = z.infer<typeof envSchema>;

function loadEnv(): Env {
  const result = envSchema.safeParse(process.env);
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

export const whatsappGraphApiVersion = "v25.0";
export const whatsappGraphUrl = `https://graph.facebook.com/${whatsappGraphApiVersion}/${env.WHATSAPP_PHONE_NUMBER_ID}/messages`;
