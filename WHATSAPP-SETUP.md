# WhatsApp Setup — Step by Step

Do these in order. Pause after each step and update `.env` before moving on.

---

## Part 1: Meta Developer Account (10 min)

### Step 1 — Create a Meta developer account

1. Open [https://developers.facebook.com](https://developers.facebook.com)
2. Log in with your Facebook account
3. If prompted, complete **developer registration** (accept terms, verify email/phone)

### Step 2 — Create an app

1. Click **My Apps** (top right) → **Create App**
2. Use case: **Other**
3. App type: **Business**
4. App name: `GetPower` (or any name)
5. Contact email: your email
6. Click **Create app**

### Step 3 — Add WhatsApp product

1. In your new app dashboard, find **WhatsApp** and click **Set up**
2. You'll land on **WhatsApp → API Setup**

---

## Part 2: Get credentials (5 min)

On the **API Setup** page you'll see:

### A) Temporary access token

- Meta gives a **24-hour test token** — fine for first tests
- Click **Generate** or copy the token shown
- Paste into `.env`:
  ```env
  WHATSAPP_TOKEN=EAAxxxxxxxx...
  ```

### B) Phone number ID

- Listed under **From** / test phone number section
- A long numeric ID (NOT the phone number itself)
- Paste into `.env`:
  ```env
  WHATSAPP_PHONE_NUMBER_ID=123456789012345
  ```

### C) Verify token (you choose this)

- Pick any secret string — Meta doesn't generate this, **you** do
- Must match exactly in `.env` and Meta webhook config
- Recommended:
  ```env
  WHATSAPP_VERIFY_TOKEN=getpower_verify_2026
  ```

### D) Add your phone as a test recipient

Still on API Setup:

1. Find **To** / **Send messages to** section
2. Click **Manage phone number list** or **Add recipient**
3. Add **your personal WhatsApp number** (with country code, e.g. `2348012345678`)
4. Meta sends a code to WhatsApp — enter it to verify

> Without this, you can only send messages **to** numbers you've registered as test recipients.

---

## Part 3: Local server + ngrok (10 min)

Meta must reach your bot over **HTTPS**. Your laptop needs a tunnel.

### Step 4 — Install ngrok (if needed)

1. Download: [https://ngrok.com/download](https://ngrok.com/download)
2. Install and sign up for a free account
3. Run the auth command ngrok gives you (one-time):
   ```powershell
   ngrok config add-authtoken YOUR_NGROK_TOKEN
   ```

### Step 5 — Start GetPower

**Terminal 1:**
```powershell
cd c:\Users\osita.azike\Music\GetPower
npm run dev
```

You should see: `GetPower server running on port 3000`

Test locally: open [http://localhost:3000/health](http://localhost:3000/health) — should show `"status":"ok"`

### Step 6 — Start ngrok

**Terminal 2:**
```powershell
ngrok http 3000
```

Copy the **Forwarding** HTTPS URL, e.g.:
```
https://abc123.ngrok-free.app
```

Your webhook URL will be:
```
https://abc123.ngrok-free.app/webhooks/whatsapp
```

---

## Part 4: Configure webhook in Meta (5 min)

### Step 7 — Register webhook

1. Meta app → **WhatsApp** → **Configuration** (left menu)
2. Under **Webhook**, click **Edit**
3. **Callback URL:** `https://YOUR-NGROK-URL/webhooks/whatsapp`
4. **Verify token:** `getpower_verify_2026` (same as `.env`)
5. Click **Verify and save**

**If verification fails:**

| Symptom | Fix |
|---------|-----|
| Could not verify | Is `npm run dev` running? Is ngrok running? |
| 403 Forbidden | `WHATSAPP_VERIFY_TOKEN` in `.env` must match Meta exactly |
| Timeout | ngrok URL may have changed — restart ngrok and update Meta |

### Step 8 — Subscribe to messages

On the same **Configuration** page:

1. Click **Manage** next to Webhook fields
2. Subscribe to: **`messages`**
3. Save

---

## Part 5: Test (2 min)

### Step 9 — Send a test message

1. Open WhatsApp on your phone
2. Message the **Meta test business number** shown in API Setup (or your connected business number)
3. Send: `hi`

**Expected:** Welcome menu with *Buy Electricity*, *Check Balance*, *Fund Wallet* buttons.

### Step 10 — Verify credentials

```powershell
npm run setup:check
```

WhatsApp lines should show ✓.

Or run the dedicated test:
```powershell
npm run test:whatsapp
```

---

## Quick reference — your `.env` WhatsApp section

```env
WHATSAPP_TOKEN=EAA...           # From Meta API Setup
WHATSAPP_PHONE_NUMBER_ID=...    # Numeric ID from API Setup
WHATSAPP_VERIFY_TOKEN=getpower_verify_2026
WHATSAPP_APP_SECRET=            # Optional (App Settings → Basic)
```

---

## After 24 hours (temporary token expires)

For ongoing use, create a **System User** permanent token:

1. [business.facebook.com](https://business.facebook.com) → **Business Settings**
2. **Users** → **System Users** → **Add**
3. Assign your app + **WhatsApp Business Account**
4. Generate token with `whatsapp_business_messaging` permission
5. Replace `WHATSAPP_TOKEN` in `.env`

---

## Troubleshooting

**Bot doesn't reply**
- Check Terminal 1 for errors
- Confirm webhook subscribed to `messages`
- Confirm your number is in the test recipient list

**"Something went wrong" in bot**
- VTpass/Paystack still placeholders — menu should still work for `hi` and `help`

**ngrok URL changed**
- Free ngrok URLs change on restart — update Meta webhook URL each time
