import "dotenv/config";
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { join, extname } from "node:path";
import { fileURLToPath } from "node:url";
import {
  buildLandingWhatsAppUrl,
  resolveLandingWhatsAppDigitsWithFallback,
} from "../src/config/landing-whatsapp.js";

const port = Number(process.env.PORT ?? 4173);
const host = "127.0.0.1";
const siteDir = join(fileURLToPath(import.meta.url), "../../public");
const landingPath = join(fileURLToPath(import.meta.url), "../../api/landing.html");
const loginPath = join(fileURLToPath(import.meta.url), "../../api/templates/login.html");

const mime: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".svg": "image/svg+xml",
  ".json": "application/json",
};

let whatsAppDigits = "";

async function loadWhatsAppDigits(): Promise<string> {
  return (await resolveLandingWhatsAppDigitsWithFallback()) ?? "";
}

async function serveFile(path: string, type: string, res: import("node:http").ServerResponse) {
  const data = await readFile(path);
  res.writeHead(200, { "Content-Type": type });
  res.end(data);
}

const server = createServer(async (req, res) => {
  try {
    const url = new URL(req.url ?? "/", `http://${host}`);
    let pathname = decodeURIComponent(url.pathname);

    if (pathname === "/") {
      const html = await readFile(landingPath, "utf8");
      res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
      res.end(html.replaceAll("{{WHATSAPP_URL}}", buildLandingWhatsAppUrl(process.env)));
      return;
    }

    if (pathname === "/login") {
      const html = await readFile(loginPath, "utf8");
      res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
      res.end(
        html
          .replaceAll("{{WHATSAPP_NUMBER}}", whatsAppDigits)
          .replaceAll("{{WHATSAPP_CONFIGURED}}", whatsAppDigits ? "true" : "false")
      );
      return;
    }

    if (pathname === "/landing" || pathname === "/landing/") {
      res.writeHead(302, { Location: "/" });
      res.end();
      return;
    }

    if (pathname.startsWith("/landing/")) {
      res.writeHead(302, { Location: pathname.replace(/^\/landing/, "") || "/" });
      res.end();
      return;
    }

    const safePath = pathname.replace(/^\/+/, "");
    const filePath = join(siteDir, safePath);
    if (!filePath.startsWith(siteDir)) {
      res.writeHead(403).end("Forbidden");
      return;
    }

    const ext = extname(filePath).toLowerCase();
    const type = mime[ext];
    if (!type) {
      res.writeHead(404).end("Not found");
      return;
    }

    await serveFile(filePath, type, res);
  } catch {
    res.writeHead(404).end("Not found");
  }
});

whatsAppDigits = await loadWhatsAppDigits();
server.listen(port, host, () => {
  console.log(`Landing preview: http://${host}:${port}/`);
  console.log(`Login preview:   http://${host}:${port}/login`);
  if (!whatsAppDigits) {
    console.warn(
      "Warning: WhatsApp number not configured. Set LANDING_WHATSAPP_NUMBER or LANDING_WHATSAPP_URL in .env."
    );
  } else {
    console.log(`WhatsApp digits: ${whatsAppDigits}`);
  }
});
