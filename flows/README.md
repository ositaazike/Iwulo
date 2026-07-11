# iwulo WhatsApp Flows (preview)

Design-only samples for evaluating [Meta WhatsApp Flows](https://developers.facebook.com/docs/whatsapp/flows/) against iwulo's chat bot.

## Files

| File | Flow |
|------|------|
| [`iwulo-buy-electricity.flow.json`](./iwulo-buy-electricity.flow.json) | Buy electricity — 5 screens (DISCO → meter type → meter → amount → confirm) |

Design doc: [`docs/whatsapp-flows/ELECTRICITY-FLOW-DESIGN.md`](../docs/whatsapp-flows/ELECTRICITY-FLOW-DESIGN.md)

## Preview in Meta (no code deploy needed)

1. Log in to [Meta Business Suite](https://business.facebook.com) → **WhatsApp Manager** → your WABA
2. Go to **Account tools** → **Flows**
3. Click **Create flow** → name it `iwulo-buy-electricity-preview`
4. Open the **Flow JSON** editor (or Builder → import JSON)
5. Paste contents of `iwulo-buy-electricity.flow.json`
6. Click **Preview** — walk through all 5 screens on a simulated phone

Alternatively use the [Flow Playground](https://developers.facebook.com/docs/whatsapp/flows/playground).

## Flow JSON version

- **Version:** 6.0
- **Routing:** Static (no data endpoint) — meter verify happens in iwulo **after** Flow complete in a future integration PR
- **DISCO list:** Matches [`src/constants/discos.ts`](../src/constants/discos.ts) (11 DISCOs)

## Complete payload (what iwulo would receive)

When the user taps **Confirm order**, Meta sends `nfm_reply` with roughly:

```json
{
  "disco_id": "ikedc",
  "meter_type": "prepaid",
  "meter_number": "45012345678",
  "amount_preset": "5000",
  "amount_custom": ""
}
```

Future handler maps `disco_id` → `serviceId`, resolves amount from preset or custom, runs VTpass verify, then `showReviewOrder`.

## Publish checklist (production)

- [x] `nfm_reply` handler in iwulo webhook (`src/bot/electricity-flow.ts`)
- [x] Feature flag `ELECTRICITY_FLOW_ENABLED=true`
- [ ] Run `npm run publish:electricity-flow` (or publish manually in WhatsApp Manager)
- [ ] Set `WHATSAPP_ELECTRICITY_FLOW_ID` on Railway
- [ ] Business verification complete in Meta (required for some accounts)
- [ ] Test on Android/iOS WhatsApp (Flows do not work on WhatsApp Web)

## Branch

`feature/whatsapp-flows-electricity-preview` — safe to review without affecting production bot.
