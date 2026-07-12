# web/ — dock build source (not a separate site)

This folder is a **build-only** step for the animated section dock on the static landing page. Users never visit a React app here.

## How it works

```text
web/src/mount-dock.tsx  →  npm run build  →  public/dock/dock.js + dock.css
                                                      ↓
api/landing.html loads /dock/dock.js and mounts #iwulo-dock-root
```

The live landing remains [`api/landing.html`](../api/landing.html) + [`public/`](../public/) assets, served by [`api/index.ts`](../api/index.ts) on Vercel.

## Commands

From repo root:

```bash
npm run build:web      # build island → public/dock/
npm run serve:landing  # preview full landing at http://127.0.0.1:4173
```

From `web/` (optional — dock component dev only):

```bash
npm run dev            # preview shell on :5173 (not the production landing)
```

Always run `npm run build:web` before deploying or serving the landing locally so `/dock/dock.js` exists.

## shadcn structure

| Path | Purpose |
|------|---------|
| `src/components/ui/dock.tsx` | Base Dock primitive |
| `src/components/iwulo-menu-dock.tsx` | iwulo section menu (top, all screen sizes) |
| `src/lib/utils.ts` | `cn()` helper for shadcn |

Add more UI via shadcn CLI from `web/`:

```bash
npx shadcn@latest add button
```

## WhatsApp URL

The landing server injects `data-whatsapp-url` on `#iwulo-dock-root` from `LANDING_WHATSAPP_URL` / `LANDING_WHATSAPP_NUMBER` (same as `{{WHATSAPP_URL}}` in HTML).

## Vercel

[`vercel.json`](../vercel.json) runs `npm run build:web` on deploy so `public/dock/` is generated before the site goes live.
