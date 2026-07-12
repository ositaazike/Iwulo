import { readFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import type { VercelRequest, VercelResponse } from "@vercel/node";
import {
  buildLandingWhatsAppUrl,
  resolveLandingWhatsAppDigits,
  resolveLandingWhatsAppDigitsFromApi,
} from "../src/config/landing-whatsapp.js";

const loginPath = join(dirname(fileURLToPath(import.meta.url)), "templates/login.html");

async function whatsAppDigitsForLogin(): Promise<string> {
  return (
    resolveLandingWhatsAppDigits(process.env) ??
    (await resolveLandingWhatsAppDigitsFromApi(process.env)) ??
    ""
  );
}

export default async function handler(_req: VercelRequest, res: VercelResponse) {
  const html = await readFile(loginPath, "utf8");
  const digits = await whatsAppDigitsForLogin();
  const rendered = html
    .replaceAll("{{WHATSAPP_NUMBER}}", digits)
    .replaceAll("{{WHATSAPP_CONFIGURED}}", digits ? "true" : "false")
    .replaceAll("{{WHATSAPP_URL}}", buildLandingWhatsAppUrl(process.env));
  res.setHeader("content-type", "text/html; charset=utf-8");
  res.status(200).send(rendered);
}
