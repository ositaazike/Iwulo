import { ruleBasedParseExpense } from "../src/services/expense-parser.js";

/**
 * Fixture cases for the rule-based expense parser. Each row is
 *   [ input, expectedAmountKobo, expectedCategory ]
 *
 * Run with:
 *   npx tsx scripts/test-expense-parser.ts
 */
const FIXTURES: Array<[string, number, string]> = [
  ["Paid ₦38,500 for groceries at Shoprite today", 3_850_000, "Groceries"],
  ["I don pay 4,500 for data", 450_000, "Airtime & Data"],
  ["log 25k transport", 2_500_000, "Transport"],
  ["Bought fuel 15000", 1_500_000, "Transport"],
  ["Paid NEPA 12,000 for prepaid units", 1_200_000, "Electricity"],
  ["Sent 8k for lunch", 800_000, "Food"],
  ["School fees ₦150,000", 15_000_000, "Education"],
  ["Rent 350k", 35_000_000, "Rent"],
  ["Bought data bundle mtn 3500", 350_000, "Airtime & Data"],
  ["₦2,500 uber ride to VI", 250_000, "Transport"],
];

let passed = 0;
let failed = 0;
const failures: string[] = [];

for (const [input, wantAmount, wantCategory] of FIXTURES) {
  const parsed = ruleBasedParseExpense(input);
  const amountOk = parsed?.amountKobo === wantAmount;
  const categoryOk = parsed?.category === wantCategory;

  if (parsed && amountOk && categoryOk) {
    passed++;
    console.log(`  OK   "${input}" -> ${parsed.category} @ ₦${parsed.amountKobo / 100}`);
  } else {
    failed++;
    const got = parsed
      ? `${parsed.category} @ ₦${parsed.amountKobo / 100} (confidence ${parsed.confidence})`
      : "null";
    const msg = `  FAIL "${input}"\n         want: ${wantCategory} @ ₦${wantAmount / 100}\n         got:  ${got}`;
    failures.push(msg);
    console.log(msg);
  }
}

console.log(`\n${passed}/${FIXTURES.length} passed, ${failed} failed`);
if (failed > 0) {
  console.error("Failures:\n" + failures.join("\n"));
  process.exit(1);
}
