import { readFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import type { VercelRequest, VercelResponse } from "@vercel/node";

const landingDir = join(dirname(fileURLToPath(import.meta.url)), "../website/landing");

function landingWhatsAppUrl(): string {
  const explicit = process.env.LANDING_WHATSAPP_URL?.trim();
  if (explicit) return explicit;

  const digits = (process.env.LANDING_WHATSAPP_NUMBER ?? "").replace(/\D/g, "");
  if (!digits) return "#how-it-works";

  const text = encodeURIComponent("Hi iwulo");
  return `https://wa.me/${digits}?text=${text}`;
}

export default async function handler(_req: VercelRequest, res: VercelResponse) {
  const html = await readFile(join(landingDir, "index.html"), "utf8");
  const rendered = html.replaceAll("{{WHATSAPP_URL}}", landingWhatsAppUrl());
  res.setHeader("content-type", "text/html; charset=utf-8");
  res.status(200).send(rendered);
}
