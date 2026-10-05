import { readFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import type { VercelRequest, VercelResponse } from "@vercel/node";
import { buildLandingWhatsAppUrl } from "./lib/landing-whatsapp.js";

const landingPath = join(dirname(fileURLToPath(import.meta.url)), "landing.html");

export default async function handler(_req: VercelRequest, res: VercelResponse) {
  const html = await readFile(landingPath, "utf8");
  const collectUrl = buildLandingWhatsAppUrl(process.env, {
    accountType: "business",
    text: "Hi iwulo — I want to join the Iwulo Collect Founding Pilot for my organisation.",
  });
  const airtimeUrl = buildLandingWhatsAppUrl(process.env, {
    text: "Buy airtime",
  });
  const electricityUrl = buildLandingWhatsAppUrl(process.env, {
    text: "Pay electricity",
  });
  const rendered = html
    .replaceAll("{{WHATSAPP_URL}}", buildLandingWhatsAppUrl(process.env))
    .replaceAll("{{AIRTIME_WHATSAPP_URL}}", airtimeUrl)
    .replaceAll("{{ELECTRICITY_WHATSAPP_URL}}", electricityUrl)
    .replaceAll("{{COLLECT_WHATSAPP_URL}}", collectUrl);
  res.setHeader("content-type", "text/html; charset=utf-8");
  res.status(200).send(rendered);
}
