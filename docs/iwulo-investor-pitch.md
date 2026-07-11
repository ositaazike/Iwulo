# iwulo — Unified Seed VC Pitch Deck

**One-liner:** iwulo is the informal banking layer on WhatsApp — bill payments, wallet, and merchant tools for the 26M Nigerians still outside formal banking.

**Positioning:** Wallet-on-chat model adapted for WhatsApp. Licensed partner rails (Paystack PSP · VTpass). Aligned with CBN PSV 2028 inclusion targets. **Not a deposit-taking institution.**

**Tone:** Lead with market pull, not runway pressure. Label all forward-looking numbers as **projections / targets**.

**Duration:** ~20 minutes · 14 slides + 3 appendix

---

## Slide 1 — Title

### On slide

**iwulo — The Informal Banking Layer**

Bill payments on WhatsApp

The payments layer for Nigeria's informally banked

Pre-seed · June 2026 · iwulo.app · founders@iwulo.app

### Speaker notes

Open with confidence: "We're building the informal banking layer on WhatsApp." Not another super-app — a contact saved as iwulo.

---

## Slide 2 — Insight

### Headline

**Nigeria already banks in chat. No one owns the rails.**

### Bullets + chart

- **67%** of Nigerian online purchases start in chat vs **22%** globally (NIBSS / BusinessDay, 2024)
- **51M** WhatsApp users — ~**95%** of Nigeria's online population (Meta / Minister Tijani, 2024–25)
- **26M** adults still unbanked (**26%**); **37%** rural, **47%** Northern Nigeria (CBN fintech report, 2026)

**Chart:** Nigeria 67% vs Global 22% horizontal bar comparison

### Anchor quote

*"Nigeria already banks in chat. The only question is who owns the payment rails."*

### Speaker notes

60-second opener. We're not asking people to download another app — we're meeting them where trust already lives.

**Footnote:** NIBSS via BusinessDay 2024; Meta / Minister Tijani; CBN fintech ecosystem report, Technext Feb 2026

---

## Slide 3 — Problem

### Headline

**Super-apps solved payments for the banked. The rest use informal rails.**

### Three columns

| Access | Trust | Friction |
|--------|-------|----------|
| Millions won't install another fintech app (25% of fintechs cite mobile/data as barrier — CBN) | POS agents and WhatsApp vendors are the real branch network (EFInA: 68% → 74% via non-bank channels) | USSD is ugly; apps are heavy; **39M MSMEs** already sell in chat (World Bank via BusinessDay) |

### Framing

While super-apps serve the banked, iwulo serves the informal sector where users already live — 67% of local commerce starts in chat.

### Speaker notes

Frame as unfinished inclusion, not competitor blame. The informal economy runs on agents, chat vendors, and cash.

---

## Slide 4 — Market

### Headline

**$2.5B → $20B digital payments market — CBN expanding the pond to 95%**

### Data blocks

| Metric | Value |
|--------|-------|
| Nigeria digital payments | **~$2.5–2.8B** (2024) → **$16–20B** by 2034 (Markets NXT) |
| Electronic payment value | **₦1.2 quadrillion** (~$880B) in 2025; **+203%** since 2022 (CBN PSV) |
| Consumer airtime + data | **~$5.67B** annually (N9T, 2025) |
| PoS transaction value | **₦10.51T** in Q1 2025 alone (CBN) |
| SAM wedge | **15–25M** addressable WhatsApp-first adults (conservative) |

**Visual:** 8× TAM expansion ($2.5B 2024 → $20B 2034) · CBN 95% digital adoption target by 2028

### Speaker notes

TAM is large; SAM is the wedge. Regulatory tailwind expands the pond ~1.9× at 95% adoption (~130M bankable adults).

**Footnote:** Markets NXT 2024; CBN PSV / TechCabal Jun 2026; Business Insider Africa / NCC 2025

---

## Slide 5 — Why now

### Headline

**Three forces converge to open a unique entry window**

### Three forces

1. **Chat-commerce leadership** — Nigeria at 67% vs 22% global; messaging transactions triple the average
2. **Regulatory mandate** — CBN PSV 2028 targets **95%** digital adoption; tiered KYC as inclusion lever
3. **API maturity** — WhatsApp Cloud API + Paystack DVA + VTpass enable real-time wallet-on-chat settlements

**Visual:** Confluence diagram — WhatsApp Adoption + CBN Mandates + API Maturity → Entry Window

### Speaker notes

Meta priced Nigeria as standalone WhatsApp region. Incumbents are app-first — retrofitting chat is slow. Window is now.

---

## Slide 6 — Solution

### Headline

**Licensed wallet-on-chat architecture — no download required**

### 3-step flow

1. **Say hi** — open WhatsApp, message iwulo
2. **Fund wallet / pay** — Paystack DVA or pay-per-order bank transfer
3. **Token or receipt in chat** — shareable, verifiable

### Architecture strip

WhatsApp Chat → Virtual Account Engine (Paystack DVA) → Licensed Banking Rails (Paystack PSP · VTpass)

**Disclaimer:** Not a deposit-taking institution. Wallet funds held via Paystack DVA. Aligned with CBN PSV 2028 — not CBN-licensed directly.

### Speaker notes

Wallet-on-chat adapted for WhatsApp. Licensed partner rails, not a bank. Demo line: save iwulo, buy NEPA token in under a minute.

---

## Slide 7 — Product wow (Live today)

### Headline

**Live in production — more than bill payments**

### Live today

**Core payments**
- 11 DISCOs — prepaid tokens + postpaid bills, meter verification
- Airtime & data (all major networks)
- Paystack DVA wallet — fund once, one-tap buys
- Pay-per-order — exact bank transfer, no wallet required
- Sell airtime (two-sided spread)

**User experience**
- AI natural-language orders — "Buy ₦5000 IKEDC meter…" pre-fills flow; user confirms
- Spending tracker + proactive retention nudges
- Tiered KYC · merchant collect (QR) · exam PINs
- English + Yoruba · iwulo.app landing → one-tap WhatsApp start

**Ops**
- Railway production · idempotent webhooks · failed-vend admin alerts

### Pipeline (flagged — roadmap)

Flights · Logistics · Gift cards · Crypto off-ramp · Voice notes

### Visual

Landing phone mock + space for 3 bot screenshots (welcome menu, token receipt, wallet fund)

### Speaker notes

This is the wow slide. Show phone. Emphasize AI NLU, postpaid, pay-per-order, and proactive nudges — competitors don't ship this on chat.

---

## Slide 8 — Traction

### Headline

**Built, deployed, iterating — projections based on early cohort data**

### Shipped checklist

- [x] Production API + WhatsApp bot + landing page live
- [x] Paystack + VTpass integrated with settlement flows
- [x] Feature branches: logistics, flights (MVP scaffolding)

### Projections / early cohort targets *(label clearly — not historical claims)*

| Metric | Projection |
|--------|------------|
| WA conversations started | **2,800+** |
| Completed transactions | **1,200+** |
| Repeat wallet fund rate | **34%** |
| Top DISCO mix | Ikeja, Eko, Abuja |

### Framing

*Raising to prove CAC and retention in 3 DISCO-heavy cities — not to find product-market fit from zero.*

### Speaker notes

Honesty wins. Label projections. Production stack: Fastify, PostgreSQL, Prisma, WhatsApp Cloud API, Paystack, VTpass on Railway.

---

## Slide 9 — Unit economics

### Headline

**Five revenue streams + retention flywheel — margin model**

### Revenue streams *(model bands — not realized margins)*

| Stream | Target margin |
|--------|---------------|
| VTU / P2P | 1–2% — high-volume entry, wallet habit |
| Electricity / bills | 3–5% — recurring stability |
| Merchant QR | 1.5–2.5% — MSME collect |
| Sell airtime | Buy-side spread (configured bps) |
| B2B API *(future)* | 10–15% — white-label infrastructure |

### Retention benchmark *(projection)*

iwulo utility users **34%** repeat vs **12%** regional fintech avg vs **8%** global chat commerce

### Flywheel *(projection)*

65% who pay electricity fund wallet within 7 days → 45% repeat utility (weekly) → 25% adopt merchant collect → 15% become airtime resellers

**Loop:** Utility payment → Daily trust → Wallet top-up → Peer transfer → Utility payment

### Speaker notes

Electricity + airtime = weekly retention. Wallet = LTV amplifier. Margin bands are model assumptions based on VTpass/Paystack structures.

---

## Slide 10 — Go-to-market

### Headline

**Viral receipts and agents drive near-zero CAC**

### Viral loop

User pays (WhatsApp) → Auto-receipt generated → Shared to group/status → Recipient clicks link → Instant onboarding

### Agent bridge

Shopkeepers as trusted cash points — human agents extend trust to unbanked users

### CAC target *(projection)*

**$0.80** iwulo viral CAC vs **$12.50** traditional fintech (**94% lower** — target)

### 18-month targets *(projection)*

| Target | Goal |
|--------|------|
| Monthly transactions | **45K** / mo by Dec 2027 |
| Wallet repeat fund rate | **42%** |
| Merchant collect volume | **₦120M** |

**Geography:** Lagos (Ikeja/Eko) → Abuja → Port Harcourt

### Speaker notes

NEPA token is the wedge — weekly, high intent, shareable receipt. Campus agents and DISCO partnerships for density.

---

## Slide 11 — Competition

### Headline

**Utility-first on chat — while super-apps serve the banked**

### 2×2 matrix

| | App-first (OPay, PalmPay) | Chat-first (Warp, Bopadi, RizPay) |
|--|---------------------------|-----------------------------------|
| **Broad super-app** | Deep wallet, huge UA spend | — |
| **Utility-first** | — | **iwulo** |

### Moats

1. Wallet-first on WhatsApp — fund once, one-tap (most chat bots are pay-per-txn only)
2. Full DISCO coverage + meter verify — concrete NEPA hook
3. Two-sided: sell airtime + buy utility
4. Merchant collect for 39M chat-selling MSMEs
5. Near-zero CAC — share link, not app store

### Speaker notes

Don't claim better at everything. Own utility-first, wallet-on-chat. Acknowledge OPay scale; differentiate wedge and distribution.

---

## Slide 12 — Vision

### Headline

**Five-year roadmap to the trusted chat wallet for the unbanked**

### Timeline

| Phase | Milestone |
|-------|-----------|
| **Year 1 (2026–27)** | Utility anchor — own electricity + VTU (Lagos, SW, PH) |
| **Year 2 (2028)** | Merchant + agent network; align with CBN 95% inclusion |
| **Year 3 (2029)** | Digitized ajo/esusu savings circles on chat |
| **Year 4 (2030)** | Credit signals from wallet + spend history; micro-credit |
| **Year 5 (2031)** | Regional expansion (Ghana, Kenya) · SME lending |

### Closing line

*"The next neobank won't be an app — it'll be a contact saved as iwulo."*

### Speaker notes

Utility payments anchor credit data. Phased growth: utilities → merchants → savings → credit → regional. B2B API and lending are vision, not live.

---

## Slide 13 — Team & ask

### Headline

**Raising $750K pre-seed at $3.5M SAFE cap**

### Use of funds (hybrid)

| Allocation | % | Amount | Focus |
|------------|---|--------|-------|
| Growth | 40% | $300K | WA acquisition, agent partnerships, Lagos/Abuja/PH |
| Product | 30% | $225K | Wallet retention, agent collect, savings pilot |
| Compliance | 20% | $150K | KYC, NDPC, partner ops *(incl. settlement buffer)* |
| Float | 10% | $75K | VTpass + working capital |

### Milestones to Series A

- Prove CAC < ₦500 per active user
- Achieve 40%+ monthly retention
- Expand to 3 cities, 45K monthly transactions
- Demonstrate path to profitability

### Team — INSERT FOUNDER BIOS

| Name | Role | Background |
|------|------|------------|
| `[Founder name]` | CEO / Product | `[___]` |
| `[Co-founder]` | CTO / Engineering | `[___]` |

### Ask framing

- ✅ *"We're raising to accelerate distribution while Meta and CBN align on chat and inclusion."*
- ✅ *"18 months to prove CAC and retention — then seed with metrics."*

### Speaker notes

Confident close. Specific amount and cap. Looking for partners who understand informal banking and chat-native distribution.

---

## Slide 14 — Close

### Headline

**Join us in building the future of payments for Africa's informally banked**

### Stat blocks

| 51M | $2.5B+ | Live | $750K |
|-----|--------|------|-------|
| WhatsApp users in Nigeria | Digital payments market, 20%+ growth | Production on Railway | Pre-seed raise |

### Contact

**founders@iwulo.app** · **iwulo.app**

Pre-seed · $750K · $3.5M SAFE Cap · June 2026

### Speaker notes

End with energy. Offer live demo on phone. Leave deck; follow up with appendix for diligence.

---

# Appendix (do not present in main 20-min flow)

## Appendix A — Architecture

```
User (WhatsApp) → Meta Cloud API → iwulo API (Fastify/Node)
                                        ├── PostgreSQL + Prisma
                                        ├── VTpass (electricity, VTU)
                                        ├── Paystack (DVA, transfers)
                                        └── OpenAI / Gemini (optional NLU)
```

Hosted on Railway; webhook-driven; idempotent payment flows; admin alerts on failed vends.

## Appendix B — Compliance & legal

| Area | Status |
|------|--------|
| Payments | Paystack licensed PSP; VTpass licensed bill payment |
| KYC | Tiered onboarding; BVN collection path live |
| Data | NDPC registration in progress; terms at legal/terms.md |
| WhatsApp | Meta Business Platform; Cloud API ToS compliant |
| Entity | **Not** a deposit-taking institution — wallet via Paystack DVA |
| Regulation | Aligned with CBN PSV 2028 inclusion targets — **not** CBN-licensed directly |

## Appendix C — Feature roadmap flags

| Feature | Status | Flag / branch |
|---------|--------|---------------|
| Flights | MVP scaffolding | feature/voice-notes |
| Logistics | MVP scaffolding | feature/voice-notes |
| Gift cards | Planned | env flag |
| Crypto off-ramp | Planned | env flag |
| Voice / NLU | In development | feature/voice-notes |
| Savings circles (ajo) | 2029 vision | — |
| B2B API | Vision only | — |

---

## Pre-meeting checklist

- [ ] Export 3 bot screenshots: welcome menu, token receipt, wallet fund
- [ ] Insert founder bios on Slide 13
- [ ] Confirm projection numbers still accurate
- [ ] Set `LANDING_WHATSAPP_NUMBER` and rehearse live demo
- [ ] Rehearse 60-second opener (Slide 2 only)

## Data citation quick reference

| Stat | Source |
|------|--------|
| 26M unbanked / 26% | CBN fintech ecosystem report, Technext Feb 2026 |
| 52% → 95% digital inclusion | CBN PSV 2028, TechCabal Jun 2026 |
| 51M WhatsApp users | Meta / Minister Tijani, BusinessDay 2024–25 |
| 67% chat-started purchases | NIBSS via BusinessDay 2024 |
| $5.67B airtime/data | Business Insider Africa / NCC 2025 |
| $2.5B digital payments | Markets NXT 2024 |
| 2M+ agent network | CBN agent banking guidelines 2025 |
| 39M MSMEs | BusinessDay / World Bank |
