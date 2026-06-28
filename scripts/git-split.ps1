# Split GetPower into stacked feature commits (run from repo root)
$ErrorActionPreference = "Stop"
Set-Location $PSScriptRoot\..

if (-not (Test-Path .git)) {
  git init -b main
}

function Stage-AllTrackable {
  git add .gitignore package.json package-lock.json tsconfig.json docker-compose.yml
  git add README.md GO-LIVE.md WHATSAPP-SETUP.md
  git add prisma/
  git add scripts/check-token.ts scripts/subscribe-waba.ts scripts/diagnose-inbound.ts
  git add scripts/check-phone-webhook.ts scripts/fix-inbound.ts scripts/subscribe-webhook.ts
  git add scripts/diagnose-whatsapp.ts scripts/check-setup.ts scripts/test-whatsapp.ts
  git add scripts/send-test-message.ts scripts/test-gemini.ts
  git add src/
}

# Recoverable snapshot before split (plan Phase 1)
Stage-AllTrackable
$stashSha = git stash create "pre-split-full"
if ($stashSha) {
  git update-ref refs/backup/pre-split-full $stashSha
  Write-Host "Backup ref: refs/backup/pre-split-full -> $stashSha"
}
git reset

# Commit 1: core platform
git add .gitignore package.json package-lock.json tsconfig.json docker-compose.yml
git add README.md GO-LIVE.md WHATSAPP-SETUP.md
git add prisma/
git add scripts/check-token.ts scripts/subscribe-waba.ts scripts/diagnose-inbound.ts
git add scripts/check-phone-webhook.ts scripts/fix-inbound.ts scripts/subscribe-webhook.ts
git add scripts/diagnose-whatsapp.ts scripts/check-setup.ts scripts/test-whatsapp.ts
git add scripts/send-test-message.ts scripts/test-gemini.ts
git add src/config/ src/db/ src/webhooks/
git add src/utils/helpers.ts
git add src/services/whatsapp.ts src/services/vtpass.ts src/services/bill-provider.ts
git add src/services/ai.ts src/services/fulfillment.ts
git add src/constants/discos.ts src/bot/states.ts
git commit -m "$( @'
feat: core GetPower electricity platform

Bootstrap WhatsApp bot, Prisma, VTpass, webhooks, and shared infrastructure.
'@ )"

git add src/i18n/
git commit -m "$( @'
feat: add multilingual support (en, yo, ig, ha, pcm)

Language detection, translation catalog, and sync helpers.
'@ )"
git branch -f feature/i18n

git add src/constants/telcos.ts src/bot/telecom-router.ts src/services/telecom.ts
git commit -m "$( @'
feat: add airtime and data purchase flows

Telco catalog, telecom router, and VTpass telecom fulfillment.
'@ )"
git branch -f feature/telecom

git add src/bot/flow-switch.ts src/bot/navigation-idle.ts src/bot/navigation.ts src/utils/greeting.ts
git commit -m "$( @'
feat: collapsed menu, flow switching, and idle navigation nudges

Mid-flow service switching without losing context.
'@ )"
git branch -f feature/navigation-ux

git add src/bot/order-review.ts
git commit -m "$( @'
feat: wallet-first checkout and order review UX

Review screen with wallet and payment method options.
'@ )"
git branch -f feature/payment-ux

git add src/services/spending.ts src/services/spending-display.ts src/services/insights.ts
git add src/jobs/proactive-nudges.ts
git commit -m "$( @'
feat: monthly spending summary and proactive habit nudges

Spending aggregation, recommendations, and scheduled nudge job.
'@ )"
git branch -f feature/spending-insights

git add src/bot/kyc-router.ts src/services/kyc.ts src/constants/kyc.ts
git commit -m "$( @'
feat: BVN and bank account verification (KYC)

Paystack BVN resolve/match flow with wallet tier limits.
'@ )"
git branch -f feature/kyc

git add src/bot/router.ts src/bot/ai-router.ts src/index.ts src/db/session.ts
git add src/services/paystack.ts src/services/electricity.ts
git add prisma/schema.prisma src/constants/discos.ts
git commit -m "$( @'
feat: wire all modules into router and shared services

Integrates i18n, telecom, navigation, payments, spending, and KYC.
'@ )"

git branch -f backup/pre-split-full HEAD
git update-ref refs/backup/pre-split-full HEAD

git branch -f feature/whatsapp-native-payments
git branch -f feature/phase2-whatsapp-templates
git branch -f feature/kyc-paystack-live

Write-Host "`nSplit complete. Branches:"
git branch -a
Write-Host "`nLog:"
git log --oneline
