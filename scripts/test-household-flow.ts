import { HouseholdExpenseVisibility } from "@prisma/client";
import { shouldConsider } from "../src/bot/household-expense-router.js";
import { ruleBasedParseExpense } from "../src/services/expense-parser.js";
import { t } from "../src/i18n/index.js";
import { formatNaira } from "../src/utils/helpers.js";
import type { InboundMessage } from "../src/services/whatsapp.js";

/**
 * Offline smoke test for the household ledger flow.
 * Verifies:
 *   1. Trigger detection: which inbound messages become expense candidates.
 *   2. Card body rendering: exact text a user would see in WhatsApp.
 *
 * Run with:
 *   npx tsx scripts/test-household-flow.ts
 */

function msg(overrides: Partial<InboundMessage> & { text?: string }): InboundMessage {
  return {
    id: "wamid.test",
    from: "2348012345678",
    type: overrides.type ?? "text",
    text: overrides.text,
    ...overrides,
  };
}

// ---- 1. Trigger detection ------------------------------------------------
const TRIGGER_CASES: Array<[string, InboundMessage, boolean]> = [
  ["forwarded message with amount", msg({ text: "Paid ₦38,500 groceries at Shoprite", forwarded: true }), true],
  ["log keyword", msg({ text: "log 25k transport" }), true],
  ["plain 'paid ₦X for Y'", msg({ text: "I paid ₦12,000 for NEPA" }), true],
  ["bought verb + naira", msg({ text: "Bought fuel for ₦15,000" }), true],
  ["forwarded non-expense (should still trigger, parser will bail)", msg({ text: "How far, wetin dey happen?", forwarded: true }), true],
  ["plain greeting", msg({ text: "Hello there" }), false],
  ["bare number without verb", msg({ text: "12345" }), false],
  ["menu keyword", msg({ text: "menu" }), false],
  ["interactive button, not text", msg({ type: "interactive", buttonId: "buy_electricity" }), false],
  ["typed 'paid' without amount", msg({ text: "I already paid" }), false],
];

let passed = 0;
let failed = 0;
const failures: string[] = [];

console.log("── Trigger detection ────────────────────────────");
for (const [name, m, want] of TRIGGER_CASES) {
  const got = shouldConsider(m);
  const ok = got === want;
  if (ok) passed++;
  else {
    failed++;
    failures.push(`  ${name}: want ${want}, got ${got}`);
  }
  console.log(`  ${ok ? "OK  " : "FAIL"}  ${name.padEnd(52)}  → ${got}`);
}

// ---- 2. Card body preview -----------------------------------------------
console.log("\n── Card body preview (English, Alex forwarding) ──");
const previewInput = "Paid ₦38,500 for groceries at Shoprite today";
const parsed = ruleBasedParseExpense(previewInput);
if (!parsed) {
  console.error("Parser returned null for a valid forwarded expense");
  process.exit(1);
}

const card = [
  t("en", "householdExpenseFoundTitle"),
  "",
  t("en", "householdExpenseCardBody", {
    amount: formatNaira(parsed.amountKobo),
    category: parsed.category,
    payer: "Alex",
    visibility: t("en", "householdExpenseVisibilityShared"),
  }),
  "",
  t("en", "householdExpenseCardHint"),
].join("\n");

console.log("\n---- WhatsApp card body ----");
console.log(card);
console.log("---- Buttons ----");
console.log("  [1]", t("en", "householdExpenseAddAction"));
console.log("  [2]", t("en", "householdExpenseEditAction"));
console.log("  [3]", t("en", "householdExpenseIgnoreAction"));

// ---- 3. Ledger row + partner notify preview ------------------------------
console.log("\n── Ledger row & partner notify ────────────────────");
console.log("Ledger row:", t("en", "householdLedgerRow", {
  date: "20 Jul",
  category: parsed.category,
  amount: formatNaira(parsed.amountKobo),
  payer: "Alex",
  privacy: "",
}));

console.log("Partner sees:", t("en", "householdPartnerNotified", {
  payer: "Alex",
  amount: formatNaira(parsed.amountKobo),
  category: parsed.category,
}));

// ---- 4. Pidgin card body (Nigerian language fallback) --------------------
console.log("\n── Card body preview (Pidgin) ─────────────────────");
console.log(t("pcm", "householdExpenseAdded", {
  amount: formatNaira(parsed.amountKobo),
  category: parsed.category,
}));

// ---- 5. Empty-state preview when user hasn't opened ledger yet -----------
console.log("\n── Empty ledger state ─────────────────────────────");
console.log(t("en", "householdLedgerEmpty"));

// ---- 6. Visibility toggle preview ---------------------------------------
console.log("\n── Visibility toggle prompts ──────────────────────");
console.log("When SHARED, button says:", t("en", "householdExpenseTogglePrivateThis"));
console.log("When PRIVATE, button says:", t("en", "householdExpenseToggleShareThis"));

const total = TRIGGER_CASES.length;
console.log(`\n${passed}/${total} trigger cases passed, ${failed} failed`);
if (failed > 0) {
  console.error("Failures:\n" + failures.join("\n"));
  process.exit(1);
}

// Reference to silence unused-import lint if any
void HouseholdExpenseVisibility;
