import { readFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import type { FastifyInstance } from "fastify";
import { landingWhatsAppNumberWithFallback } from "../config/landing.js";
import { buildLandingWhatsAppUrl } from "../config/landing-whatsapp.js";

const apiDir = join(dirname(fileURLToPath(import.meta.url)), "../../api");
const publicDir = join(dirname(fileURLToPath(import.meta.url)), "../../public");

let cachedLoginHtml: string | null = null;

async function loadLoginHtml(): Promise<string> {
  if (!cachedLoginHtml) {
    cachedLoginHtml = await readFile(join(apiDir, "templates/login.html"), "utf8");
  }
  return cachedLoginHtml;
}

let cachedWhatsAppDigits: string | null = null;

async function getWhatsAppDigits(): Promise<string> {
  if (cachedWhatsAppDigits === null) {
    cachedWhatsAppDigits = (await landingWhatsAppNumberWithFallback()) ?? "";
  }
  return cachedWhatsAppDigits;
}

export async function registerLoginRoutes(app: FastifyInstance): Promise<void> {
  app.get("/login.js", async (_req, reply) => {
    const js = await readFile(join(publicDir, "login.js"), "utf8");
    return reply.type("application/javascript; charset=utf-8").send(js);
  });

  app.get("/login", async (_req, reply) => {
    const digits = await getWhatsAppDigits();
    const html = (await loadLoginHtml())
      .replaceAll("{{WHATSAPP_NUMBER}}", digits)
      .replaceAll("{{WHATSAPP_CONFIGURED}}", digits ? "true" : "false")
      .replaceAll("{{WHATSAPP_URL}}", buildLandingWhatsAppUrl(process.env));
    return reply.type("text/html; charset=utf-8").send(html);
  });
}
