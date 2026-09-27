# Railway production deployment — Iwulo

Target shape:

- Railway project: `iwulo`
- Persistent API service: `iwulo-api`
- Source: GitHub `ositaazike/Iwulo`, branch `main`
- Build: root `Dockerfile`
- Database: managed Railway PostgreSQL in the same project
- Public health endpoint: `/health`
- Deployment readiness endpoint: `/ready` (includes PostgreSQL connectivity)
- Public domain: Railway HTTPS domain; assign it to `PUBLIC_BASE_URL` after generation

## Required server secrets / variables

Do not commit values. Configure these in Railway Variables or reference the Postgres service.

```env
DATABASE_URL=${{Postgres.DATABASE_URL}}
NODE_ENV=production
WHATSAPP_TOKEN=...
WHATSAPP_PHONE_NUMBER_ID=...
WHATSAPP_VERIFY_TOKEN=...
WHATSAPP_APP_SECRET=...
PII_HASH_SECRET=...

VTPASS_API_KEY=...
VTPASS_PUBLIC_KEY=...
VTPASS_SANDBOX=true

PAYMENTS_MENU_ENABLED=true
CIRCLE_PAYMENTS_ENABLED=false
COLLECT_CAMPAIGN_PAYMENTS_ENABLED=true
PAYMENT_PROVIDER=auto
PAYMENT_PROVIDER_ORDER=monnify,fincra,paystack
PAYMENT_PROVIDER_FAILURE_THRESHOLD=3
PAYMENT_PROVIDER_COOLDOWN_SECONDS=300

# Configure only the providers actually available to this environment.
MONNIFY_API_KEY=...
MONNIFY_SECRET_KEY=...
MONNIFY_CONTRACT_CODE=...
MONNIFY_SANDBOX=true

FINCRA_PUBLIC_KEY=...
FINCRA_SECRET_KEY=...
FINCRA_WEBHOOK_SECRET=...
FINCRA_BUSINESS_ID=...
FINCRA_SANDBOX=true

PAYSTACK_SECRET_KEY=sk_test_...
PAYSTACK_WEBHOOK_SECRET=...

PUBLIC_BASE_URL=https://<railway-domain>
WEBHOOK_CALLBACK_URL=https://<railway-domain>/webhooks/whatsapp
```

`PII_HASH_SECRET` must be an independent random secret of at least 32 characters. Do not reuse a provider key.

## Railway service settings

- Healthcheck path: `/ready`
- GitHub branch: `main`
- Service type: persistent service (do not enable sleep/serverless for the bot API)
- Source: root repository; Railway should detect `Dockerfile`
- Restart policy: On Failure at minimum; Always is acceptable on a paid plan
- Public networking: generate an HTTPS Railway domain after the first healthy deployment

## Webhooks after the domain is healthy

- Meta WhatsApp callback: `https://<domain>/webhooks/whatsapp`
- Paystack: `https://<domain>/webhooks/paystack`
- Monnify: `https://<domain>/webhooks/monnify`
- Fincra: `https://<domain>/webhooks/fincra`
- Quidax (only if enabled): `https://<domain>/webhooks/quidax`

Never point provider webhooks to a deployment until `/ready` is returning `200` and sandbox payment reconciliation has passed.

## Release sequence

1. Provision PostgreSQL.
2. Create `iwulo-api` from GitHub `main`.
3. Add/reference required variables and secrets.
4. Configure `/ready` as the deployment healthcheck.
5. Deploy and confirm `/health` and `/ready` return `200`.
6. Generate the public Railway domain and set `PUBLIC_BASE_URL`.
7. Redeploy so generated links use the final domain.
8. Point Meta/payment-provider sandbox webhooks to the new domain.
9. Run WhatsApp → payment → webhook → wallet/bill → ledger smoke tests.
10. Keep all money rails in sandbox/test until reconciliation is verified.
