# LagosMart — WhatsApp Supermarket (iwulo port)

Original LagosMart spec, implemented in iwulo as TypeScript using WhatsApp Cloud API, Paystack, and Prisma.

## Features

- WhatsApp chatbot — browse, search, cart, checkout
- CSV-based inventory by category and floor
- In-chat cart — reply `3x2` to add 2 of item #3
- Paystack payments — wallet or payment link + webhook
- Auto pickup QR — 6-char code + QR PNG sent on WhatsApp after payment
- Staff verification — pickup page with PIN-protected mark picked up
- Public catalog API
- Demo mode — runs without live Paystack

## iwulo mapping

| Original (Python) | iwulo |
|---|---|
| `bot.py` | `src/bot/supermarket-router.ts` |
| `models.py` | Prisma `SupermarketProduct`, `SupermarketCartItem`, `SupermarketOrder` |
| `data/inventory.csv` | `data/supermarket-inventory.csv` |
| `routes.py` pickup/API | `src/routes/supermarket-api.ts`, `supermarket-pickup.ts` |

## Example conversation

```
Customer: hi
Bot:      Welcome! 1 Browse  2 Search  3 Cart  4 Pay  5 Help
Customer: 2
Bot:      Type item name:
Customer: rice
Bot:      1. Golden Penny Rice 5kg - ₦9,500/bag · Pantry 2nd Fl
Customer: 1x2
Bot:      Added Golden Penny Rice × 2. Cart total: ₦19,000
Customer: 4
Bot:      Pay securely via Paystack...
```

## CSV format

```csv
category,floor,name,unit,price,stock,image
Produce,Ground,Fresh Tomatoes (basket),basket,1800,50,🍅
Pantry,2nd Fl,Golden Penny Rice (5kg),bag,9500,40,🍚
```

Price is in naira (converted to kobo in DB). Import: `npm run import:supermarket`.

## HTTP API

| Method | Route | Purpose |
|---|---|---|
| GET | `/api/supermarket/products?q=&category=` | JSON product search |
| GET | `/api/supermarket/categories` | JSON section list |
| GET | `/api/supermarket/orders/:code` | JSON order status |
| GET | `/pickup/:code` | Pickup page with QR |
| POST | `/pickup/:code/scan` | Staff PIN → mark picked up |
| GET | `/pickup/:code/qr.png` | QR PNG for WhatsApp |

## Environment

```
SUPERMARKET_ENABLED=true
SUPERMARKET_DEMO_MODE=false
PICKUP_BASE_URL=https://your-domain.com
STAFF_PICKUP_PIN=1234
```
