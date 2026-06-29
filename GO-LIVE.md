# GetPower Go-Live Setup Guide

Complete this checklist in order. Each step tells you exactly what to get, where to paste it, and how to verify.

---

## Overview

```
Customer (WhatsApp)
       ↓
Meta Cloud API  →  YOUR_SERVER/webhooks/whatsapp
       ↓
GetPower Bot (Node.js)
       ↓
VTpass (electricity) + Paystack (payments)
       ↓
PostgreSQL (users, wallet, transactions)
```

You need a **public HTTPS URL** so Meta and Paystack can reach your server.

---

## Step 0: Local prerequisites

### Install & start database

```powershell
cd c:\Users\osita.azike\Music\GetPower
docker compose up -d
npm run db:push
```

GetPower uses port **5433** on your machine (not 5432) to avoid conflicting with an existing local PostgreSQL install.

Your `DATABASE_URL` should be:
`postgresql://getpower:getpower@localhost:5433/getpower`

### Verify everything

```powershell
npm run setup:check
```

Fix any ✗ items before continuing.

---

## Step 1: VTpass (electricity vending)

VTpass sells electricity tokens on your behalf. You need a **reseller account** with a funded wallet.

### Sign up

1. Go to [https://vtpass.com](https://vtpass.com) → Register
2. Complete KYC / account verification
3. For testing, request **sandbox credentials** from VTpass support or use sandbox mode in dashboard

### Get API keys

1. Log in → **API** or **Developer** section
2. Copy:
   - **API Key**
   - **Public Key**

### Update `.env`

```env
VTPASS_API_KEY=your_api_key_here
VTPASS_PUBLIC_KEY=your_public_key_here
VTPASS_SANDBOX=true
```

Set `VTPASS_SANDBOX=false` only when going fully live with real money.

### Fund your VTpass wallet

- Sandbox: use test balance provided by VTpass
- Live: transfer funds to your VTpass wallet — this is what pays for customer tokens

### Verify

```powershell
npm run setup:check
```

Should show: `✓ VTpass — API key valid (sandbox)`

---

## Step 2: Paystack (customer payments)

Paystack collects money from customers via bank transfer and virtual accounts.

### Sign up

1. Go to [https://paystack.com](https://paystack.com) → Create account
2. Complete **business verification** (required for live payments)
3. For testing, use **Test Mode** keys (start with `sk_test_`)

### Get secret key

1. Dashboard → **Settings** → **API Keys & Webhooks**
2. Copy **Secret Key** (`sk_test_...` for testing)

### Enable Dedicated Virtual Accounts (wallet feature)

1. Dashboard → **Settings** → **Preferences**
2. Enable **Dedicated Virtual Accounts** / **Pay with Transfer**
3. Complete any additional verification Paystack requests

### Update `.env`

```env
PAYSTACK_SECRET_KEY=sk_test_xxxxxxxx
PAYSTACK_WEBHOOK_SECRET=
```

`PAYSTACK_WEBHOOK_SECRET` is optional — if empty, signature verification uses your secret key.

### Verify

```powershell
npm run setup:check
```

Should show: `✓ Paystack — API key valid`

---

## Step 3: Meta WhatsApp Business API

This connects your bot to WhatsApp.

### Create Meta app

1. Go to [https://developers.facebook.com](https://developers.facebook.com)
2. **My Apps** → **Create App** → type: **Business**
3. Add product: **WhatsApp**

### Get credentials

In **WhatsApp → API Setup**:

| `.env` variable | Where to find it |
|-----------------|------------------|
| `WHATSAPP_TOKEN` | Temporary token (24h) or **System User** permanent token |
| `WHATSAPP_PHONE_NUMBER_ID` | Listed under your test/production phone number |
| `WHATSAPP_VERIFY_TOKEN` | **You choose this** — any secret string, e.g. `getpower_verify_2026` |

For a **permanent token** (required for production):

1. **Business Settings** → **System Users** → Create system user
2. Assign WhatsApp assets + `whatsapp_business_messaging` permission
3. Generate token → paste as `WHATSAPP_TOKEN`

### Add a phone number

- **Development:** use Meta's free test number (can message up to 5 registered test numbers)
- **Production:** add your business phone number and complete Meta business verification

### Update `.env`

```env
WHATSAPP_TOKEN=EAAxxxxxxx
WHATSAPP_PHONE_NUMBER_ID=123456789012345
WHATSAPP_VERIFY_TOKEN=getpower_verify_2026
WHATSAPP_APP_SECRET=
```

`WHATSAPP_APP_SECRET` is optional (from App Settings → Basic).

### Register test numbers (development only)

WhatsApp → **API Setup** → **To** field → add your personal WhatsApp number as a test recipient.

---

## Step 4: Expose your server (HTTPS)

Meta and Paystack require a **public HTTPS URL**. Your laptop is not reachable directly.

### Option A — Local testing with ngrok (fastest)

```powershell
# Terminal 1: start the bot
npm run dev

# Terminal 2: expose port 3000
ngrok http 3000
```

Copy the `https://xxxx.ngrok-free.app` URL. Your webhooks become:

| Service | Webhook URL |
|---------|-------------|
| WhatsApp | `https://xxxx.ngrok-free.app/webhooks/whatsapp` |
| Paystack | `https://xxxx.ngrok-free.app/webhooks/paystack` |

> ngrok URL changes each restart on free tier. Update webhooks when it changes.

Install ngrok: [https://ngrok.com/download](https://ngrok.com/download)

### Option B — Production deploy (Railway)

1. Push code to GitHub
2. [https://railway.app](https://railway.app) → New Project → Deploy from GitHub
3. Add **PostgreSQL** plugin → copy `DATABASE_URL` to env vars
4. Add all `.env` variables in Railway dashboard
5. Railway gives you a URL like `https://getpower-production.up.railway.app`

---

## Step 5: Configure webhooks

### WhatsApp webhook

1. Meta Developer → your app → **WhatsApp → Configuration**
2. Click **Edit** on Webhook
3. **Callback URL:** `https://YOUR_DOMAIN/webhooks/whatsapp`
4. **Verify token:** same as `WHATSAPP_VERIFY_TOKEN` in `.env`
5. Click **Verify and Save**
6. Subscribe to webhook field: **`messages`**

If verification fails:
- Server must be running (`npm run dev`)
- ngrok must be active
- `WHATSAPP_VERIFY_TOKEN` must match exactly

### Paystack webhook

1. Paystack Dashboard → **Settings** → **API Keys & Webhooks**
2. **Webhook URL:** `https://YOUR_DOMAIN/webhooks/paystack`
3. Save

Paystack sends `charge.success` events when customers pay.

---

## Step 6: Start the server

```powershell
npm run dev
```

Health check: open `http://localhost:3000/health` — should return `{"status":"ok"}`.

---

## Step 7: End-to-end test

Run the setup check first:

```powershell
npm run setup:check
```

### Test 1 — WhatsApp bot responds

1. Send **"hi"** to your WhatsApp business/test number
2. Expect: welcome menu with Buy Electricity / Check Balance buttons

### Test 2 — Natural language (AI)

Send: `Buy 1000 naira prepaid for IKEDC meter YOUR_TEST_METER`

Use a **VTpass sandbox test meter number** from their documentation.

### Test 3 — Full purchase (sandbox)

1. Tap **Buy Electricity** → select IKEDC → Prepaid
2. Enter sandbox meter number
3. Confirm customer name shown
4. Select amount → **Pay via Transfer**
5. Transfer exact amount to the Paystack account shown
6. Expect: token delivered in WhatsApp within ~30 seconds

### Test 4 — Wallet funding

1. Tap **Fund Wallet**
2. Transfer any amount to your dedicated virtual account
3. Expect: balance update message

---

## Step 8: Go fully live

When sandbox tests pass:

| Setting | Change |
|---------|--------|
| `VTPASS_SANDBOX` | `false` |
| `PAYSTACK_SECRET_KEY` | Switch to `sk_live_...` |
| WhatsApp | Complete Meta business verification, use production phone number |
| VTpass wallet | Fund with real Naira |
| Deploy | Use Railway/Render with managed Postgres, not ngrok |

---

## Environment variables reference

```env
# Database
DATABASE_URL=postgresql://getpower:getpower@localhost:5432/getpower

# WhatsApp (Meta)
WHATSAPP_TOKEN=
WHATSAPP_PHONE_NUMBER_ID=
WHATSAPP_VERIFY_TOKEN=
WHATSAPP_APP_SECRET=

# Paystack
PAYSTACK_SECRET_KEY=
PAYSTACK_WEBHOOK_SECRET=

# VTpass
VTPASS_API_KEY=
VTPASS_PUBLIC_KEY=
VTPASS_SANDBOX=true

# Server
PORT=3000
ADMIN_PHONE=234XXXXXXXXXX

# Airtime-to-cash buyback (MTN Share & Sell)
AIRTIME_BUY_ENABLED=false
AIRTIME_BUY_MTN_PHONE=
AIRTIME_BUY_MTN_RATE_BPS=8200
AIRTIME_BUY_MIN_KOBO=10000
AIRTIME_BUY_MAX_KOBO=500000
AIRTIME_BUY_DAILY_MAX_KOBO=2000000

# AI (optional)
AI_PROVIDER=auto
GEMINI_API_KEY=
GEMINI_MODEL=gemini-2.0-flash
AI_ENABLED=true
```

`ADMIN_PHONE` = your WhatsApp number (country code, no +) for failed-vend alerts and **airtime sell confirmations** (`confirm SELL_xxx` / `reject SELL_xxx`).

`PUBLIC_BASE_URL` = HTTPS base URL for Terms and Privacy links in onboarding (e.g. `https://getpower-api-production.up.railway.app`). Defaults from `WEBHOOK_CALLBACK_URL` if omitted.

**Legal pages (after deploy):**
- Terms: `{PUBLIC_BASE_URL}/legal/terms`
- Privacy: `{PUBLIC_BASE_URL}/legal/privacy`

Review and customize `legal/terms.md` and `legal/privacy.md` with your lawyer before going live.

---

## Airtime-to-cash buyback (MTN Share & Sell)

Users can sell excess MTN airtime to GetPower via WhatsApp. You verify manually on your collection SIM, then pay them via wallet or Paystack bank transfer.

### Before enabling

1. **Dedicated MTN line** with Share & Sell enabled and a known PIN
2. **Paystack Transfers** enabled on your business account (for bank payout)
3. Users must complete **BVN + bank KYC** before selling

### Environment variables

```env
AIRTIME_BUY_ENABLED=true
AIRTIME_BUY_MTN_PHONE=2348012345678
AIRTIME_BUY_MTN_RATE_BPS=8200
AIRTIME_BUY_MIN_KOBO=10000
AIRTIME_BUY_MAX_KOBO=500000
AIRTIME_BUY_DAILY_MAX_KOBO=2000000
```

| Variable | Example | Purpose |
|----------|---------|---------|
| `AIRTIME_BUY_ENABLED` | `true` | Feature flag |
| `AIRTIME_BUY_MTN_PHONE` | `23480...` | Your MTN collection SIM (international format) |
| `AIRTIME_BUY_MTN_RATE_BPS` | `8200` | Pay 82% of face value (8200 basis points) |
| `AIRTIME_BUY_MIN_KOBO` | `10000` | Minimum ₦100 per sell |
| `AIRTIME_BUY_MAX_KOBO` | `500000` | Maximum ₦5,000 per sell (start conservative) |
| `AIRTIME_BUY_DAILY_MAX_KOBO` | `2000000` | Per-user daily payout cap (₦20,000) |

### User flow

1. **More Options** → **Sell Airtime**
2. Enter face value (e.g. ₦1,000)
3. Choose **GetPower Wallet** or **Bank Account** payout
4. Share & Sell airtime to your collection number (`*321*{number}*{amount}*PIN#`)
5. Tap **I've sent airtime**

### Admin verification

When a user submits, you receive a WhatsApp alert on `ADMIN_PHONE`. Check your collection SIM balance / transfer log, then reply:

```
confirm SELL_GP_xxxxxxxx
reject SELL_GP_xxxxxxxx
```

- **Wallet payout:** instant credit after `confirm`
- **Bank payout:** Paystack transfer initiated; webhook completes or falls back to wallet on failure

### Test checklist

- [ ] Sell with `AIRTIME_BUY_ENABLED=true` and a valid MTN collection number
- [ ] KYC gate blocks unverified users
- [ ] Admin `confirm` credits wallet
- [ ] Admin `reject` notifies user, no payout
- [ ] Bank payout completes via Paystack `transfer.success` webhook

---

## Step 8: Quidax Ramp (Sell crypto → Naira to bank)

GetPower can let verified users sell USDT via Quidax Ramp; NGN is paid to their **KYC-linked bank account** (not the GetPower wallet).

### Partner onboarding (required before live)

1. Apply at [quidax.io/c/ramp](https://www.quidax.io/c/ramp/) and complete merchant KYB
2. Obtain sandbox then production credentials:
   - `x-private-key` → `QUIDAX_RAMP_PRIVATE_KEY`
   - Webhook secret → `QUIDAX_WEBHOOK_SECRET`
3. Register webhook URL in the Quidax dashboard:

```
https://getpower-api-production.up.railway.app/webhooks/quidax
```

### Environment variables (Railway)

| Variable | Example | Notes |
|----------|---------|-------|
| `CRYPTO_OFFRAMP_ENABLED` | `true` | Hides menu when `false` |
| `QUIDAX_RAMP_PRIVATE_KEY` | `sk_...` | From Quidax Ramp dashboard |
| `QUIDAX_WEBHOOK_SECRET` | `whsec_...` | For `x-ramp-signature` verification |
| `QUIDAX_RAMP_BASE_URL` | `https://ramp-be.quidax.io/api/v1/merchants` | Default if omitted |

### User flow

1. Main menu → **Sell crypto** (requires BVN + bank verification)
2. Pick network: BEP20 (BSC) or TRC20 (Tron)
3. Enter USDT amount → confirm quote
4. Send USDT to the deposit address shown (30 min window)
5. Quidax webhook updates status; NGN sent to user's verified bank

Natural language: `sell usdt`, `sell crypto`, `convert crypto to naira`

### Test checklist

- [ ] `CRYPTO_OFFRAMP_ENABLED=true` with sandbox keys on Railway
- [ ] Webhook URL registered in Quidax dashboard
- [ ] KYC-verified user gets deposit address after confirm
- [ ] `sell_transaction.successful` webhook marks transaction complete and notifies user
- [ ] Unverified user blocked with Verify account prompt
- [ ] Duplicate webhook does not double-notify

---

## Step 9: WhatsApp voice notes (unbanked-friendly)

Users can send **voice notes** instead of typing. GetPower downloads the audio from Meta, transcribes it (Gemini or OpenAI Whisper), and routes the text through the same bot flows as typed messages.

### Meta / webhook

No new webhook URL or subscription field is required. Voice notes arrive on the existing **`messages`** webhook as `type: "audio"`.

### Environment variables

| Variable | Example | Notes |
|----------|---------|-------|
| `VOICE_NOTES_ENABLED` | `true` | Master switch |
| `VOICE_STT_PROVIDER` | `auto` | `auto` \| `gemini` \| `openai` |
| `VOICE_MAX_DURATION_SEC` | `120` | Reject longer voice notes |
| `VOICE_CONFIRM_LOW_CONFIDENCE` | `true` | Echo-back before money-moving actions |
| `GEMINI_API_KEY` or `OPENAI_API_KEY` | — | At least one required when enabled |

`auto` uses Gemini when `GEMINI_API_KEY` is set, otherwise Whisper.

### Local test

```powershell
npm run test:voice -- path\to\sample.ogg
```

### Production test checklist

- [ ] Send voice note: _"menu"_ → main menu appears
- [ ] Voice in English/Pidgin routes to correct service
- [ ] Garbled audio → friendly failure, no crash
- [ ] `VOICE_NOTES_ENABLED=false` → polite fallback message
- [ ] Test from Meta **test recipient** numbers only (dev mode)

---

## Troubleshooting

| Problem | Fix |
|---------|-----|
| Webhook verification fails | Server running? ngrok active? Verify token matches `.env`? |
| Bot doesn't reply | Check Meta webhook subscribed to `messages`. Check server logs. |
| "Meter verification failed" | Wrong sandbox meter? VTpass keys wrong? Wallet empty? |
| Payment received, no token | Check Paystack webhook URL. Check server logs for VTpass errors. |
| Gemini 429 quota error | Get `AIzaSy...` key from aistudio.google.com. Bot still works without AI. |
| Database connection failed | `docker compose up -d` then `npm run db:push` |

---

## Quick command reference

```powershell
docker compose up -d          # Start PostgreSQL
npm run db:push               # Create tables
npm run setup:check           # Verify all credentials
npm run dev                   # Start bot (development)
npm run build && npm start    # Start bot (production)
npx tsx scripts/test-gemini.ts  # Test AI parsing
```

---

## Your current status

Run this now to see what's left:

```powershell
npm run setup:check
```

Replace every `placeholder` value in `.env` with real credentials from the steps above.
