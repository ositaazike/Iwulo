# iwulo rebrand — manual migration checklist

Code and docs in this repo use **iwulo** only. Complete these steps outside the repo for a full cutover.

## Local development

1. Rename the project folder to `Music\iwulo`
2. Re-open the folder in Cursor/VS Code
3. Confirm `DATABASE_URL` and paths in your local `.env` still resolve

## GitHub

1. Rename the repository to **iwulo** (Settings → General → Repository name)
2. Update the remote:
   ```powershell
   git remote set-url origin https://github.com/ositaazike/iwulo.git
   git remote -v
   ```

## Paystack (wallet / DVA)

Legacy payer email domains are **no longer accepted** by the app. Before or immediately after deploy:

1. Audit Paystack dedicated virtual accounts for any addresses not ending in `@iwulo.app`
2. Re-provision or migrate users to `@iwulo.app` (see `phoneToBrandEmail` in `src/config/brand.ts`)
3. Verify a test wallet funding webhook matches the user record

## Railway & DNS

1. API service should be **iwulo-api** with hostname `iwulo-api-production.up.railway.app`
2. Set `PUBLIC_BASE_URL` and `WEBHOOK_CALLBACK_URL` to the iwulo API URL
3. Point **iwulo.app** (and www) to the landing/API as planned
4. Retire or redirect any old API or marketing hostnames at your DNS/provider

## Environment variables

Update local and Railway `.env` to use iwulo URLs and tokens, for example:

```env
WHATSAPP_VERIFY_TOKEN=iwulo_verify_2026
WEBHOOK_CALLBACK_URL=https://iwulo-api-production.up.railway.app/webhooks/whatsapp
PUBLIC_BASE_URL=https://iwulo-api-production.up.railway.app
```

If you change `WHATSAPP_VERIFY_TOKEN`, update the same value in Meta Developer Console → WhatsApp → Webhook configuration.

## Verify

```powershell
npm run build
```

Confirm no legacy brand strings remain in tracked source and docs (excluding git history).
