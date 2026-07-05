# iwulo — Buy Electricity via WhatsApp Flows (Design Preview)

**Branch:** `feature/whatsapp-flows-electricity-preview`  
**Status:** Wired to bot when `ELECTRICITY_FLOW_ENABLED=true` and `WHATSAPP_ELECTRICITY_FLOW_ID` is set  
**Flow JSON:** [`flows/iwulo-buy-electricity.flow.json`](../../flows/iwulo-buy-electricity.flow.json)  
**Visual mock:** [`electricity-flow-mockup.png`](./electricity-flow-mockup.png)

---

## Enable in production

```bash
npm run publish:electricity-flow   # creates/updates + publishes in Meta, prints flow ID
```

Then set on Railway (`iwulo-api`):

```
ELECTRICITY_FLOW_ENABLED=true
WHATSAPP_ELECTRICITY_FLOW_ID=<id from script>
```

Redeploy. When users tap **Buy electricity**, they get the Flow form instead of the chat list.

---

## Purpose

Compare today's **chat-based** electricity flow with a **Meta WhatsApp Flow** (structured in-chat form) so you can decide whether to pilot Flows for token purchases.

This branch does **not** change production routing unless `ELECTRICITY_FLOW_ENABLED=true`. With the flag on, menu **Buy electricity** sends the Flow; completion is handled via `nfm_reply` in `src/bot/electricity-flow.ts`.

---

## Current flow (what iwulo runs today)

Implemented in [`src/bot/router.ts`](../../src/bot/router.ts) — **7 chat steps**, many separate messages:

```mermaid
flowchart TD
  Menu[Main menu: Buy electricity]
  Disco[WhatsApp list: 11 DISCOs]
  MeterType[Buttons: Prepaid / Postpaid]
  MeterNum[User types meter number]
  Verify[VTpass verify + confirm name]
  Amount[Presets or custom amount]
  Review[Order summary + Pay wallet / link / transfer]
  Token[Payment webhook → vend token]

  Menu --> Disco --> MeterType --> MeterNum --> Verify --> Amount --> Review --> Token
```

**Strengths:** Already live; AI/voice can jump in; works on WhatsApp Web.  
**Friction:** Long thread; user scrolls back to read context; each step waits for a new message.

---

## Proposed WhatsApp Flow (sample)

One **template button** opens a **5-screen form** inside WhatsApp. After submit, user returns to chat for **existing payment** (wallet / Paystack link / bank transfer).

```mermaid
flowchart TD
  subgraph flowScreens [WhatsApp Flow — 5 screens]
    S1[SELECT_DISCO: dropdown]
    S2[METER_TYPE: prepaid / postpaid]
    S3[ENTER_METER: text input]
    S4[SELECT_AMOUNT: presets + custom]
    S5[SUMMARY: confirm]
  end

  subgraph afterSubmit [iwulo after Flow complete — future PR]
    NFM[nfm_reply webhook]
    Verify[VTpass meter verify]
    Pay[showReviewOrder + payment buttons]
    Token[Existing vend path]
  end

  Template[Template: Buy token] --> S1
  S1 --> S2 --> S3 --> S4 --> S5
  S5 -->|complete payload| NFM
  NFM --> Verify --> Pay --> Token
```

### Screen wireframes

**Screen 1 — SELECT_DISCO**

```
┌─────────────────────────────┐
│  Buy electricity            │
│  Step 1 of 5                │
│                             │
│  Electricity company        │
│  ┌─────────────────────┐   │
│  │ Ikeja Electric ▼    │   │
│  └─────────────────────┘   │
│                             │
│              [ Continue ]   │
└─────────────────────────────┘
```

**Screen 2 — METER_TYPE**

```
│  Step 2 of 5                │
│  Meter type                 │
│  ○ Prepaid                  │
│  ○ Postpaid                 │
│              [ Continue ]   │
```

**Screen 3 — ENTER_METER**

```
│  Step 3 of 5                │
│  Meter number               │
│  ┌─────────────────────┐   │
│  │ 45012345678         │   │
│  └─────────────────────┘   │
│  Verified with your DISCO   │
│              [ Continue ]   │
```

**Screen 4 — SELECT_AMOUNT**

```
│  Step 4 of 5                │
│  ○ ₦1,000  ○ ₦2,000         │
│  ○ ₦5,000  ○ ₦10,000        │
│  Other amount (₦): [____]   │
│              [ Continue ]   │
```

**Screen 5 — SUMMARY (terminal)**

```
│  Confirm your order         │
│  DISCO: IKEDC               │
│  Type: Prepaid              │
│  Meter: 45012345678         │
│  Amount: ₦5,000             │
│  Name: verified on confirm  │
│                             │
│        [ Confirm order ]    │
└─────────────────────────────┘
```

After **Confirm order**, the Flow closes and the bot sends the normal payment step (same as today’s review screen).

---

## Side-by-side comparison

| | Chat bot (today) | WhatsApp Flow (sample) |
|--|------------------|------------------------|
| **UX** | Many messages | One structured form |
| **DISCO** | WhatsApp list (11 rows) | Dropdown in Flow |
| **Meter verify** | Before amount (VTpass) | After Flow submit in v1; live in Flow in v2 |
| **Payment** | Wallet / link / transfer buttons | Same — after Flow completes |
| **AI / voice mid-flow** | Yes | No — fixed screens |
| **WhatsApp Web** | Works | Flows mobile-only |
| **Meta requirements** | Cloud API | + Business verification, published Flow, approved template |
| **Dev to ship** | Done | Template + `nfm_reply` handler + QA |

---

## v1 vs v2 (meter verification)

| Version | Meter verify | Complexity |
|---------|--------------|--------------|
| **v1 (this sample)** | VTpass verify **after** Flow `complete`, before payment | Low — reuses existing verify |
| **v2 (optional)** | Flow **data endpoint** calls iwulo during Screen 3→4; summary shows real customer name | Medium — new `/flows/electricity` route |

---

## What is in this branch

| Asset | Description |
|-------|-------------|
| [`flows/iwulo-buy-electricity.flow.json`](../../flows/iwulo-buy-electricity.flow.json) | Draft Flow JSON v6.0 — paste into Meta Flow Playground |
| [`flows/README.md`](../../flows/README.md) | Preview + publish checklist |
| This doc | Design rationale |
| `electricity-flow-mockup.png` | 5-screen visual strip |

## What is NOT in this branch

- No changes to [`src/bot/router.ts`](../../src/bot/router.ts) electricity handlers
- No `nfm_reply` parsing in [`src/services/whatsapp.ts`](../../src/services/whatsapp.ts)
- No utility template in Meta Business Manager
- No feature flag in production

---

## If you approve — next PR checklist

1. Parse `interactive.nfm_reply` in webhook; map payload → `SessionContext`
2. Call existing VTpass verify + `showReviewOrder`
3. Create utility template with Flow button (`flows/iwulo-buy-electricity`)
4. Env: `ELECTRICITY_FLOW_ENABLED=true`
5. Keep chat flow as fallback when Flow unsupported (Web, old app versions)

---

## References

- [WhatsApp Flows overview](https://developers.facebook.com/docs/whatsapp/flows/)
- [Flow JSON reference](https://developers.facebook.com/docs/whatsapp/flows/reference/flowjson/)
- [Flow Playground](https://developers.facebook.com/docs/whatsapp/flows/playground)
- iwulo DISCOs: [`src/constants/discos.ts`](../../src/constants/discos.ts)
