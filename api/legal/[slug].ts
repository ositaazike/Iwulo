import { readFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import type { VercelRequest, VercelResponse } from "@vercel/node";

const legalDir = join(dirname(fileURLToPath(import.meta.url)), "../../legal");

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
  <title>${title} — iwulo</title>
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

export default async function handler(req: VercelRequest, res: VercelResponse) {
  const slug = req.query.slug;
  const value = Array.isArray(slug) ? slug[0] : slug;

  const map: Record<string, { file: string; title: string }> = {
    terms: { file: "terms.md", title: "Terms of Service" },
    privacy: { file: "privacy.md", title: "Privacy Policy" },
  };
  const selected = value ? map[value] : undefined;
  if (!selected) {
    res.status(404).send("Not found");
    return;
  }

  const markdown = await readFile(join(legalDir, selected.file), "utf8");
  res.setHeader("content-type", "text/html; charset=utf-8");
  res.status(200).send(markdownToHtml(markdown, selected.title));
}
