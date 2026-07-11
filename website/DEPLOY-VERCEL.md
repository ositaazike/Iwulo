# Deploy iwulo Website to Vercel

Production project: **iwulo** → https://iwulo.vercel.app

## GitHub auto-deploy (recommended)

1. Grant Vercel access to the private **ositaazike/Iwulo** repo:
   GitHub → Settings → Integrations → Vercel → Configure → select **Iwulo**
2. In Vercel: **iwulo** → Settings → Git → Connect **ositaazike/Iwulo**, production branch **main**
3. Push to `main` triggers a production deploy

Or connect from the repo root:

```bash
npx vercel git connect https://github.com/ositaazike/Iwulo
```

## CLI deploy (manual)

From repository root:

```bash
npx vercel deploy --prod --yes
```

## Environment variables

Set in Vercel project **iwulo** → Settings → Environment Variables:

- `LANDING_WHATSAPP_URL` (preferred), or
- `LANDING_WHATSAPP_NUMBER` (e.g. `15556597364`)

## Other settings

- **Deployment Protection**: SSO off (public landing page)
- **Node.js**: 20.x or later (`engines.node` in `package.json`)
