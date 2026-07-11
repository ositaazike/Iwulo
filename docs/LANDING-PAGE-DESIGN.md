# iwulo Landing Page — Design & Delivery Spec

**Version:** 1.0  
**Date:** 29 June 2026  
**Owner:** Product / Frontend  
**Status:** Ready for design + build  
**Primary domain:** `iwulo.app`  
**Primary conversion:** Open WhatsApp → start first transaction

### Visual preview (before build)

| Asset | Path | Use |
|-------|------|-----|
| Interactive frames | [iwulo-landing-page.canvas.tsx](/C:/Users/osita.azike/.cursor/projects/c-Users-osita-azike-Music-iwulo/canvases/iwulo-landing-page.canvas.tsx) | Warp layout — desktop + mobile |
| **Bright Warp mockup** | [docs/iwulo-landing-warp-bright.png](./iwulo-landing-warp-bright.png) | Primary visual reference (v1.1) |
| Legacy mockup | [docs/iwulo-landing-page-mockup.png](./iwulo-landing-page-mockup.png) | Superseded — warm amber version |

Open the canvas file in Cursor to toggle **Desktop / Mobile / Both** and inspect every section before implementation.

---

## 1. Executive summary

**iwulo** is a WhatsApp-native payments assistant for Nigerians: electricity tokens, airtime, data, wallet funding, airtime-to-cash, exam PINs, and (feature-flagged) flights, logistics, gift cards, and crypto off-ramp. There is no consumer app to download — the product *is* the chat.

The landing page has **one job**: get a visitor to tap **“Chat on WhatsApp”** in under 10 seconds, with enough trust to complete their first payment.

**Design north star:** *Warp.ng layout and purple energy — on a bright `#F5F3FF` canvas instead of dark mode.*

---

## 2. What we’re building (from the product today)

| Layer | What exists | Landing page treatment |
|-------|-------------|------------------------|
| **Core (always on)** | Electricity (11 DISCOs), airtime, data, wallet, exam PINs, spending tracker, KYC | Lead with these — they’re live and differentiated |
| **Money in / out** | Sell airtime, collect payment (merchant QR), fund wallet via Paystack DVA | Second row — “earn” and “get paid” story |
| **Flagged** | Flights, logistics, gift cards, crypto off-ramp, voice notes, AI NLU | “Coming soon” or soft-launch badges — don’t promise what isn’t enabled in prod |
| **Trust** | Paystack (CBN-licensed rails), VTpass, NDPC copy in legal | Logos + plain-language compliance strip |
| **Languages** | English + Yoruba in bot | EN-first site; Yoruba toggle in footer v2 |

**Brand rules (from codebase):**
- Name is always lowercase: **iwulo** (never “Iwulo” in UI)
- Product emoji in chat: ⚡ (electricity / instant energy)
- Email domain: `@iwulo.app`
- Tone in bot: friendly, direct, Nigerian context — landing copy should match

---

## 3. Competitive landscape (reference brands)

We researched direct WhatsApp competitors, Nigerian super-apps, and fintech landing-page patterns. Use these as **reference**, not templates to copy.

### 3.1 Direct WhatsApp competitors

| Brand | URL | What they do well | Where they fall short | iwulo beats them by… |
|-------|-----|-------------------|----------------------|----------------------|
| **Bopadi** | [bopadi.app](https://bopadi.app/) | Clear “no app” message; flights + VTU in one place; FAQ | Generic template feel; long feature grids; weak wallet / sell-side story | **Wallet-first one-tap pay**, sell airtime, spending insights, cleaner visual hierarchy |
| **Warp** | [warp.ng](https://warp.ng/) | Premium dark UI; AI narrative; live activity feed; strong mobile CTA | Heavy “AI crew” metaphor can feel gimmicky; less concrete on DISCO coverage | **Concrete outcomes** (“token in 60s”) over AI hype; real receipt screenshots |
| **ChatPay** | [chatpayhq.com](https://chatpayhq.com/) | Simple 3-step onboarding; chat mock in hero | Generic “banking” positioning; crowded feature cards | **Utility-first** (NEPA token is the hook Nigerians search for) |
| **RizPay** | [rizpay.app](https://rizpay.app/) | Nigerian English / natural language angle | Narrow bill-pay scope; text-heavy | Same NLU story **plus** wallet + sell airtime + broader menu |
| **Feanpay** | [feanpay.com](https://feanpay.com/) | “3 messages” simplicity; strong P2P transfer pitch | Transfer-first, not bills-first | Lead with **electricity + airtime** (higher intent in Nigeria) |

### 3.2 Super-app references (what to borrow vs avoid)

| Brand | Borrow | Avoid |
|-------|--------|-------|
| **PalmPay** | Minimal layout, large tap targets, low cognitive load | Their purple brand — don’t clone |
| **OPay** | Trust at scale, breadth proof | Feature-dense homepage — overwhelms on web |
| **Paystack** | Clean typography, partner logos, “takes 2 minutes” microcopy | B2B developer tone — we’re B2C |
| **Payvora** | “Everything in one place” checklist | Kitchen-sink marketing before product is ready |
| **Chipper** | Outcome-led benefits (“instant”, “free”) | Diaspora remittance positioning |

### 3.3 Design pattern references

- **WSA Fintech Blueprint** — one page, one goal, one CTA; trust above the fold; FAQ for objections ([source](https://wsa.design/news/the-fintech-landing-page-blueprint-trust-compliance-more-funded-accounts))
- **Skyli / Uni (Tubik)** — dark premium fintech, strong type hierarchy, step-by-step flow with phone mock
- **Stealth template** — pinned mobile CTA bar; problem → solution scroll arc

**Our synthesis:** Light, warm, airy page (not another dark-mode AI fintech clone). WhatsApp chat mock as the hero visual. Single green CTA button (WhatsApp brand color `#25D366`) — only one strong accent on the page.

---

**Our synthesis (v1.1 — Warp-inspired, bright):** Adopt [Warp.ng](https://warp.ng/) layout, section rhythm, and purple-forward visual language — but on a **bright lavender base** instead of dark mode. Same structure: hero with floating status chips, three “crew” capability cards, chat split section, numbered 01–03 steps, platform card, security grid, live ticker, final CTA. iwulo keeps electricity + wallet differentiation in copy; Warp keeps the **feel**.

---

## 4. Positioning & messaging

### 4.1 Hero (Warp-style)

**Eyebrow pill:** Meet iwulo on WhatsApp

**Headline:** Payments that feel **simple & instant**  
*(Warp uses “Alive & Magical” — we mirror the two-word accent pattern, iwulo-grounded)*

**Subhead:** Experience everyday Nigerian payments through a friendly chat. Buy power, pay bills, and fund your wallet — no app, no stress.

**Primary CTA:** `Get Started Now` (purple pill — Warp pattern)  
**Secondary CTA:** `See how it works` (ghost / text link)

**Floating chips (hero, on phone mock):**
- Processing ₦5,000 token…
- ✓ IKEDC bill paid

### 4.2 Legacy one-liner (SEO / meta)

> Pay bills, buy power, and manage money — all in WhatsApp.

### 4.2 Supporting subhead

> No app download. Fund your iwulo wallet once, then pay for electricity, airtime, and data in one tap. Works on any phone with WhatsApp.

### 4.3 Three proof points (hero strip, icons only)

1. **Instant tokens** — prepaid electricity delivered in chat  
2. **Wallet secured** — Paystack-powered funding & payouts  
3. **Built for Nigeria** — all major DISCOs & networks  

### 4.4 Tagline options (pick one in design review)

| Option | Line | Best for |
|--------|------|----------|
| A (recommended) | *Your everyday payments, in one chat.* | Broad, warm |
| B | *NEPA token. Airtime. Done.* | SEO / utility intent |
| C | *Fund once. Pay in one tap.* | Wallet differentiation |

### 4.5 What we deliberately do **not** say

- “Super app” (implies download)
- “AI-powered” as the lead (supporting detail only, if voice/NLU is live)
- “Bank” (we’re a technology platform — see `legal/terms.md`)
- Exact fee tables on v1 (link to FAQ / terms instead)

---

## 5. Visual design system

### 5.1 Personality

| Attribute | Expression |
|-----------|------------|
| **Simple** | Max 7 sections; no mega-nav; no carousel |
| **Beautiful** | Generous whitespace, one accent color, real WhatsApp UI mock |
| **Trustworthy** | Partner logos, legal entity, NDPC line, no fake “50,000 users” until true |
| **Nigerian** | Naira formatting, DISCO names people recognize, plain English |

### 5.2 Color palette — Warp.ng exact hues, bright mode

Map Warp’s dark-site colors to lifted, high-saturation equivalents. Same purple family; backgrounds go light instead of `#0A0A0F`.

| Token | Warp (dark ref) | iwulo bright | Usage |
|-------|-----------------|--------------|--------|
| `--bg` | `#0A0A0F` | **`#F5F3FF`** | Page background — soft lavender white |
| `--bg-alt` | `#12121A` | **`#EDE9FE`** | Alternating sections, hero wash |
| `--surface` | `rgba(255,255,255,0.04)` | **`#FFFFFF`** | Cards, phone frame |
| `--surface-border` | `rgba(139,92,246,0.25)` | **`#DDD6FE`** | Card borders (violet-200) |
| `--text` | `#F9FAFB` | **`#1E1B4B`** | Headlines (indigo-950) |
| `--text-muted` | `#9CA3AF` | **`#64748B`** | Body secondary |
| `--accent` | `#8B5CF6` | **`#7C3AED`** | Primary purple — buttons, pills, links |
| `--accent-bright` | `#A855F7` | **`#9333EA`** | Hover, headline accent word |
| `--accent-soft` | `rgba(139,92,246,0.15)` | **`#EDE9FE`** | Crew card backgrounds |
| `--accent-glow` | purple gradient | **`#C4B5FD` → `#DDD6FE`** | Hero headline highlight (subtle gradient OK here — Warp uses it) |
| `--cta-primary` | purple filled | **`#7C3AED`** | “Get Started Now” — matches Warp |
| `--cta-secondary` | ghost white | **`transparent` + `#7C3AED` border** | “See how it works” |
| `--live` | `#22C55E` | **`#16A34A`** | LIVE badges, success chips |
| `--whatsapp` | — | **`#25D366`** | WhatsApp icon / platform card accent only |

**Rationale:** Warp’s identity is **violet + premium dark**. We keep the violet system at full saturation; swapping only the canvas from near-black to `#F5F3FF` makes it feel brighter without losing the Warp look. Primary CTA is **purple** (like Warp), not green — green reserved for WhatsApp platform card and LIVE badge.

### 5.2.1 Typography (Warp-aligned)

| Role | Font | Notes |
|------|------|-------|
| Display | **Inter** or **SF Pro Display** | Warp uses clean geometric sans |
| Headline accent | Same family, **700**, purple `#9333EA` on key words | “simple & **instant**” |
| Eyebrow | **12px uppercase / pill**, `#7C3AED` on `#EDE9FE` | “Meet iwulo on WhatsApp” |
| Section label | **11px tracked caps** — `GET STARTED`, `SECURITY FIRST` | Warp section markers |

### 5.3 Type scale

- H1: `clamp(2.25rem, 5vw, 3.5rem)` / line-height 1.08 — Warp-style large hero
- H2: `1.75rem`
- Body: `1rem` / 1.6
- Eyebrow pill: `12px` / semibold

### 5.4 Spacing & layout

- Max content width: **1120px**
- Section vertical padding: **80px** desktop / **48px** mobile
- Grid: **12-column**; hero is **5/7 split** (copy left, phone mock right)
- Border radius: **16px** cards, **999px** pills/buttons
- Shadow: soft only — `0 4px 24px rgba(0,0,0,0.06)`

### 5.5 Motion

- Subtle fade-up on scroll (respect `prefers-reduced-motion`)
- Hero: typing indicator animation in chat mock (3s loop)
- **No** autoplay video, **no** parallax — keeps page fast on 3G

### 5.6 Iconography

- Lucide icons (stroke, 1.5px)
- Service icons: ⚡ electricity, 📱 airtime, 💳 wallet, 🔄 sell airtime, ✈️ flights (badge if flagged)

---

## 6. Page structure — Warp.ng layout (bright)

Mirror Warp section order. Sticky purple CTA on mobile.

```
┌─────────────────────────────────────────────────────────────┐
│  iwulo                         How it works    [Get Started] │
├─────────────────────────────────────────────────────────────┤
│  HERO (#F5F3FF + soft purple radial wash)                    │
│  [Meet iwulo on WhatsApp]                                    │
│  Payments that feel simple & instant    ┌──────────────┐     │
│  [Get Started Now] [See how it works]   │ Phone + chips│     │
│                                         └──────────────┘     │
├─────────────────────────────────────────────────────────────┤
│  MEET YOUR PAYMENT TOOLKIT (3 purple-tint cards)             │
│  The Token Vendor | The Top-up | The Wallet                  │
├─────────────────────────────────────────────────────────────┤
│  SMARTER THAN AN APP — chat mock | bullet list               │
├─────────────────────────────────────────────────────────────┤
│  GET STARTED — 01 Say hi | 02 Pick service | 03 Pay         │
├─────────────────────────────────────────────────────────────┤
│  AVAILABLE NOW — WhatsApp card (LIVE badge)                  │
├─────────────────────────────────────────────────────────────┤
│  SECURITY FIRST — 6 icon grid (Paystack, encryption, etc.)   │
├─────────────────────────────────────────────────────────────┤
│  LIVE TICKER — scrolling transaction feed (v2 when real)     │
├─────────────────────────────────────────────────────────────┤
│  FINAL CTA — Ready to pay smarter? [Get Started Now]         │
├─────────────────────────────────────────────────────────────┤
│  FOOTER                                                      │
└─────────────────────────────────────────────────────────────┘
```

---

## 7. Section-by-section content

### 7.1 Hero

**Headline:** Pay bills, buy power, and manage money — all in WhatsApp.

**Subhead:** No app download. Fund your iwulo wallet once, then pay for electricity, airtime, and data in one tap.

**Primary CTA:** `Chat on WhatsApp` → `https://wa.me/234XXXXXXXXXX?text=Hi%20iwulo`

**Secondary (text link):** See how it works ↓

**Microcopy under CTA:** Free to start · Takes under 2 minutes · Encrypted chat

**Hero visual:** iPhone-style frame showing real iwulo welcome message + menu list (from `src/i18n/messages.ts`). Animate: user taps “Buy Electricity” → token receipt appears.

### 7.2 Trust strip

Logos (grayscale, equal height ~28px):
- Paystack
- VTpass
- WhatsApp Business (Meta partner mark — if approved)

Text: *Payments processed via CBN-licensed partners. Your data is handled in line with NDPC requirements.*

### 7.3 How it works

| Step | Title | Body |
|------|-------|------|
| 1 | **Say hi on WhatsApp** | Open the link, send “Hi” — no signup form on the web. |
| 2 | **Pick what you need** | Electricity, airtime, data, exam PINs, and more from a simple menu. |
| 3 | **Pay and get your receipt** | Fund your wallet or pay by transfer. Token, PIN, or confirmation arrives in chat. |

### 7.4 Services grid (v1 — launch set)

| Tile | Title | One line | Badge |
|------|-------|----------|-------|
| 1 | **Electricity** | Prepaid token or postpaid bill — all major DISCOs | — |
| 2 | **Airtime & data** | MTN, Airtel, Glo, 9mobile — instant delivery | — |
| 3 | **iwulo Wallet** | Fund once, pay in one tap | Popular |
| 4 | **Sell airtime** | Turn airtime into cash — wallet or bank payout | — |
| 5 | **Exam PINs** | WAEC & JAMB PINs delivered in chat | — |
| 6 | **My Spending** | See what you spent this month | — |

**Flagged tiles** (show only when live in prod, else omit or “Soon”):
- Book flights · Ship parcel · Gift cards · Sell crypto · Voice commands

### 7.5 Why iwulo (outcomes)

Three cards — **benefits, not features**:

1. **Stop copying tokens from SMS** — Your electricity token lands in WhatsApp, ready to dial *100#.
2. **One wallet for everything** — Top up once; skip bank transfer every time you buy ₦500 data.
3. **Works on the phone you already use** — No storage, no updates, no new password.

### 7.6 Social proof — Warp live ticker

**v1:** Static design placeholder (3–4 sample rows, clearly labeled “Sample activity”).  
**v2:** Real anonymized transactions when volume + legal approve — same marquee as Warp.

Sample rows:
- Sarah T. just paid electricity bill — ₦15,000 · 12s ago
- Chidi O. just bought airtime — ₦5,000 · 4s ago

### 7.7 FAQ

*(Unchanged — collapsible accordion before footer or linked from nav.)*

| Question | Answer (short) |
|----------|----------------|
| Do I need to download an app? | No. iwulo runs entirely inside WhatsApp. |
| Is iwulo a bank? | No. iwulo is a technology platform. Wallet balance is prepaid value for services on iwulo. |
| How do I pay? | Fund your iwulo wallet via bank transfer (Paystack), or pay per order — your choice. |
| Which electricity companies? | All major Nigerian DISCOs including IBEDC, IKEDC, EKEDC, AEDC, and more. |
| Is my money safe? | Payments go through licensed partners (Paystack). We use secure webhooks and verify meters before vending. |
| How do I get help? | Message *help* in the chat or email support@iwulo.app. |

### 7.8 Footer

- © 2026 [Legal entity name] · iwulo  
- Links: `/legal/terms` · `/legal/privacy` (already served by app)  
- Contact: `support@iwulo.app`  
- Optional: Language toggle EN | YO (v2)

---

## 8. UX & conversion rules

1. **One primary action** everywhere: Chat on WhatsApp (same label, same link).
2. **No signup form** on v1 — WhatsApp *is* onboarding.
3. **Pinned mobile CTA** after 400px scroll — never hide the button on phone.
4. **LCP target:** < 2.5s on 4G — hero image is SVG + CSS mock, not a 2MB PNG.
5. **Accessibility:** WCAG 2.1 AA contrast; focus rings on all interactive elements.
6. **SEO title:** `iwulo — Pay electricity & bills on WhatsApp | Nigeria`
7. **Meta description:** `Buy NEPA tokens, airtime, and data in WhatsApp. No app. Fund your wallet once and pay in one tap.`

---

## 9. Technical implementation plan

### 9.1 Stack recommendation

| Choice | Rationale |
|--------|-----------|
| **Next.js 15** (App Router) or **Astro** | Static marketing site; fast LCP; easy deploy |
| **Tailwind CSS v4** | Matches rapid iteration; design tokens in `@theme` |
| **Framer Motion** (light) | Hero chat animation only |
| **Vercel** or **Cloudflare Pages** | Edge CDN; separate from Railway API |

**Alternative:** Single route on existing Fastify app (`GET /`) — faster to ship but couples marketing to API deploys. **Recommend separate `iwulo-web` repo** or `/apps/marketing` monorepo folder.

### 9.2 Integrations

| Item | Detail |
|------|--------|
| WhatsApp deep link | `wa.me/{E.164}?text=Hi%20iwulo` — number from env |
| Analytics | Plausible or PostHog (privacy-friendly) |
| OG image | Auto-generated: iwulo ⚡ + headline + chat mock |
| Legal | Link to existing `PUBLIC_BASE_URL/legal/*` on API |

### 9.3 File structure (suggested)

```
apps/marketing/
  app/
    page.tsx          # landing
    layout.tsx
    opengraph-image.tsx
  components/
    Hero.tsx
    ChatMock.tsx
    TrustStrip.tsx
    HowItWorks.tsx
    ServiceGrid.tsx
    FAQ.tsx
    StickyCTA.tsx
  public/
    logos/
  styles/
    tokens.css
```

### 9.4 Environment

```env
NEXT_PUBLIC_WHATSAPP_NUMBER=234XXXXXXXXXX
NEXT_PUBLIC_API_URL=https://iwulo-api-production.up.railway.app
NEXT_PUBLIC_PLAUSIBLE_DOMAIN=iwulo.app
```

---

## 10. Project plan & milestones

| Phase | Deliverable | Owner | Est. |
|-------|-------------|-------|------|
| **P0 — Design** | Figma: mobile + desktop, component library | Design | 3–4 days |
| **P1 — Build** | Static landing + sticky CTA + FAQ | Frontend | 3–5 days |
| **P2 — Polish** | Chat mock animation, OG image, analytics | Frontend | 1–2 days |
| **P3 — Launch** | DNS `iwulo.app` → Vercel; API on Railway `iwulo-api` | DevOps | 1 day |
| **P4 — Iterate** | Real testimonials, Yoruba page, service flags from API | Product | ongoing |

### Definition of done

- [ ] Lighthouse mobile score ≥ 90 performance, ≥ 95 accessibility  
- [ ] Primary CTA works on iOS + Android WhatsApp  
- [ ] Legal links resolve to production terms/privacy  
- [ ] No disabled features marketed as live  
- [ ] Brand name lowercase everywhere  
- [ ] Reviewed by at least one non-team Nigerian user (“would you tap this?”)

---

## 11. Differentiation checklist (vs Bopadi / Warp)

Use this when reviewing designs — if we fail any, simplify further.

| Principle | iwulo landing | Typical competitor |
|-----------|---------------|-------------------|
| Hero shows **real chat UI** | ✅ Animated iwulo menu | Generic stock phone |
| **Wallet** is visible in story | ✅ “Fund once, one tap” | Often omitted |
| **Sell airtime** mentioned | ✅ Unique earn angle | Rare |
| **Electricity** is primary hook | ✅ H1/subhead | Sometimes buried under “AI” |
| **One CTA color** | ✅ WhatsApp green only | Multiple competing buttons |
| **No fake social proof** | ✅ Partner logos until real users | Inflated user counts |
| **Page weight** | ✅ < 500KB initial JS | Heavy animation bundles |

---

## 12. Open decisions (design review)

| # | Question | Decision |
|---|----------|----------|
| 1 | Light vs dark theme? | **Bright Warp** — `#F5F3FF` base, Warp purple accents (user approved) |
| 2 | Primary CTA color? | **Purple `#7C3AED`** like Warp; WhatsApp green on platform card only |
| 2 | Show QR code on desktop hero? | **Yes** — secondary path for desktop users |
| 3 | Separate pages for /electricity, /airtime SEO? | **v2** — start with single page + FAQ schema |
| 4 | Yoruba landing? | **v2** — bot already supports YO |
| 5 | Merchant “Collect payment” landing? | **v3** — separate `/business` page |

---

## 13. Copy bank (ready to paste)

**CTA buttons**
- Chat on WhatsApp
- Start on WhatsApp — it’s free
- Get your first token

**Receipt snippet (for mock)**
```
*Electricity Token Delivered* ⚡

DISCO: IKEDC
Meter: 45XXXXXX
Amount: ₦5,000
Units: 42.3 kWh
*Token:*
1234 5678 9012 3456 7890

Ref: IWU_abc123
```

**404 / coming soon**
> This page is coming soon. For now, chat with iwulo on WhatsApp — we’re always on.

---

## 14. References

- [Bopadi](https://bopadi.app/) — WhatsApp flights + VTU competitor  
- [Warp](https://warp.ng/) — Premium WhatsApp payments positioning  
- [ChatPay](https://chatpayhq.com/) — Simple 3-step flow  
- [RizPay](https://rizpay.app/) — Nigerian English / AI bills  
- [Feanpay](https://feanpay.com/) — “3 messages” simplicity  
- [Paystack](https://paystack.com/) — Trust & typography reference  
- [WSA Fintech Landing Blueprint](https://wsa.design/news/the-fintech-landing-page-blueprint-trust-compliance-more-funded-accounts) — Conversion structure  
- iwulo product: `README.md`, `src/bot/menu.ts`, `src/i18n/messages.ts`, `legal/terms.md`

---

*End of spec. Next step: Figma mockups from §5–§7, then P1 build.*
