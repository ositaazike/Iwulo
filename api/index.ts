import { readFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import type { VercelRequest, VercelResponse } from "@vercel/node";
import { buildLandingWhatsAppUrl } from "../src/config/landing-whatsapp.js";

const landingPath = join(dirname(fileURLToPath(import.meta.url)), "landing.html");

export default async function handler(_req: VercelRequest, res: VercelResponse) {
  const html = await readFile(landingPath, "utf8");
  const rendered = html.replaceAll("{{WHATSAPP_URL}}", buildLandingWhatsAppUrl(process.env));
  res.setHeader("content-type", "text/html; charset=utf-8");
  res.status(200).send(rendered);
}
