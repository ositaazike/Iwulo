import { readFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import type { FastifyInstance } from "fastify";
import { landingWhatsAppUrl } from "../config/landing.js";

const siteDir = join(dirname(fileURLToPath(import.meta.url)), "../../public");

let cachedHtml: string | null = null;

async function loadLandingHtml(): Promise<string> {
  if (!cachedHtml) {
    cachedHtml = await readFile(join(siteDir, "index.html"), "utf8");
  }
  return cachedHtml;
}

function injectWhatsAppUrl(html: string, waUrl: string): string {
  return html.replaceAll("{{WHATSAPP_URL}}", waUrl);
}

const screenshotNames = new Set(["hero-chat.png", "token-receipt.png", "onboarding.png"]);

export async function registerLandingRoutes(app: FastifyInstance) {
  const waUrl = landingWhatsAppUrl();

  app.get("/styles.css", async (_req, reply) => {
    const css = await readFile(join(siteDir, "styles.css"), "utf8");
    return reply.type("text/css; charset=utf-8").send(css);
  });

  app.get("/app.js", async (_req, reply) => {
    const js = await readFile(join(siteDir, "app.js"), "utf8");
    return reply.type("application/javascript; charset=utf-8").send(js);
  });

  app.get("/iwulo-logo.png", async (_req, reply) => {
    const data = await readFile(join(siteDir, "iwulo-logo.png"));
    return reply.type("image/png").send(data);
  });

  app.get<{ Params: { file: string } }>("/screenshots/:file", async (req, reply) => {
    const file = req.params.file;
    if (!screenshotNames.has(file)) {
      return reply.code(404).send("Not found");
    }
    const path = join(siteDir, "screenshots", file);
    try {
      const data = await readFile(path);
      return reply.type("image/png").send(data);
    } catch {
      return reply.code(404).send("Not found");
    }
  });

  app.get("/landing", async (_req, reply) => reply.redirect("/"));
  app.get("/landing/", async (_req, reply) => reply.redirect("/"));
  app.get("/landing/styles.css", async (_req, reply) => reply.redirect("/styles.css"));
  app.get("/landing/app.js", async (_req, reply) => reply.redirect("/app.js"));
  app.get("/landing/iwulo-logo.png", async (_req, reply) => reply.redirect("/iwulo-logo.png"));
  for (const file of screenshotNames) {
    app.get(`/landing/screenshots/${file}`, async (_req, reply) =>
      reply.redirect(`/screenshots/${file}`)
    );
  }

  app.get("/", async (_req, reply) => {
    const html = injectWhatsAppUrl(await loadLandingHtml(), waUrl);
    return reply.type("text/html; charset=utf-8").send(html);
  });
}
