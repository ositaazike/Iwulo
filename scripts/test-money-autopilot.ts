/**
 * Smoke checks for Cleo-lite Autopilot helpers (no DB required for pure functions).
 */
import assert from "node:assert/strict";
import { goalTypeFromCoachLabel } from "../src/constants/budget.js";
import { formatMoneyPictureText, type MoneyPicture } from "../src/services/money-picture.js";
import { emptyEnvelopeSpend } from "../src/constants/budget.js";

assert.equal(goalTypeFromCoachLabel("Save more"), "save");
assert.equal(goalTypeFromCoachLabel("Cut overspending"), "cut");
assert.equal(goalTypeFromCoachLabel("Build emergency fund"), "emergency");
assert.equal(goalTypeFromCoachLabel("Track spending together"), "track");
assert.equal(goalTypeFromCoachLabel(undefined), null);

const picture: MoneyPicture = {
  monthLabel: "July 2026",
  billsTotalKobo: 500_000,
  billsCount: 2,
  ledgerTotalKobo: 800_000,
  ledgerCount: 5,
  combinedTotalKobo: 1_100_000,
  envelopeSpent: emptyEnvelopeSpend(),
  hasBudget: false,
  budgetBody: "",
  householdName: "Azike Home",
};

const text = formatMoneyPictureText("en", picture);
assert.match(text, /Money picture/);
assert.match(text, /Paid on iwulo/);
assert.match(text, /Azike Home/);
assert.match(text, /Combined view/);

console.log("test-money-autopilot: ok");
