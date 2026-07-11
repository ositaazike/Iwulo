# Monnify integration (iwulo)

iwulo supports **Paystack** (default) and **Monnify** as payment rails via `PAYMENT_PROVIDER`.

## When to use Monnify

| Feature | Monnify support |
|---------|-----------------|
| Wallet funding (reserved account) | Yes — requires customer BVN at account creation |
| Pay-per-order checkout link | Yes |
| One-time bank transfer | Yes — dynamic virtual account per transaction |
| Merchant QR collection | Checkout-URL QR only (no native Visa QR) |
| Airtime-sell bank payout | Yes — requires disbursement activation |
| KYC BVN lookup | Paystack still used for KYC in v1 |

**Do not use** Monnify Wallet API for iwulo — iwulo keeps balances in PostgreSQL (`walletBalanceKobo`). Monnify **Customer Reserved Account** is the correct product (same model as Paystack DVA).

## Environment variables

```env
PAYMENT_PROVIDER=auto          # auto | paystack | monnify
MONNIFY_API_KEY=
MONNIFY_SECRET_KEY=
MONNIFY_CONTRACT_CODE=
MONNIFY_SANDBOX=true           # false for production
```

`auto` uses Paystack when `PAYSTACK_SECRET_KEY` is set; otherwise Monnify if configured.

## Sandbox setup

1. Sign up at [Monnify](https://monnify.com) and open **Developer** settings
2. Copy sandbox **API Key**, **Secret Key**, and **Contract Code**
3. Add to `.env` and run:

```powershell
npm run test:monnify
```

4. Complete test transfers via **Monnify Payment Simulator** in the dashboard (real bank transfers do not work in sandbox)

Docs: [Customer Reserved Account](https://developers.monnify.com/docs/collections/customer-reserved-account)

## Webhooks

Register in Monnify dashboard → Developer → Webhook URLs:

| Event | URL |
|-------|-----|
| Transaction Completion | `https://YOUR_DOMAIN/webhooks/monnify` |

Webhook signature: `monnify-signature` header — HMAC-SHA512 of raw body with `MONNIFY_SECRET_KEY`.

## Disbursements (airtime-sell bank payouts)

Before using Monnify for outbound transfers:

1. Email **support@monnify.com** to request disbursement API activation
2. Whitelist your server **static IP** (Railway egress IP) — required for security
3. Register **Disbursement** webhook URL: `https://YOUR_DOMAIN/webhooks/monnify`
4. If MFA is enabled on your Monnify account, transfers may require OTP authorization via email

Docs: [Single Transfers](https://developers.monnify.com/docs/disbursements/single-transfers) · [Going Live](https://developers.monnify.com/docs/live)

## QR collection decision

- **Paystack:** native Visa QR in production (`visa_qr` channel)
- **Monnify:** checkout URL encoded as QR PNG (`checkout_link` channel) — payer scans → Monnify hosted checkout

Set `PAYMENT_PROVIDER=paystack` if Visa QR scan-to-pay is required for merchant collection.

## Production cutover

1. Replace sandbox keys with live keys and set `MONNIFY_SANDBOX=false`
2. Base URL switches to `https://api.monnify.com` automatically
3. Set `PAYMENT_PROVIDER=monnify` on Railway if fully switching wallet funding
4. Existing Paystack DVA users keep their accounts until re-provisioned on Monnify
