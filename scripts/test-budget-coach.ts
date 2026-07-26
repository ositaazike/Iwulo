import assert from "node:assert/strict";
import {
  categoryToEnvelope,
  productTypeToEnvelope,
  splitIncome502020,
} from "../src/constants/budget.js";
import { fallbackProposal, normalizeProposal } from "../src/services/budget-coach.js";

function testCategoryToEnvelope() {
  assert.equal(categoryToEnvelope("Rent"), "needs");
  assert.equal(categoryToEnvelope("Groceries"), "needs");
  assert.equal(categoryToEnvelope("Food"), "wants");
  assert.equal(categoryToEnvelope("Shopping"), "wants");
  assert.equal(categoryToEnvelope("Savings pot"), "savings");
  assert.equal(productTypeToEnvelope("electricity"), "needs");
}

function testNormalizeProposal() {
  const n = normalizeProposal(1_000_000, 600_000, 500_000, 100_000);
  assert.equal(n.needsKobo + n.wantsKobo + n.savingsKobo, 1_000_000);
}

function testFallbackProposal() {
  const p = fallbackProposal({
    incomeKobo: 500_000_00,
    goal: "Save more",
    fixedCosts: "rent 200k",
    scope: "personal",
    monthLabel: "July 2026",
  });
  assert.equal(p.needsKobo + p.wantsKobo + p.savingsKobo, 500_000_00);
  assert.ok(p.rationale.length > 20);
  assert.equal(p.usedLlm, false);
}

function testSplit502020() {
  const s = splitIncome502020(1_000_000);
  assert.equal(s.needsKobo + s.wantsKobo + s.savingsKobo, 1_000_000);
}

testCategoryToEnvelope();
testNormalizeProposal();
testFallbackProposal();
testSplit502020();
console.log("budget-coach tests OK");
