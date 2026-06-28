import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import type { FastifyInstance } from "fastify";

const legalDir = join(dirname(fileURLToPath(import.meta.url)), "../../legal");

function loadLegal(filename: string): string {
  return readFileSync(join(legalDir, filename), "utf8");
}

function markdownToHtml(markdown: string, title: string): string {
  const body = markdown
    .replace(/^# (.+)$/gm, "<h1>$1</h1>")
    .replace(/^## (.+)$/gm, "<h2>$1</h2>")
    .replace(/^### (.+)$/gm, "<h3>$1</h3>")
    .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
    .replace(/\[(.+?)\]\((.+?)\)/g, '<a href="$2">$1</a>')
    .replace(/^- (.+)$/gm, "<li>$1</li>")
    .replace(/(<li>[\s\S]*?<\/li>)+/g, (block) => `<ul>${block}</ul>`)
    .split("\n\n")
    .map((block) => {
      const trimmed = block.trim();
      if (!trimmed || trimmed.startsWith("<")) return trimmed;
      return `<p>${trimmed.replace(/\n/g, "<br/>")}</p>`;
    })
    .join("\n");

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${title} — GetPower</title>
  <style>
    body { font-family: system-ui, sans-serif; max-width: 720px; margin: 2rem auto; padding: 0 1rem; line-height: 1.6; color: #111; }
    h1 { font-size: 1.5rem; }
    h2 { font-size: 1.15rem; margin-top: 1.5rem; }
    a { color: #0a7; }
    .notice { background: #f5f5f5; padding: 0.75rem 1rem; border-radius: 8px; font-size: 0.9rem; }
  </style>
</head>
<body>
  <p class="notice">Draft for review — have a qualified Nigerian lawyer approve before going live.</p>
  ${body}
</body>
</html>`;
}

export async function registerLegalRoutes(app: FastifyInstance): Promise<void> {
  app.get("/legal/terms", async (_request, reply) => {
    const md = loadLegal("terms.md");
    return reply.type("text/html").send(markdownToHtml(md, "Terms of Service"));
  });

  app.get("/legal/privacy", async (_request, reply) => {
    const md = loadLegal("privacy.md");
    return reply.type("text/html").send(markdownToHtml(md, "Privacy Policy"));
  });
}
