import assert from "node:assert/strict";
import { extractHouseholdNameFromUtterance, suggestHouseholdNames } from "../src/services/household.js";

assert.equal(extractHouseholdNameFromUtterance("rename it to Azike Family"), "Azike Family");
assert.equal(extractHouseholdNameFromUtterance("call it Azike Family"), "Azike Family");
assert.equal(extractHouseholdNameFromUtterance("change the family name to Azike Family"), "Azike Family");
assert.equal(extractHouseholdNameFromUtterance("Azike Family"), "Azike Family");
assert.equal(extractHouseholdNameFromUtterance("rename to Our Home"), "Our Home");

const suggestions = suggestHouseholdNames({
  kycLastName: "Azike",
  kycFirstName: "Osita",
  displayName: "Osita Azike",
});
assert.ok(suggestions.some((s) => /azike family/i.test(s)));
assert.ok(suggestions.includes("Our Home"));

console.log("test-household-nl: ok", { suggestions });
