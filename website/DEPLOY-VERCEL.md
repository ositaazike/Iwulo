# Deploy iwulo Website to Vercel

From repository root:

```bash
vercel
vercel --prod
```

If Vercel CLI is not installed globally:

```bash
npx --yes vercel@latest
npx --yes vercel@latest --prod
```

Set environment variables in Vercel project settings:

- `LANDING_WHATSAPP_URL` (preferred), or
- `LANDING_WHATSAPP_NUMBER`
