# iwulo — WhatsApp payments

Bills, airtime, data, wallet, and more on WhatsApp. Pay electricity tokens and postpaid bills across all major Nigerian DISCOs including **IBEDC**, **IKEDC**, **EKEDC**, **AEDC**, and more.

## Features

- WhatsApp conversational bot with buttons and lists (no app download)
- All 11 Nigerian DISCOs via VTpass API
- Prepaid token vending and postpaid bill payment
- Meter verification before payment
- Wallet with Paystack Dedicated Virtual Account (fund once, buy with one tap)
- Pay-per-order bank transfer (exact amount, auto-vends on confirmation)
- Transaction history
- Admin alerts on failed vends
- **AI natural-language understanding** — type requests in plain English (optional OpenAI)

## Tech Stack

- Node.js 20 + TypeScript
- Fastify
- PostgreSQL + Prisma
- Meta WhatsApp Cloud API
- VTpass (electricity vending)
- Paystack (payments)
- OpenAI (optional NLU — rule-based fallback included)

## Quick Start

### 1. Prerequisites

- Node.js 20+
- Docker (for local PostgreSQL)
- Meta WhatsApp Business Account + Cloud API credentials
- VTpass reseller account ([vtpass.com](https://vtpass.com))
- Paystack business account with Dedicated Virtual Accounts enabled

### 2. Setup

```bash
# Clone and install
npm install

# Start PostgreSQL
docker compose up -d

# Copy env and fill in credentials
cp .env.example .env

# Push database schema
npm run db:push

# Start dev server
npm run dev
```

### 3. Expose webhooks (development)

Use ngrok or Cloudflare Tunnel:

```bash
ngrok http 3000
```

Set these webhook URLs in your dashboards:

| Service | URL |
|---------|-----|
| WhatsApp | `https://YOUR_DOMAIN/webhooks/whatsapp` |
| Paystack | `https://YOUR_DOMAIN/webhooks/paystack` |

Subscribe WhatsApp webhook to the `messages` field.

### 4. Environment Variables

```env
DATABASE_URL=postgresql://iwulo:iwulo@localhost:5432/iwulo

WHATSAPP_TOKEN=           # Meta Graph API permanent token
WHATSAPP_PHONE_NUMBER_ID= # From WhatsApp > API Setup
WHATSAPP_VERIFY_TOKEN=    # Any secret string you choose
WHATSAPP_APP_SECRET=      # Optional, for signature verification

PAYSTACK_SECRET_KEY=      # sk_test_ or sk_live_
PAYSTACK_WEBHOOK_SECRET=  # Optional, defaults to secret key

VTPASS_API_KEY=
VTPASS_PUBLIC_KEY=
VTPASS_SANDBOX=true       # false for production

PORT=3000
ADMIN_PHONE=              # WhatsApp number for failed-vend alerts

OPENAI_API_KEY=           # Optional — OpenAI NLU
OPENAI_MODEL=gpt-4o-mini
GEMINI_API_KEY=           # Optional — Google Gemini NLU (recommended if you have Gemini)
GEMINI_MODEL=gemini-2.0-flash
AI_PROVIDER=auto          # auto picks Gemini if GEMINI_API_KEY is set, else OpenAI
AI_ENABLED=true           # false = rule-based parsing only
```

**Natural language examples** (works without any API key via rule-based parser):
- `Buy ₦5000 prepaid for IKEDC meter 04212345678`
- `Check my balance` / `Fund wallet` / `Show history`

AI pre-fills the purchase flow; payment still requires tapping Confirm on the order summary.

## Meta WhatsApp Setup

1. Create a [Meta Developer](https://developers.facebook.com) app
2. Add **WhatsApp** product
3. Get a test phone number or connect your business number
4. Generate a permanent access token
5. Configure webhook:
   - Callback URL: `https://YOUR_DOMAIN/webhooks/whatsapp`
   - Verify token: same as `WHATSAPP_VERIFY_TOKEN`
   - Subscribe to: `messages`

## VTpass Setup

1. Register at [vtpass.com](https://vtpass.com)
2. Get API credentials from your dashboard
3. Fund your VTpass wallet (sandbox uses test credentials)
4. Use sandbox URL when `VTPASS_SANDBOX=true`

**Supported DISCOs (service IDs):**

| DISCO | Service ID |
|-------|-----------|
| IKEDC | `ikeja-electric` |
| IBEDC | `ibadan-electric` |
| EKEDC | `eko-electric` |
| AEDC | `abuja-electric` |
| BEDC | `benin-electric` |
| EEDC | `enugu-electric` |
| JED | `jos-electric` |
| KAEDCO | `kaduna-electric` |
| KEDCO | `kano-electric` |
| PHED | `portharcourt-electric` |
| YEDC | `yola-electric` |

## Paystack Setup

1. Register at [paystack.com](https://paystack.com)
2. Complete business verification
3. Enable **Dedicated Virtual Accounts** in Settings
4. Set webhook URL to `https://YOUR_DOMAIN/webhooks/paystack`
5. Subscribe to `charge.success` events

## User Flow

```
Welcome → Buy Electricity → Select DISCO → Prepaid/Postpaid
→ Enter meter → Verify name → Select amount → Confirm
→ Pay from wallet OR bank transfer → Token/receipt delivered
```

## Sandbox Test Checklist

- [ ] `GET /health` returns `{ status: "ok" }`
- [ ] WhatsApp webhook verification succeeds (Meta dashboard shows green check)
- [ ] Send "hi" to bot → receive welcome menu with buttons
- [ ] Select IKEDC → prepaid → enter sandbox test meter → name returned
- [ ] Select IBEDC → same flow works
- [ ] Complete purchase via bank transfer → token delivered in chat
- [ ] Fund wallet via DVA → balance updates → wallet purchase works
- [ ] Postpaid flow returns payment confirmation
- [ ] History shows recent transactions
- [ ] Failed vend triggers admin alert (if `ADMIN_PHONE` set)

## Deployment

Deploy to Railway, Render, or Fly.io with managed PostgreSQL:

```bash
npm run build
npm start
```

Ensure `DATABASE_URL` and all API keys are set as environment variables.

## Project Structure

```
src/
├── index.ts              # Server entry
├── config/env.ts         # Environment validation
├── webhooks/             # WhatsApp + Paystack webhooks
├── bot/router.ts         # Conversation state machine
├── services/             # WhatsApp, VTpass, Paystack, electricity
├── db/                   # Prisma client + session helpers
└── constants/discos.ts   # DISCO mappings
```

## Rebrand / infrastructure

If you are migrating from an older project name or hostname, see [docs/REBRAND-MIGRATION.md](docs/REBRAND-MIGRATION.md).

## License

MIT
