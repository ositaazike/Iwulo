/**
 * Offline QA for household go-live features.
 * Run: npx tsx scripts/test-household-golive.ts
 */
import assert from "node:assert/strict";
import { ruleBasedInterpret } from "../src/services/ai.js";
import { ConversationState } from "@prisma/client";
import {
  extractInviteCode,
  looksLikeInviteCode,
} from "../src/services/household.js";
import { normalizeBillCategory } from "../src/services/household-bills.js";
import { buildHouseholdInviteShareText } from "../src/services/household-invite.js";
import { t } from "../src/i18n/index.js";
import { MENU_ACTIONS } from "../src/bot/states.js";

let passed = 0;
let failed = 0;

function check(name: string, ok: boolean, detail = "") {
  if (ok) {
    passed++;
    console.log(`  OK    ${name}`);
  } else {
    failed++;
    console.log(`  FAIL  ${name}${detail ? ` — ${detail}` : ""}`);
  }
}

console.log("── Invite code parsing ─────────────────────────");
check("looksLikeInviteCode K7M2NP", looksLikeInviteCode("K7M2NP"));
check("rejects vowels I/O and 0/1", !looksLikeInviteCode("ABC10I"));
check("extract join CODE", extractInviteCode("join K7M2NP") === "K7M2NP");
check("extract bare code", extractInviteCode("k7m2np") === "K7M2NP");
check("extract rejects short", extractInviteCode("join AB") === null);

console.log("\n── AI join intent ─────────────────────────────");
{
  const idle = ConversationState.IDLE;
  const join = ruleBasedInterpret("join K7M2NP", idle, {});
  check("join CODE → join_household", join.intent === "join_household");
  check("join CODE fills householdName", join.householdName === "K7M2NP");
  const bare = ruleBasedInterpret("K7M2NP", idle, {});
  check("bare code → join_household", bare.intent === "join_household");
  const create = ruleBasedInterpret("create a family called Azike Home", idle, {});
  check("create family intent", create.intent === "create_household");
  const rename = ruleBasedInterpret("rename it to Azike Family", idle, {});
  check("rename extracts name", rename.intent === "rename_household" && rename.householdName === "Azike Family");
}

console.log("\n── Bill category normalize ────────────────────");
check("light → electricity", normalizeBillCategory("Light bill") === "electricity");
check("DSTV → bills", normalizeBillCategory("DSTV") === "bills");
check("data → data", normalizeBillCategory("Family data") === "data");

console.log("\n── Invite share text ──────────────────────────");
{
  const text = buildHouseholdInviteShareText({
    familyName: "Azike Family",
    inviteCode: "K7M2NP",
    botDigits: "2348012345678",
  });
  check("share includes join CODE", text.includes("join%20K7M2NP") || text.includes("join K7M2NP"));
  check("share includes family name", text.includes("Azike Family"));
}

console.log("\n── Menu action ids wired ──────────────────────");
check("rename action id", MENU_ACTIONS.BUDGET_FAMILY_RENAME === "budget_family_rename");
check("contribute action id", MENU_ACTIONS.BUDGET_FAMILY_CONTRIBUTE === "budget_family_contribute");
check("pay household id", MENU_ACTIONS.PAY_HOUSEHOLD === "pay_household");
check("bills action id", MENU_ACTIONS.BUDGET_FAMILY_BILLS === "budget_family_bills");
check("transfer prefix", MENU_ACTIONS.HOUSEHOLD_TRANSFER_PREFIX === "hh_xfer_");

console.log("\n── i18n keys resolve ──────────────────────────");
check("partner paid copy", t("en", "householdPartnerPaid", {
  payer: "Ada",
  amount: "₦5,000",
  category: "electricity",
}).includes("paid"));
check("contribute prompt", t("en", "householdContributePrompt", {
  name: "Home",
  month: "2026-08",
  total: "₦0",
  wallet: "₦0",
  personal: "₦2,000",
  lines: "_none_",
}).includes("contributing"));
check("house wallet home", t("en", "householdWalletHome", {
  name: "Home",
  wallet: "₦0",
  personal: "₦0",
}).includes("pot"));
check("personal pay label", t("en", "payFromWallet") === "My wallet");
check("bill due reminder", t("en", "householdBillDueReminder", {
  label: "Light",
  family: "Home",
  assignee: "Ada",
}).includes("due"));

console.log(`\n${passed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);
